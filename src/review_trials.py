"""Separate matched stress evaluations. Run from the project root."""
import argparse
import csv
import gzip
import json
import xml.etree.ElementTree as ET
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from src.agents.controllers import make_policy
from src.rl.episode import run_episode
from src.rl.relief import RingRelief
from src.rl.splits import ROOT, _generator, load_manifest, sha256

FRESH = ((2100, 19, "random"), (2110, 23, "pulse"), (2120, 29, "tahrir"))
MODELS = {"dqn": "models/dqn/main/best", "sarsa": "models/sarsa/main/best"}


def schedules():
    gen = _generator()
    profile = gen.load_profiles()["heavy"]
    seen = {r["sha256"] for r in load_manifest()}
    for offset, seed, variant in FRESH:
        folder = ROOT / "data/review" / variant
        folder.mkdir(parents=True, exist_ok=True)
        cfg = dict(gen.SCENARIOS["heavy"])
        cfg["seed"] += offset
        gen.generate_scenario("heavy", cfg, profile, folder)
        path = folder / "heavy.rou.xml"
        tree = ET.parse(path)
        routes = {r.get("id") for r in tree.findall("route")}
        changed = 0
        for i, v in enumerate(tree.findall("vehicle")):
            if variant == "pulse":
                t = float(v.get("depart"))
                v.set("depart", f"{(t // 90) * 90 + (t % 90) * 0.5:.2f}")
                changed += 1
            elif variant == "tahrir" and i % 4 == 0:
                old = v.get("route")
                new = "tahrir__" + old.split("__")[-1]
                if new in routes and new != old:
                    v.set("route", new)
                    changed += 1
        if variant != "random":
            if not changed:
                raise ValueError("Stress transformation did not affect any trips")
            tree.write(path, encoding="utf-8", xml_declaration=True)
        digest = sha256(path)
        if digest in seen:
            raise ValueError("Duplicate route file")
        seen.add(digest)
        yield dict(file=path.relative_to(ROOT).as_posix(), demand_seed=cfg["seed"], sumo_seed=seed,
                   scenario=variant, sha256=digest, changed_trips=changed)


class Hybrid:
    def __init__(self, policy):
        self.policy, self.rule = policy, RingRelief()
        self.name, self.checkpoint = policy.name+"_relief", policy.checkpoint
        self.t = 0
        self.interventions = []

    def act(self, obs):
        requested, masks = self.policy.act(obs)
        actions, info = self.rule.apply(obs, requested, masks)
        for a, act in actions.items():
            if act != requested[a]:
                self.interventions.append(dict(agent=a, time_s=self.t, waiting=info["waiting"],
                                               requested=requested[a], applied=act))
        self.t += 3
        return actions, masks


def trial(job):
    row, policy, group, base_dir = job
    path = ROOT / row["file"]
    if sha256(path) != row["sha256"]:
        raise ValueError(path)
    seed = row["sumo_seed"]
    folder = base_dir / group
    overrides = 0
    base = policy.removesuffix("_relief")
    controller = make_policy(MODELS.get(base,base))
    if policy.endswith("_relief"):
        controller = Hybrid(controller)
    kw = dict(scenario=row["scenario"], split=group, run_id=f"{group}|{policy}|{row['demand_seed']}|s{seed}")
    if group == "stress" and policy in MODELS:
        with gzip.open(folder / f"{policy}_{row['scenario']}.jsonl.gz", "wt", encoding="utf8") as stream:
            m = run_episode(controller, path, seed, decision_log=stream, **kw)
    else:
        m = run_episode(controller, path, seed, **kw)
    if policy.endswith("_relief"):
        overrides = controller.rule.count
        (folder / f"overrides_{row['demand_seed']}.json").write_text(json.dumps(controller.interventions))
    if m["direct_arrived"] + m["bypass_arrived"] != m["arrived"]:
        raise ValueError("Group accounting")
    print(group, policy, row["scenario"], m["arrived"], m["collisions"], flush=True)
    return {**{k:row[k] for k in ("scenario","demand_seed","sumo_seed","file","sha256")},
            "controller":policy, "overrides":overrides,
            **{k:v for k,v in m.items() if k not in ("wallclock_s","episode_return","decisions","end_time_s","terminated","truncated")}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("group", choices=["stress", "paired","relief","sarsa_relief"])
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--output-root", type=Path, default=ROOT/"logs/review")
    args = parser.parse_args()
    base_dir = args.output_root
    group = args.group
    folder = base_dir / group
    folder.mkdir(parents=True, exist_ok=False)
    if group == "relief":
        rows = [r for r in load_manifest("test") if r["scenario"] == "heavy"]
        policies = ["dqn_relief"]
    elif group == "sarsa_relief":
        rows = [r for r in load_manifest("test") if r["scenario"]=="heavy"]
        rows.extend(json.loads((base_dir/"stress/manifest.json").read_text()))
        policies = ["sarsa_relief"]
    elif group == "stress":
        rows = list(schedules())
        (folder / "manifest.json").write_text(json.dumps(rows, indent=2))
        policies = ["dqn","sarsa","dqn_relief","fixed_time","longest_queue"]
    else:
        rows = json.loads((base_dir / "stress/manifest.json").read_text())
        policies = [f"models/{a}/paired_{seed}/best" for a in MODELS for seed in (17,41)]
    jobs = [(r,p,group,base_dir) for r in rows for p in policies]
    with ProcessPoolExecutor(args.workers) as pool:
        results = list(pool.map(trial, jobs))
    with (folder / "runs.csv").open("w", encoding="utf8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=results[0].keys())
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    main()
