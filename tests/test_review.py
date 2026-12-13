"""Regression tests for study separation, control changes and evidence quality."""
import csv
import json
import tempfile
import unittest
from pathlib import Path
from random import Random

from src.rl.relief import RingRelief
from src.rl.splits import ROOT, load_manifest, sha256
from src.xai.data import is_current, checked_log, POLICIES
from src.train import balanced_schedule
from src.live.server import map_data
from src.xai.review import score
from src.env.traffic_env import GalaaEnv, JUNCTIONS


def rows(path):
    with (ROOT/path).open(encoding="utf8", newline="") as fp:
        return list(csv.DictReader(fp))


class ReviewChecks(unittest.TestCase):
    def test_baseline_reproduction_and_partitions(self):
        old = {(r["controller"],r["demand_seed"]):r for r in rows("reports/task4/runs.csv")}
        new = rows("reports/review/replay/runs.csv")
        self.assertEqual(len(new),24)
        for r in new:
            ref = old.pop((r["controller"],r["demand_seed"]))
            for k in ("scheduled","arrived","departed","route_sha256","sumo_seed","truncated","decisions"):
                self.assertEqual(r[k],ref[k])
            self.assertAlmostEqual(float(r["mean_waiting_time_s"]),float(ref["mean_waiting_time_s"]))
            self.assertEqual(int(r["scheduled"]),sum(int(r[k]) for k in ("arrived","inserted_unfinished","never_inserted")))
            for k in ("scheduled","arrived"):
                self.assertEqual(int(r[k]),int(r["direct_"+k])+int(r["bypass_"+k]))
            self.assertAlmostEqual(sum(float(r[g+"_mean_wait"])*int(r[g+"_scheduled"]) for g in ("direct","bypass")) /
                                   int(r["scheduled"]),float(r["mean_waiting_time_s"]))
            self.assertEqual(int(r["collisions"]),len(json.loads(r["collision_events"])))
        self.assertFalse(old)

    def test_live_experiments_match_the_published_schedules(self):
        from src.live.server import schedule_for
        published = rows("reports/review/replay/runs.csv")
        for level in ("light", "medium", "heavy"):
            runs = sorted((r for r in published if r["controller"]=="dqn" and r["scenario"]==level),
                          key=lambda r:int(r["demand_seed"]))
            self.assertEqual(len({r["route_sha256"] for r in runs}),2)
            for idx,r in enumerate(runs,1):
                route,seed = schedule_for(level,idx)
                self.assertEqual(sha256(route),r["route_sha256"])
                self.assertEqual(seed,int(r["sumo_seed"]))
        with self.assertRaises(KeyError):
            schedule_for("heavy",3)

    def test_dashboard_comparisons(self):
        from src.live.insights import reports
        data = reports()
        for level in ("light", "medium", "heavy"):
            runs = [r for r in data["runs"] if r["scenario"]==level]
            self.assertEqual(len(runs),8)
            self.assertEqual({r["controller"] for r in runs},{"dqn","sarsa","fixed_time","longest_queue"})
            self.assertEqual(len({r["demand_seed"] for r in runs}),2)
        self.assertEqual(len(data["hybrids"]),4)
        self.assertEqual({r["demand_seed"] for r in data["hybrids"]},{"24325","24335"})
        for r in data["hybrids"]:
            self.assertEqual(r["sha256"],next(x["route_sha256"] for x in runs if x["demand_seed"]==r["demand_seed"]))

    def test_switch_metrics_include_missed_positives(self):
        scores=score(0,3706,0,29)
        self.assertIsNone(scores["switch_precision"])
        self.assertEqual(scores["switch_recall"],0)
        for row in rows("reports/review/xai/original_switch.csv"):
            total=sum(int(row[k]) for k in ("tp","tn","fp","fn"))
            self.assertEqual(total,int(row["n"]))

    def test_cached_data_must_have_both_hashes(self):
        with tempfile.TemporaryDirectory() as temp:
            log = Path(temp)/"trial.gz"
            log.write_bytes(b"original")
            self.assertFalse(is_current(log,{"model":"a"}))
            log.with_suffix(".identity.json").write_text(json.dumps(dict(model="a",log=sha256(log))))
            self.assertTrue(is_current(log,{"model":"a"}))
            self.assertFalse(is_current(log,{"model":"b"}))
            log.write_bytes(b"changed")
            self.assertFalse(is_current(log,{"model":"a"}))
        for policy in POLICIES:
            for row in load_manifest():
                checked_log(policy,row)

    def test_training_order_does_not_use_exploration_rng(self):
        seq = list(range(12))
        expected = balanced_schedule(seq,24,203)
        Random(99).choices(seq,k=5432)
        self.assertEqual(expected,balanced_schedule(seq,24,203))
        self.assertCountEqual(expected[:12],seq)
        self.assertCountEqual(expected[12:],seq)

    def test_all_agents_control_only_their_own_links(self):
        env=GalaaEnv(gui=False)
        env.phase = dict.fromkeys(JUNCTIONS,0)
        base = env.signal_state(set())
        self.assertEqual(sorted(i for group in env.links.values() for i in group),list(range(13)))
        for a,links in env.links.items():
            transition = env.signal_state({a})
            env.phase[a] = 1
            switched = env.signal_state(set())
            for i,value in enumerate(base):
                if i in links:
                    self.assertEqual(transition[i],"u")
                    self.assertNotEqual(switched[i],value)
                else:
                    self.assertEqual(switched[i],value)
                    self.assertEqual(transition[i],value)
            env.phase[a] = 0

    def test_relief_is_masked_and_does_not_mutate_requests(self):
        net=map_data()
        self.assertEqual(len(net["approaches"]),7)
        rule=RingRelief()
        for approach in net["approaches"]:
            phase = rule.RING_PHASE[approach["agent"]]
            for link in approach["links"]:
                self.assertEqual(net["phases"][2*phase][link].lower()=="g",approach["id"].startswith("ring_"))
        request = {a:1-v for a,v in rule.RING_PHASE.items()}
        masks = {a:[True,True] for a in request}
        masks["bridge"][1]=False
        def step(n):
            obs={a:{"queue_0":0,"queue_1":0} for a in request}
            obs["bridge"]["queue_1"]=n
            return rule.apply(obs,request,masks)
        self.assertEqual(step(6)[0],request)
        self.assertEqual(step(7)[0],{**rule.RING_PHASE,"bridge":0})
        self.assertTrue(step(3)[1]["active"])
        self.assertFalse(step(2)[1]["active"])
        self.assertEqual(request["tahrir"],0)
