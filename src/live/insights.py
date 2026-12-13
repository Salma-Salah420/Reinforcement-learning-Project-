"""Join the live controller decision to its fitted surrogate and evaluation evidence."""
import csv
import json
from functools import lru_cache

from src.agents.features import legal_mask
from src.xai.data import MODELS, OUT
from src.xai.explain import explain
from src.env.traffic_env import JUNCTIONS


@lru_cache(maxsize=8)
def tree(policy, agent):
    return json.loads((MODELS / f"{policy}_{agent}.json").read_text(encoding="utf-8"))


def decisions(policy, observations, masks, requested, info, rewards, decision_time, step):
    results = {}
    for agent, obs in observations.items():
        record = dict(policy=policy.name, checkpoint=policy.checkpoint, run_id="live",
                      step=step, time_s=decision_time, agent=agent, observation=obs,
                      legal_mask=legal_mask(obs).tolist(), policy_mask=masks[agent].tolist(),
                      requested_action=requested[agent], executed_action=info["executed_actions"][agent],
                      rejection=info["rejections"].get(agent))
        results[agent] = explain(record, tree(policy.name, agent))
        results[agent]["reward"] = float(rewards[agent])
    return results


def reports():
    result = {}
    for name in ("evaluation", "importance", "fidelity"):
        with (OUT / f"{name}.csv").open(encoding="utf-8", newline="") as stream:
            result[name] = list(csv.DictReader(stream))
    result["examples"] = json.loads((OUT / "gui_example.json").read_text(encoding="utf-8"))
    result["trees"] = {
        policy: {agent: tree(policy, agent)["root"] for agent in JUNCTIONS}
        for policy in ("dqn", "sarsa")
    }
    return result
