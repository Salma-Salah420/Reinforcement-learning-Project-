"""Explain an actual decision using its matched checkpoint and surrogate."""
import json
from pathlib import Path

from src.agents.features import legal_mask, policy_mask
from .data import FEATURES, OUT, POLICIES, PUBLISHED_RUNS, REVIEWED, route_rows, run_records, select_run


def explain(record, tree=None):
    policy, agent = record["policy"], record["agent"]
    if policy not in POLICIES or record["checkpoint"] != f"models/{policy}/main/best":
        raise ValueError("Unsupported policy or checkpoint")
    if tree is None:
        tree = json.loads((REVIEWED / f"{policy}_{agent}.json").read_text())
    if (tree["checkpoint"], tree["agent"], tuple(tree["features"])) != (record["checkpoint"], agent, FEATURES):
        raise ValueError("Tree and record do not match")
    obs = record["observation"]
    mask = record["policy_mask"]
    if list(policy_mask(obs)) != mask or list(legal_mask(obs)) != record["legal_mask"]:
        raise ValueError("Observation and masks disagree")
    node = tree["root"]
    rule = []
    while "feature" in node:
        feature, cut = node["feature"], node["threshold"]
        left = obs[feature] <= cut
        rule.append(f"{feature} {'<=' if left else '>'} {cut:g}")
        node = node["left" if left else "right"]
    prediction = node["phase"]
    guard = None
    if sum(mask) == 1:
        guard = "minimum green" if not obs["can_switch"] else "maximum green with opposing demand"
    effective = mask.index(True) if guard else prediction
    keys = ("policy","checkpoint","run_id","step","time_s","agent","observation","legal_mask",
            "policy_mask","requested_action","executed_action","rejection")
    if "evaluation_id" in record:
        keys += ("evaluation_id",)
    return {**{k:record[k] for k in keys}, "tree_rule":rule, "tree_phase":prediction,
            "tree_agrees":prediction == record["requested_action"], "timing_guard":guard,
            "masked_tree_phase":effective, "agrees":effective == record["requested_action"],
            "aggregate_importance":{"file":"reports/task5/importance.csv","policy":policy,"agent":agent}}


def demo():
    import csv
    from src.xai.data import ROOT
    row = next(r for r in route_rows() if r["split"]=="test" and r["demand_seed"]==24324)
    reference = json.loads((ROOT / "reports/task4/xai_example.json").read_text())
    with (OUT / "importance.csv").open() as f:
        ranking = list(csv.DictReader(f))
    result = []
    for policy in POLICIES:
        selected_run = select_run(PUBLISHED_RUNS, policy, row["demand_seed"])
        for r in run_records(PUBLISHED_RUNS, selected_run):
            if r["step"] == 51 and r["agent"] in ("tahrir","bridge"):
                if policy=="dqn" and r["agent"]=="tahrir" and any(r.get(k) != v for k, v in reference.items()):
                    raise ValueError("Tahrir decision differs from published replay")
                output = explain(r)
                output["importance"] = [x for x in ranking if x["policy"]==policy and x["agent"]==r["agent"]]
                result.append(output)
    if len(result)!=4:
        raise ValueError("Incomplete demonstration")
    (OUT / "gui_example.json").write_text(json.dumps(result,indent=2))
    lines = []
    for item in result:
        conditions = " and ".join(item["tree_rule"]) or "single leaf"
        lines.append(f"{item['policy']} | {item['agent']} | {item['time_s']} s | "
                     f"requested {item['requested_action']}, executed {item['executed_action']} | "
                     f"tree {item['tree_phase']} ({conditions}) | guard: {item['timing_guard']} | "
                     f"agreement after mask: {item['agrees']}")
        for ranking_row in item["importance"]:
            lines.append(f"  {ranking_row['group']}: changed fraction {ranking_row['change_fraction']}"
                         f" across {ranking_row['eligible']} eligible decisions")
    with (REVIEWED / "original_switch.csv").open(encoding="utf-8", newline="") as stream:
        bridge_fidelity = next(
            float(row["fidelity"]) for row in csv.DictReader(stream)
            if (row["policy"], row["tree"], row["agent"], row["scenario"]) == ("dqn", "reviewed", "bridge", "all")
        )
    lines.extend([
        "",
        f"Limitation - At Bridge, the decision tree matched DQN on {bridge_fidelity:.1%} of held-out "
        "decisions where both phases were available. The displayed rule explains the tree's "
        "prediction and may differ from the controller's actual choice.",
    ])
    summary = "\n".join(lines)
    (OUT / "demo_output.txt").write_text(summary + "\n", encoding="utf-8")
    print(summary)


def explain_run(table, policy, seed, agent, step, checkpoint=None):
    run = select_run(table, policy, seed, checkpoint)
    for record in run_records(table, run):
        if record["agent"] == agent and record["step"] == step:
            return explain(record)
    raise ValueError(f"No decision for {agent} at step {step} in the selected run")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=Path, help="evaluation CSV to read for the GUI")
    parser.add_argument("--policy", choices=POLICIES)
    parser.add_argument("--demand-seed", type=int)
    parser.add_argument("--checkpoint")
    parser.add_argument("--agent")
    parser.add_argument("--step", type=int)
    args = parser.parse_args()
    if all(value is None for value in vars(args).values()):
        demo()
    elif None in (args.runs, args.policy, args.demand_seed, args.agent, args.step):
        parser.error("provide --runs, --policy, --demand-seed, --agent and --step")
    else:
        print(json.dumps(explain_run(args.runs, args.policy, args.demand_seed, args.agent,
                                     args.step, args.checkpoint), indent=2))

