"""Exercise the same evaluation and explanation entry points used by the GUI."""
import csv
import gzip
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from src import evaluate_rl
from src.rl.episode import check_horizon
from src.xai.data import ROOT, run_records


class EvaluationHandoff(unittest.TestCase):
    def test_fresh_sumo_run_to_gui(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            subprocess.run([
                sys.executable, "-m", "src.evaluate_rl", "--output-dir", directory,
                "--levels", "medium", "--policies", "models/dqn/main/best",
                "--workers", "1", "--horizon", "153", "--log-decisions",
            ], cwd=ROOT, check=True)
            table = out / "runs.csv"
            with table.open(newline="") as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual(len(rows), 2)
            row = next(r for r in rows if r["demand_seed"] == "24324")
            self.assertEqual((row["end_time_s"], row["truncated"]), ("153", "True"))
            with gzip.open(out / row["decision_log"], "rt") as stream:
                log = [json.loads(line) for line in stream]
            self.assertEqual(len(log), 51 * 4)
            self.assertTrue(all(r["truncated"] == (r["step"] == 51) for r in log))
            decision = next(r for r in log if r["agent"] == "tahrir" and r["step"] == 51)
            gui = json.loads(subprocess.check_output([
                sys.executable, "-m", "src.xai.explain", "--runs", str(table), "--policy", "dqn",
                "--demand-seed", "24324", "--checkpoint", row["checkpoint"], "--step", "51",
                "--agent", "tahrir",
            ], cwd=ROOT))
            self.assertEqual(gui["evaluation_id"], row["evaluation_id"])
            for key in ("evaluation_id", "run_id", "checkpoint", "agent", "step", "observation",
                        "time_s", "requested_action", "executed_action"):
                self.assertEqual(gui[key], decision[key])
            self.assertTrue(gui["tree_rule"])
            with self.assertRaisesRegex(ValueError, "identity"):
                next(run_records(table, dict(row, evaluation_id="another-run")))
            with self.assertRaisesRegex(ValueError, "no decisions"):
                next(run_records(table, dict(row, decision_log="")))
            subprocess.run([sys.executable, "-m", "src.rl.plots", "--runs", str(table)], cwd=ROOT, check=True)
            self.assertGreater((out / "heldout_performance.png").stat().st_size, 0)

    def test_horizon_must_end_on_a_decision_boundary(self):
        for invalid in (0, -3, 4, 3603):
            with self.subTest(horizon=invalid), self.assertRaisesRegex(ValueError, "multiple of 3"):
                check_horizon(invalid)

    def test_changed_route_rejected_before_simulation(self):
        with tempfile.TemporaryDirectory() as directory:
            route = Path(directory) / "changed.rou.xml"
            route.write_text("<routes/>", encoding="utf-8")
            row = {"file": str(route), "sha256": "0" * 64}
            with patch("src.rl.episode.GalaaEnv") as env, self.assertRaisesRegex(ValueError, "SHA-256"):
                evaluate_rl._run(("fixed_time", row, Path(directory), "", 3, "unused"))
            env.assert_not_called()
