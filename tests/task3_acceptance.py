"""Acceptance checks for the SUMO environment and its published data."""
import csv
import hashlib
import json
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


class Task3Acceptance(unittest.TestCase):
    def test_published_demand(self):
        with (DATA / "scenario_table.csv").open(encoding="utf-8-sig", newline="") as stream:
            rows = {row["scenario"]: row for row in csv.DictReader(stream)}
        self.assertEqual(set(rows), {"light", "medium", "heavy"})
        entries = json.loads((SCENARIOS / "manifest.json").read_text(encoding="utf-8-sig"))
        for name, row in rows.items():
            route = SCENARIOS / (name + ".rou.xml")
            count = len(ET.parse(route).findall("vehicle"))
            with self.subTest(scenario=name, source="table"):
                self.assertEqual(int(row["vehicles"]), count)
                self.assertEqual(row["sha256"], hashlib.sha256(route.read_bytes()).hexdigest(),
                                 "Publish the exact route bytes and preserve them across checkouts.")
            with self.subTest(scenario=name, source="manifest.json"):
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
        with tempfile.TemporaryDirectory() as directory:
            tripinfo = Path(directory) / "tripinfo.xml"
            env = GalaaEnv()
            live = {}
            try:
                obs = env.reset(scenario="light", seed=23423, sumo_args=[
                    "--tripinfo-output", str(tripinfo), "--tripinfo-output.write-unfinished",
                    "true", "--precision", "3"])
                for _ in range(70):
                    *_, info = env.step(dict.fromkeys(obs, 0))
                    live.update((v["vehicle_id"], v) for v in info["departed_vehicles"])
            finally:
                env.close()
            actual = {v.get("id"): v for v in ET.parse(tripinfo).findall("tripinfo")
                      if float(v.get("depart")) >= 0}
            self.assertTrue(actual, "The run must exercise real departures.")
            self.assertEqual(live.keys(), actual.keys())
            for vehicle, event in live.items():
                for key, attr in [("actual_departure_seconds", "depart"), ("delay_seconds", "departDelay")]:
                    self.assertAlmostEqual(event[key], float(actual[vehicle].get(attr)),
                                           delta=0.001, msg=f"{vehicle} {key}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
