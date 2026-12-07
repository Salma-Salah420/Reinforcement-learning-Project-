import csv
import gzip
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from src.agents.controllers import load_policy
from src.xai import validate
from src.xai.data import FEATURES, ROOT, OUT, route_rows, log_path, records
from src.xai.explain import explain


class Task5Tests(unittest.TestCase):
    def setUp(self):
        self.record = json.loads((ROOT / "reports/task4/xai_example.json").read_text())
        self.tree = dict(checkpoint=self.record["checkpoint"],agent="tahrir",features=FEATURES,
                         root={"feature":"queue_1","threshold":0.5,"left":{"phase":0},"right":{"phase":1}})

    def test_source_key_and_rule(self):
        row = next(r for r in route_rows() if r["file"] == self.record["route_file"])
        logged = next(r for r in records(log_path("dqn",row)) if r["agent"]=="tahrir" and r["step"]==51)
        self.assertEqual({key: logged[key] for key in self.record}, self.record)
        policy = load_policy(ROOT / logged["checkpoint"])
        obs = logged["observation"]
        self.assertEqual(policy.controllers["tahrir"].act(obs,policy.mask(obs)),logged["requested_action"])
        explanation = explain(logged,self.tree)
        self.assertEqual(explanation["run_id"],logged["run_id"])
        self.assertEqual(explanation["tree_rule"],["queue_1 > 0.5"])
        self.assertIsNone(explanation["timing_guard"])

    def test_timing_guard_separate_from_tree(self):
        r = self.record
        r["observation"].update(green_seconds=0,can_switch=False)
        r.update(requested_action=0,executed_action=0,policy_mask=[True,False],legal_mask=[True,False])
        e = explain(r,self.tree)
        self.assertFalse(e["tree_agrees"])
        self.assertTrue(e["agrees"])
        self.assertEqual(e["timing_guard"],"minimum green")

    def test_route_separation(self):
        rows = route_rows()
        self.assertEqual({r["split"] for r in rows},{"train","val","test"})
        with patch("src.xai.data.load_manifest",return_value=[rows[0], dict(rows[0],split="test")]):
            with self.assertRaises(ValueError):
                route_rows()

    def test_saved_gui_examples_reproduce_source_decisions(self):
        package = json.loads((OUT / "gui_example.json").read_text())
        self.assertEqual(len(package), 4)
        with (OUT / "importance.csv").open(encoding="utf-8", newline="") as stream:
            importance_rows = list(csv.DictReader(stream))
        route = next(row for row in route_rows() if row["demand_seed"] == 24324)
        for policy in ("dqn", "sarsa"):
            sources = {r["agent"]: r for r in records(log_path(policy, route)) if r["step"] == 51}
            examples = {e["agent"]: e for e in package if e["policy"] == policy}
            self.assertEqual(set(examples), {"bridge", "tahrir"})
            for agent, example in examples.items():
                rebuilt = explain(sources[agent])
                self.assertEqual(rebuilt, {k:v for k,v in example.items() if k != "importance"})
                expected_ranking = [row for row in importance_rows
                                    if (row["policy"], row["agent"]) == (policy, agent)]
                self.assertEqual({r["group"] for r in expected_ranking}, {"queues", "phase", "timing"})
                self.assertEqual(example["importance"], expected_ranking)

    def test_validation_reports_missing_fields_and_continues(self):
        route = next(row for row in route_rows() if row["file"] == self.record["route_file"])
        no_agent = dict(self.record)
        del no_agent["agent"]
        observation = dict(self.record["observation"])
        del observation["queue_1"]
        no_queue = dict(self.record, observation=observation)
        filename = log_path("dqn", route).name
        with TemporaryDirectory() as directory:
            output = Path(directory)
            with (patch.object(validate, "OUT", output),
                  patch.object(validate, "POLICIES", ("dqn",)),
                  patch.object(validate, "route_rows", return_value=[route]),
                  patch.object(validate, "records", return_value=iter([no_agent, no_queue, self.record]))):
                with self.assertRaisesRegex(ValueError, "quality_checks.csv"):
                    validate.main()
            with (output / "quality_missing_fields.csv").open(newline="") as stream:
                self.assertEqual(list(csv.reader(stream))[1:], [
                    ["test", "dqn", filename, "1", "agent"],
                    ["test", "dqn", filename, "2", "observation.queue_1"],
                ])
            with (output / "quality_checks.csv").open(newline="") as stream:
                checks = {row["check"]: row for row in csv.DictReader(stream)}
            self.assertEqual(checks["required_fields"]["failed"], "2")
            self.assertEqual(checks["required_fields"]["passed"], "1")
            self.assertEqual(checks["source"]["passed"], "1")

    def test_corrupt_rows_are_reported_and_next_decision_is_checked(self):
        route = next(row for row in route_rows() if row["file"] == self.record["route_file"])
        obs = self.record["observation"]
        missing_rejection = dict(self.record)
        del missing_rejection["rejection"]
        rows = [
            missing_rejection,
            dict(self.record, observation=dict(obs, phase=2)),
            dict(self.record, policy_mask=[]),
            dict(self.record, executed_action=0),
            dict(self.record, rejection={"reason": "minimum_green_not_met"}),
        ]
        with TemporaryDirectory() as directory:
            output = Path(directory)
            source = output / "test.jsonl.gz"
            with gzip.open(source, "wt", encoding="utf-8") as stream:
                for row in rows:
                    stream.write(json.dumps(row) + "\n")
                stream.write("{bad json}\n")
                stream.write(json.dumps(self.record) + "\n")
            with (patch.object(validate, "OUT", output), patch.object(validate, "POLICIES", ("dqn",)),
                  patch.object(validate, "route_rows", return_value=[route]),
                  patch.object(validate, "log_path", return_value=source)):
                with self.assertRaisesRegex(ValueError, "quality_checks.csv"):
                    validate.main()
            with (output / "quality_failures.csv").open(newline="") as stream:
                failures = {(r["line"], r["check"]) for r in csv.DictReader(stream)}
            for line, check in enumerate(("required_fields", "features", "masks", "execution",
                                          "execution", "required_fields"), start=1):
                self.assertIn((str(line), check), failures)
            with (output / "quality_checks.csv").open(newline="") as stream:
                counts = {r["check"]: r for r in csv.DictReader(stream)}
            self.assertEqual(counts["source"]["passed"], "5")
            self.assertNotIn(("7", "execution"), failures)

    def test_rejected_switch_requires_environment_reason_and_timing(self):
        obs = dict(self.record["observation"], green_seconds=6, can_switch=False)
        reason = dict(reason="minimum_green_not_met", green_elapsed_seconds=6,
                      minimum_green_seconds=9, remaining_seconds=3)
        row = dict(self.record, observation=obs, requested_action=1, executed_action=0, rejection=reason)
        self.assertTrue(validate.execution_matches(row))
        for rejection in (None, {}, dict(reason, remaining_seconds=1), dict(reason, reason="unknown")):
            self.assertFalse(validate.execution_matches(dict(row, rejection=rejection)))
        self.assertFalse(validate.execution_matches(dict(row, executed_action=1)))

    def test_fidelity_denominators(self):
        with (OUT / "fidelity.csv").open() as stream:
            rows = list(csv.DictReader(stream))
        self.assertEqual(len(rows), 24)
        with (OUT / "split_counts.csv").open() as stream:
            counts = list(csv.DictReader(stream))
        for row in (r for r in rows if r["subset"] == "all"):
            parts = {r["subset"]:r for r in rows if (r["policy"],r["agent"]) == (row["policy"],row["agent"])}
            for column in ("n", "matches", "raw_matches"):
                self.assertEqual(int(row[column]), int(parts["timing_guard"][column]) + int(parts["two_choices"][column]))
            self.assertEqual(parts["timing_guard"]["n"], parts["timing_guard"]["matches"])
            self.assertEqual(int(row["n"]), sum(int(r["examples"]) for r in counts
                if (r["split"],r["policy"],r["agent"]) == ("test",row["policy"],row["agent"])))

