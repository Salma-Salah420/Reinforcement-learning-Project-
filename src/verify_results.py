"""Read the packaged evidence without installing SUMO, pandas or PyTorch."""
import csv
import gzip
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVIEW = ROOT / "reports/review"
EXPECTED = {"replay":24, "relief":2, "sarsa_relief":5,
            "stress":15, "paired":12, "junction":12}


def rows(name):
    with (REVIEW / name).open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def check():
    archive = {(r["controller"],r["demand_seed"]):r for r in rows("../task4/runs.csv")}
    require(len(archive)==24, "Historical inputs")
    manifest = json.loads((REVIEW/"stress/manifest.json").read_text())
    fresh = {(r["sha256"],str(r["sumo_seed"])) for r in manifest}
    matched = {(r["route_sha256"],r["sumo_seed"]) for r in archive.values()}
    heavy = {(r["route_sha256"],r["sumo_seed"]) for r in archive.values() if r["scenario"]=="heavy"}
    require(len(fresh)==3 and len(matched)==6 and not fresh & matched, "Schedules")
    expected = {"replay":matched,"junction":matched,"stress":fresh,
                "paired":fresh,"relief":heavy,"sarsa_relief":heavy|fresh}
    for name,count in EXPECTED.items():
        table = rows(name+"/runs.csv")
        require(len(table)==count, "Run count: "+name)
        coverage = defaultdict(set)
        for r in table:
            key = r.get("controller",r.get("network"))
            digest = r.get("sha256",r.get("route_sha256"))
            ident = (digest,r["sumo_seed"])
            require(ident not in coverage[key], "Duplicate: "+name)
            coverage[key].add(ident)
            route = r.get("file",r.get("route_file"))
            if route:
                require(hashlib.sha256((ROOT/route).read_bytes()).hexdigest()==digest, route)
            for k in ("scheduled","arrived"):
                require(int(r[k])==int(r["direct_"+k])+int(r["bypass_"+k]), "Route split: "+name)
            require(int(r["scheduled"])==sum(int(r[k]) for k in
                    ("arrived","never_inserted","inserted_unfinished")), "Vehicle split: "+name)
            require(int(r["collisions"])==len(json.loads(r["collision_events"])), "Safety: "+name)
            if name=="replay":
                ref = archive.pop((key,r["demand_seed"]))
                for k in ("route_sha256","sumo_seed","arrived","scheduled","decisions","remaining"):
                    require(ref[k]==r[k], "Reproduction: "+k)
                require(math.isclose(float(r["mean_waiting_time_s"]),float(ref["mean_waiting_time_s"]),
                                     rel_tol=1e-10), "Mean wait")
            if key.endswith("_relief"):
                actions = json.loads((REVIEW/name/("overrides_"+r["demand_seed"]+".json")).read_text())
                require(len(actions)==int(r["overrides"]) and all(a["requested"]!=a["applied"] and
                        a["time_s"]%3==0 for a in actions), "Interventions: "+name)
        require(all(s==expected[name] for s in coverage.values()), "Unmatched: "+name)
    require(not archive, "Missing comparison")
    for seed in (17,41):
        order = [[r["file"] for r in rows(f"../../models/{p}/paired_{seed}/training_log.csv")]
                 for p in ("dqn","sarsa")]
        require(order[0]==order[1] and len(set(order[0]))==12, "Training order")
    print("Verified",sum(EXPECTED.values()),"run records including 24 historical replays and both training pairs.")


def summary(group, demand=None):
    by = defaultdict(list)
    for r in rows(group+"/runs.csv"):
        if demand and r.get("scenario")!=demand:
            continue
        by[r.get("controller",r.get("network"))].append(r)
    print(group, demand or "", "| arrivals | wait (s) | collisions | teleports")
    for key, data in sorted(by.items()):
        def total(k):
            return sum(int(x[k]) for x in data)
        wait = sum(float(x["mean_waiting_time_s"])*int(x["scheduled"]) for x in data)/total("scheduled")
        print(f"{key:27} {total('arrived'):4}/{total('scheduled'):4} {wait:9.2f} {total('collisions'):5} {total('teleports'):5}")


def switches(cohort):
    for r in rows("xai/"+cohort+"_switch.csv"):
        if r["agent"]==r["scenario"]==r["seed"]=="all":
            tn,tp,fp,fn=(int(r[k]) for k in ("tn","tp","fp","fn"))
            n=tn+tp+fp+fn
            require(n==int(r["n"]), "Confusion totals")
            print(f"{cohort} {r['policy']} {r['tree']:9} match {(tn+tp)/n:.2%} | hold {(tn+fp)/n:.2%} | switches {tp}/{tp+fn} | false alarms {fp}")


def queues():
    """Sum post-step local queues over the four agents and check every reward."""
    for r in rows("../task4/runs.csv"):
        stem = "{controller}_test_{scenario}_d{demand_seed}".format(**r)
        path = REVIEW.parent / "task4/decisions" / (stem+".jsonl.gz")
        samples = defaultdict(dict)
        with gzip.open(path,"rt",encoding="utf8") as f:
            for line in f:
                d = json.loads(line)
                o = d["next_observation"]
                n = o["queue_0"]+o["queue_1"]
                require(-n==d["reward"] and d["agent"] not in samples[d["step"]],stem)
                require(d["policy"]==r["controller"] and d["route_file"]==r["route_file"],stem)
                samples[d["step"]][d["agent"]] = n
        require(len(samples)==int(r["decisions"]) and all(len(v)==4 for v in samples.values()),stem)
        sizes = sorted(sum(v.values()) for v in samples.values())
        require(-sum(sizes)==float(r["episode_return"]),stem)
        yield dict(controller=r["controller"],scenario=r["scenario"],seed=r["demand_seed"],
                   samples=len(sizes),mean=sum(sizes)/len(sizes),p95=sizes[math.ceil(.95*len(sizes))-1],
                   peak=sizes[-1],total=sum(sizes))


if __name__=="__main__":
    check()
    require(list(queues())==[{k:(x if k in ("controller","scenario","seed") else float(x)) for k,x in r.items()}
                            for r in rows("queues.csv")], "Queue audit")
    for group in EXPECTED:
        summary(group,"heavy" if group in ("replay","sarsa_relief") else None)
    for cohort in ("original","fresh"):
        switches(cohort)
