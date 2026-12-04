"""Replay the two measured SUMO 1.28 scenarios and the four-agent timing check."""
import subprocess
import sys
import tempfile
from decimal import Decimal
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1] / "scenarios/galaa"
NO_LIGHTS, FIXED, RL = sorted(p for p in ROOT.iterdir() if p.is_dir())
sys.path.insert(0, str(RL))
from demo import policy
from galaa_env import GalaaEnv, binary


def arrivals(path):
    trips = ET.parse(path).findall("tripinfo")
    by_id = {t.attrib["id"]: Decimal(t.attrib["arrival"]) for t in trips}
    assert len(by_id) == len(trips) == 444, path
    return by_id, max(Decimal(t.attrib["depart"]) for t in trips)


def verify(tmp):
    traffic = (NO_LIGHTS / "Traffic.rou.xml").read_bytes()
    assert all((p / "Traffic.rou.xml").read_bytes() == traffic for p in (FIXED, RL))
    ids = {v.attrib["id"] for v in ET.fromstring(traffic).findall("vehicle")}
    for folder in (NO_LIGHTS, FIXED):
        trips = tmp / (folder.name + ".xml")
        collisions = tmp / (folder.name + "-collisions.xml")
        subprocess.run([binary(False), "-c", str(folder / "Circle.sumocfg"),
                        "--tripinfo-output", str(trips), "--collision-output", str(collisions)], check=True)
        actual, last_depart = arrivals(trips)
        assert actual.keys() == ids
        assert (actual, last_depart) == arrivals(folder / "TripInfo.xml"), folder.name
        assert not ET.parse(collisions).findall("collision"), folder.name
        end = max(actual.values())
        print(f"{folder.name}: {len(actual)} arrived, last arrival {end}s, drain {end-last_depart}s, 0 collisions")

    env = GalaaEnv()
    try:
        # Each individual action must change exactly the links owned by that agent.
        for agent in env.links:
            obs = env.reset()
            hold = dict.fromkeys(obs, 0)
            for _ in range(3):
                env.step(hold)
            previous = env.conn.trafficlight.getRedYellowGreenState("Galaa")
            env.step({**hold, agent: 1})
            current = env.conn.trafficlight.getRedYellowGreenState("Galaa")
            changed = {i for i, pair in enumerate(zip(previous, current)) if pair[0] != pair[1]}
            assert changed == set(env.links[agent]), agent
        reference = tmp / "reference.xml"
        obs = env.reset(sumo_args=["--tripinfo-output", str(reference)])
        while not env.done:
            obs, _, terminated, truncated, _ = env.step(policy(obs, env.time))
        assert terminated and not truncated
    finally:
        env.close()
    assert arrivals(reference) == arrivals(FIXED / "TripInfo.xml")
    print("Four independent agents verified; all 444 reference-policy arrivals match fixed signals.")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        verify(Path(folder))
