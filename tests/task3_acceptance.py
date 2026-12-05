"""Acceptance checks for the SUMO environment and its published handoff."""
import csv
import hashlib
import json
import math
import sys
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/final"
SCENARIOS = DATA / "scenarios"
sys.path.insert(0, str(ROOT))
from src.env.traffic_env import GalaaEnv
from src.env.snapshot import load_snapshot


def trace_records():
    with (DATA / "demo_trace.jsonl").open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


class Task3Acceptance(unittest.TestCase):
    def test_legacy_trace_summary(self):
        legacy = DATA / "trace_run1.jsonl"
        with legacy.open(encoding="utf-8") as stream:
            rows = [json.loads(line) for line in stream if line.strip()]
        self.assertEqual(load_snapshot(legacy), {"trace_records": len(rows), "last_record": rows[-1]})
        with self.assertRaisesRegex(ValueError, "vehicle snapshots"):
            load_snapshot(legacy, time_seconds=rows[0]["time_seconds"])

    def test_published_demand(self):
        with (DATA / "scenario_table.csv").open(encoding="utf-8-sig", newline="") as stream:
            rows = {row["scenario"]: row for row in csv.DictReader(stream)}
        self.assertEqual(set(rows), {"light", "medium", "heavy"})
        paths = [SCENARIOS / "manifest.json", SCENARIOS / "scenario_manifest.json"]
        for name, row in rows.items():
            route = SCENARIOS / (name + ".rou.xml")
            count = len(ET.parse(route).findall("vehicle"))
            with self.subTest(scenario=name, source="table"):
                self.assertEqual(int(row["vehicles"]), count)
                self.assertEqual(row["sha256"], hashlib.sha256(route.read_bytes()).hexdigest(),
                                 "Publish the exact route bytes and preserve them across checkouts.")
            for path in paths:
                if path.name == "scenario_manifest.json" and not path.exists():
                    continue
                with self.subTest(scenario=name, source=path.name):
                    entries = json.loads(path.read_text(encoding="utf-8-sig"))
                    entry, = [item for item in entries if item["scenario"] == name]
                    self.assertEqual((entry["vehicles"], entry["seed"]), (count, int(row["seed"])))

    def test_repeatable_steps_and_safe_independent_switch(self):
        env = GalaaEnv()
        self.addCleanup(env.close)
        def replay():
            obs = env.reset(scenario="light", seed=23423)
            self.assertEqual(set(obs), {"tahrir", "mesaha", "bridge", "degaulle"})
            actions = {agent: int(agent == "bridge") for agent in obs}
            history = []
            for step in range(70):
                obs, reward, ended, truncated, info = env.step(actions)
                self.assertFalse(ended or truncated)
                if step < 3:
                    self.assertIn("bridge", info["rejections"])
                    self.assertEqual(info["executed_actions"]["bridge"], 0)
                if step == 3:
                    self.assertEqual(info["executed_actions"], actions)
                history.append((obs, reward, info["departed_vehicles"], info["arrived_vehicles"]))
            return history
        self.assertEqual(replay(), replay())

    def test_reported_departures_match_sumo(self):
        records = trace_records()
        first = records[0]
        with tempfile.TemporaryDirectory() as directory:
            tripinfo = Path(directory) / "tripinfo.xml"
            env = GalaaEnv()
            live, published = {}, {}
            try:
                env.reset(scenario=first["scenario"], seed=first["seed"], sumo_args=[
                    "--tripinfo-output", str(tripinfo), "--tripinfo-output.write-unfinished",
                    "true", "--precision", "3"])
                for record in records[:70]:
                    *_, info = env.step(record["requested_actions"])
                    live.update((v["vehicle_id"], v) for v in info["departed_vehicles"])
                    published.update((v["vehicle_id"], v) for v in record["departure_events"])
            finally:
                env.close()
            actual = {v.get("id"): v for v in ET.parse(tripinfo).findall("tripinfo")
                      if float(v.get("depart")) >= 0}
            self.assertTrue(actual, "The replay must exercise real departures.")
            for label, events in [("live environment", live), ("published trace", published)]:
                with self.subTest(source=label):
                    self.assertEqual(events.keys(), actual.keys())
                    for vehicle, event in events.items():
                        for key, attr in [("actual_departure_seconds", "depart"),
                                          ("delay_seconds", "departDelay")]:
                            self.assertAlmostEqual(event[key], float(actual[vehicle].get(attr)),
                                                   delta=0.001, msg=f"{label}: {vehicle} {key}")

    def test_decision_trace_matches_live_transition(self):
        rows = trace_records()
        env = GalaaEnv()
        self.addCleanup(env.close)
        before = env.reset(scenario=rows[0]["scenario"], seed=rows[0]["seed"])
        self.assertGreaterEqual(len(rows), 70)
        for row in rows[:70]:
            self.assertIn("obs_before", row, "Publish the observation used to choose the action.")
            self.assertEqual(row["obs_before"], before)
            mask = {agent: [state["can_switch"] or phase == state["phase"] for phase in (0, 1)]
                    for agent, state in before.items()}
            self.assertEqual(row["action_mask"], mask)
            after, rewards, ended, truncated, info = env.step(row["requested_actions"])
            self.assertEqual(row["obs_after"], after)
            self.assertEqual(row["executed_actions"], info["executed_actions"])
            self.assertEqual(row["rewards"], rewards)
            self.assertEqual(row["time_seconds"], info["time"])
            self.assertEqual((row["terminated"], row["truncated"]), (ended, truncated))
            before = after

    def test_snapshot_at_time_matches_live_vehicles(self):
        rows = trace_records()
        env = GalaaEnv()
        self.addCleanup(env.close)
        env.reset(scenario=rows[0]["scenario"], seed=rows[0]["seed"])
        for row in rows[:70]:
            env.step(row["requested_actions"])
            ids = set(env.conn.vehicle.getIDList())
            if not ids:
                continue
            snapshot = load_snapshot(time_seconds=row["time_seconds"])
            self.assertEqual(snapshot["time_seconds"], row["time_seconds"])
            vehicles = {v["id"]: v for v in snapshot["vehicles"]}
            self.assertEqual(set(vehicles), ids)
            for vehicle, saved in vehicles.items():
                x, y = env.conn.vehicle.getPosition(vehicle)
                self.assertLessEqual(math.hypot(saved["x"] - x, saved["y"] - y), 0.1)
                angle = env.conn.vehicle.getAngle(vehicle)
                self.assertLessEqual(abs((saved["angle"] - angle + 180) % 360 - 180), 0.1)
            return
        self.fail("No vehicles in the first 70 decision intervals.")

    def test_trace_policy_label(self):
        rows = trace_records()
        expected = {"hold_phase_zero", "fixed_60_3"}
        policy = rows[0].get("policy")
        self.assertIn(policy, expected, "Declare the baseline used to generate this replay.")
        for row in rows:
            self.assertEqual(row["policy"], policy)
            phase = 0 if policy == "hold_phase_zero" else int(row["time_seconds"] // 63) % 2
            self.assertEqual(set(row["requested_actions"].values()), {phase})


if __name__ == "__main__":
    unittest.main(verbosity=2)
