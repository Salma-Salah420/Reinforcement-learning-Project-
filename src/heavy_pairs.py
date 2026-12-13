"""Evaluate frozen DQN with and without the dashboard rule on additional schedules."""
import csv
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from src.agents.controllers import make_policy
from src.env.traffic_env import GalaaEnv
from src.rl.relief import RingRelief
from src.rl.episode import trip_metrics
from src.rl.splits import _generator, load_manifest, sha256

OFFSETS = (1500, 1510, 1520)
SEED = 13


def trial(route, policy, use_rule):
    relief = RingRelief()
    env = GalaaEnv(gui=False)
    with tempfile.TemporaryDirectory() as folder:
        trips, stats = (Path(folder) / name for name in ("trips.xml", "stats.xml"))
        try:
            obs = env.reset(seed=SEED, sumo_args=[
                "--route-files", str(route), "--tripinfo-output", str(trips),
                "--tripinfo-output.write-unfinished", "true",
                "--statistic-output", str(stats)])
            while not env.done:
                actions, masks = policy.act(obs)
                if use_rule:
                    actions, _ = relief.apply(obs, actions, masks)
                obs, _, _, _, info = env.step(actions)
            end = info["time"]
        finally:
            env.close()
        result = trip_metrics(route, trips, end)
        root = ET.parse(stats).getroot()
        return dict(controller="DQN + RingRelief" if use_rule else "DQN",
                    **result, end_s=end, overrides=relief.count,
                    collisions=int(root.find("safety").attrib["collisions"]),
                    teleports=int(root.find("teleports").attrib["total"]))


def main():
    generator = _generator()
    profile = generator.load_profiles()["heavy"]
    seen = {row["sha256"] for row in load_manifest()}
    policy = make_policy("models/dqn/main/best")
    dest = Path("logs/heavy_pairs.csv")
    dest.parent.mkdir(exist_ok=True)
    rows = []
    with tempfile.TemporaryDirectory() as folder:
        route = Path(folder) / "heavy.rou.xml"
        for offset in OFFSETS:
            cfg = generator.SCENARIOS["heavy"].copy()
            cfg["seed"] += offset
            generator.generate_scenario("heavy", cfg, profile, Path(folder))
            digest = sha256(route)
            if digest in seen:
                raise RuntimeError("Repeated schedule")
            seen.add(digest)
            for enabled in (False, True):
                row = dict(offset=offset, demand_seed=cfg["seed"], sumo_seed=SEED,
                           route_sha256=digest, **trial(route, policy, enabled))
                print(row, flush=True)
                rows.append(row)
    with dest.open("w", encoding="utf-8", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    print(dest)


if __name__ == "__main__":
    main()
