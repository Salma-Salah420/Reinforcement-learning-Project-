"""Run two full SUMO episodes and export a portable, interactive decision replay."""
import csv
import io
import json
from pathlib import Path

from src.agents.controllers import make_policy
from src.agents.features import AGENTS
from src.rl.episode import run_episode
from src.rl.splits import load_manifest, sha256, ROOT
from src.xai.data import MODELS, OUT, POLICIES
from src.xai.explain import explain
from src.live.insights import tree, visits


def local_probe(policy, row):
    """One-variable sensitivity check. Preserve legal actions, vary an observed count by one."""
    if not all(row["policy_mask"]):
        return "Timing constraint active. No free choice to probe."
    ctrl = policy.controllers[row["agent"]]
    changes = []
    for k in ("queue_0","queue_1"):
        for delta in (-1,1):
            alt = row["observation"].copy()
            alt[k] += delta
            mask = policy.mask(alt)
            if alt[k] < 0 or list(mask) != row["policy_mask"]:
                continue
            if ctrl.act(alt,mask) != row["requested_action"]:
                changes.append(f"{k} set to {alt[k]}")
    return ("Request flips for " + " or ".join(changes)) if changes else "No flip under eligible one-vehicle changes."



def episode(route, name):
    policy = make_policy(f"models/{name}/main/best")
    trees = {a: json.loads((MODELS / f"{name}_{a}.json").read_text(encoding="utf-8"))
             for a in AGENTS}
    reviewed = {a:tree(name,a) for a in AGENTS}
    trace = io.StringIO()
    print(f"Running {name.upper()} on {route['vehicles']} scheduled trips ...", flush=True)
    metrics = run_episode(policy, ROOT / route["file"], route["sumo_seed"],
                          scenario="medium", split="test", decision_log=trace)
    frames = []
    trace.seek(0)
    for line in trace:
        row = json.loads(line)
        agent = row["agent"]
        why = explain(row, reviewed[agent])
        original = explain(row, trees[agent])
        cell_visits = None
        if name=="sarsa":
            cell_visits = visits()[agent][policy.controllers[agent].state(row["observation"])].tolist()
        if row["step"] == len(frames) + 1:
            frames.append({"time": row["time_s"], "agents": {}})
        frame = frames[-1]
        if row["time_s"] != frame["time"] or agent in frame["agents"]:
            raise ValueError("Decision sequence mismatch")
        frame["agents"][agent] = {
            "obs": row["observation"], "request": row["requested_action"],
            "executed": row["executed_action"], "reward": row["reward"],
            "q": row["q_values"], "guard": why["timing_guard"],
            "rule": why["tree_rule"], "tree": why["tree_phase"],
            "original": original["tree_phase"], "visits": cell_visits, "probe": local_probe(policy,row)
        }
        if row["time_s"] == 150:
            print(f"  150 s  {agent:9}  request {row['requested_action']}  "
                  f"executed {row['executed_action']}  tree {why['tree_phase']}  "
                  f"reward {row['reward']:g}")
    if len(frames) != metrics["decisions"] or any(set(f["agents"]) != set(AGENTS) for f in frames):
        raise ValueError("Incomplete agent trace")
    print(f"  Arrived {metrics['arrived']}/{metrics['scheduled']} | "
          f"mean wait {metrics['mean_waiting_time_s']:.2f} s | "
          f"return {metrics['episode_return']:g}", flush=True)
    return dict(metrics=metrics, frames=frames)


def main():
    route, = [r for r in load_manifest("test")
              if r["scenario"] == "medium" and r["seed_offset"] == 900]
    if sha256(ROOT / route["file"]) != route["sha256"]:
        raise ValueError("The Medium demand file differs from the split manifest")
    data = dict(route=route, runs={p: episode(route, p) for p in POLICIES})
    for key in ("importance", "fidelity", "evaluation"):
        with (OUT / f"{key}.csv").open(encoding="utf-8", newline="") as handle:
            data[key] = list(csv.DictReader(handle))
    with (ROOT/"reports/review/xai/original_switch.csv").open(encoding="utf8",newline="") as f:
        data["quality"] = [x for x in csv.DictReader(f) if x["scenario"]=="all" and x["tree"]=="reviewed"]
    template = Path(__file__).with_name("submission_demo.html").read_text(encoding="utf-8")
    payload = json.dumps(data, allow_nan=False, separators=(",", ":")).replace("<", "\\u003c")
    dest = ROOT / "logs/Working-Demonstration.html"
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(template.replace("__RUN_DATA__", payload), encoding="utf-8")
    print(f"Open {dest}")


if __name__ == "__main__":
    main()
