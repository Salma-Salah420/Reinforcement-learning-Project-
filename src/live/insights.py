"""Join the live controller decision to its fitted surrogate and evaluation evidence."""
import csv
import json
from functools import lru_cache

from src.agents.features import legal_mask
from src.xai.data import ROOT, OUT, model_digest

MODELS = ROOT / "reports/review/xai"
from src.xai.explain import explain
from src.env.traffic_env import JUNCTIONS


@lru_cache(maxsize=8)
def tree(policy, agent):
    saved = json.loads((MODELS / f"{policy}_{agent}.json").read_text(encoding="utf-8"))
    if saved["model_sha256"] != model_digest(ROOT / saved["checkpoint"]):
        raise ValueError("Checkpoint changed. Regenerate the explanation tree before replay.")
    return saved


def decisions(policy, observations, masks, requested, info, rewards, decision_time, step):
    results = {}
    values = policy.q_values(observations)
    for agent, obs in observations.items():
        record = dict(policy=policy.name, checkpoint=policy.checkpoint, run_id="live",
                      step=step, time_s=decision_time, agent=agent, observation=obs,
                      legal_mask=legal_mask(obs).tolist(), policy_mask=masks[agent].tolist(),
                      requested_action=requested[agent], executed_action=info["executed_actions"][agent],
                      rejection=info["rejections"].get(agent))
        results[agent] = explain(record, tree(policy.name, agent))
        results[agent]["q_values"] = [float(q) for q in values[agent]]
        if policy.name == "sarsa":
            cell = policy.controllers[agent].state(obs)
            results[agent]["visits"] = visits()[agent][cell].tolist()
        results[agent]["reward"] = float(rewards[agent])
    return results


@lru_cache(maxsize=1)
def visits():
    import numpy as np
    with np.load(ROOT/"models/sarsa/main/best/visit_counts.npz") as arrays:
        return {agent:arrays[agent] for agent in arrays.files}


def reports():
    result = {}
    for name in ("evaluation", "importance", "fidelity"):
        with (OUT / f"{name}.csv").open(encoding="utf-8", newline="") as stream:
            result[name] = list(csv.DictReader(stream))
    result["examples"] = json.loads((OUT / "gui_example.json").read_text(encoding="utf-8"))
    result["examples"] = [explain(r, tree(r["policy"], r["agent"])) for r in result["examples"]]
    with (MODELS/"original_switch.csv").open(newline="",encoding="utf-8") as stream:
        result["switches"] = [r for r in csv.DictReader(stream)
                              if r["tree"]=="reviewed" and r["scenario"]=="all"]
    result["trees"] = {
        policy: {agent: tree(policy, agent)["root"] for agent in JUNCTIONS}
        for policy in ("dqn", "sarsa")
    }
    def load_runs(group):
        with (ROOT/f"reports/review/{group}/runs.csv").open(encoding="utf8",newline="") as stream:
            return list(csv.DictReader(stream))
    result["runs"] = load_runs("replay")
    result["hybrids"] = [r for group in ("relief","sarsa_relief") for r in load_runs(group)
                         if r["scenario"] == "heavy"]
    return result
