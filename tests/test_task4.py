"""Controller checks: action masks, baselines and frozen-policy reloads.

    python tests/test_task4.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.agents.controllers import (  # noqa: E402
    FixedTimeController, LongestQueueController, make_policy, masked_argmax,
)
from src.agents.features import AGENTS, legal_mask, sarsa_state  # noqa: E402
from src import train
from src.rl.replay_decision import decision_mismatches

CHECKPOINTS = [ROOT / "models/dqn/main/best", ROOT / "models/sarsa/main/best"]


def obs(q0=0, q1=0, phase=0, green=0):
    return {"queue_0": q0, "queue_1": q1, "phase": phase, "green_seconds": green, "can_switch": green >= 9}


class Task4(unittest.TestCase):
    def test_training_preserves_existing_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(train, "ROOT", Path(tmp)):
            checkpoint = Path(tmp) / "models/sarsa/main/best/q_tables.npz"
            checkpoint.parent.mkdir(parents=True)
            checkpoint.write_bytes(b"published checkpoint")
            for name in ("main", "../outside", str(Path(tmp).resolve())):
                with self.subTest(name=name), self.assertRaises(SystemExit) as error:
                    train.main(["--algo", "sarsa", "--run-name", name])
                self.assertEqual(error.exception.code, 2)
                self.assertEqual(checkpoint.read_bytes(), b"published checkpoint")

    def test_replay_checks_q_values_and_full_transition(self):
        sample = json.loads((ROOT / "reports/task4/xai_example.json").read_text(encoding="utf-8"))
        rounded = [round(q, 6) for q in sample["q_values"]]
        self.assertEqual(decision_mismatches(sample, {**sample, "q_values": rounded}), [])
        for key, incorrect in (("q_values", [10000, -10000]), ("q_values", []),
                               ("next_observation", {}), ("terminated", True), ("truncated", True)):
            with self.subTest(field=key, value=incorrect):
                self.assertEqual(decision_mismatches(sample, {**sample, key: incorrect}), [key])
        baseline = {**sample, "q_values": None}
        self.assertEqual(decision_mismatches(baseline, baseline), [])
        self.assertEqual(decision_mismatches(baseline, {**baseline, "q_values": []}), ["q_values"])

    def test_mask_blocks_switch_before_minimum_green(self):
        self.assertEqual(legal_mask(obs(phase=1, green=6)).tolist(), [False, True])
        self.assertEqual(legal_mask(obs(phase=1, green=9)).tolist(), [True, True])

    def test_masked_argmax_never_picks_illegal(self):
        self.assertEqual(masked_argmax([10.0, -1.0], [False, True]), 1)
        self.assertEqual(masked_argmax([1.0, 1.0], [True, True], prefer=1), 1)

    def test_baselines(self):
        lq = LongestQueueController()
        self.assertEqual(lq.act(obs(2, 9, phase=0, green=12)), 1)
        self.assertEqual(lq.act(obs(2, 9, phase=0, green=3)), 0)   # minimum green
        self.assertEqual(lq.act(obs(4, 4, phase=1, green=30)), 1)  # tie keeps phase
        ft = FixedTimeController()
        self.assertEqual(ft.act(obs(phase=0, green=57)), 0)
        self.assertEqual(ft.act(obs(phase=0, green=60)), 1)

    def test_sarsa_bins(self):
        self.assertEqual(sarsa_state(obs(0, 30, phase=1, green=8)), (0, 6, 1, 0))
        self.assertEqual(sarsa_state(obs(3, 10, phase=0, green=61)), (2, 4, 0, 4))

    def test_frozen_policies_reload_in_new_process_and_act_legally(self):
        for ckpt in CHECKPOINTS:
            self.assertTrue(ckpt.is_dir(), f"Missing published checkpoint: {ckpt}")
            code = (
                "import sys, json; sys.path.insert(0, '.');"
                "from src.agents.controllers import make_policy;"
                "from src.agents.features import legal_mask;"
                f"p = make_policy({ckpt.relative_to(ROOT).as_posix()!r});"
                "cases = [dict(queue_0=q0, queue_1=q1, phase=ph, green_seconds=g, can_switch=g >= 9)"
                " for q0 in (0, 4, 20) for q1 in (0, 7, 30) for ph in (0, 1) for g in (3, 6, 9, 30, 90)];"
                "bad = 0\n"
                "for c in cases:\n"
                "    acts, masks = p.act({a: c for a in ('bridge','tahrir','mesaha','degaulle')})\n"
                "    bad += sum(not masks[a][acts[a]] for a in acts)\n"
                "print(json.dumps({'cases': len(cases), 'illegal': bad, 'name': p.name}))"
            )
            out = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True,
                                 check=True).stdout.strip().splitlines()[-1]
            res = json.loads(out)
            self.assertEqual(res["illegal"], 0, ckpt)
            meta = json.loads((ckpt / "meta.json").read_text(encoding="utf-8"))
            self.assertFalse(meta["parameter_sharing"])
            self.assertIn("selected_episode", meta)


if __name__ == "__main__":
    unittest.main(verbosity=2)
