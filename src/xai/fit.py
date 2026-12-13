"""Select shallow surrogate trees on validation episodes and score held-out decisions."""
import json
from collections import Counter

import pandas as pd
from matplotlib.figure import Figure
from sklearn.tree import DecisionTreeClassifier

from src.agents.features import AGENTS
from .data import FEATURES, MODELS, OUT, POLICIES, checked_log, records, route_rows
from .explain import explain


def export_node(tree, index=0):
    left = tree.children_left[index]
    if left < 0:
        return {"class_index": int(tree.value[index,0].argmax())}
    return {"feature": FEATURES[tree.feature[index]], "threshold":float(tree.threshold[index]),
            "left":export_node(tree,left),"right":export_node(tree,tree.children_right[index])}


def label_leaves(node, classes):
    if "class_index" in node:
        node["phase"] = int(classes[node.pop("class_index")])
    else:
        label_leaves(node["left"],classes)
        label_leaves(node["right"],classes)


def fit():
    routes = route_rows()
    MODELS.mkdir(parents=True,exist_ok=True)
    scores, counts, examples = [], [], {}
    for policy in POLICIES:
        batches = {a:{"train":[],"val":[],"test":[]} for a in AGENTS}
        for row in routes:
            path = checked_log(policy,row)
            if not path.exists():
                raise FileNotFoundError(f"Generate independent episodes with python -m src.xai.data: {path}")
            size = Counter()
            for r in records(path):
                if (r["route_file"],r["split"],r["policy"],r["checkpoint"]) != (
                    row["file"],row["split"],policy,f"models/{policy}/main/best"):
                    raise ValueError("Decision provenance mismatch")
                batches[r["agent"]][row["split"]].append(r)
                size[r["agent"]] += 1
            for agent in AGENTS:
                counts.append({**row,"agent":agent,"policy":policy,"examples":size[agent]})
        for agent,batch in batches.items():
            x = {s:[[r["observation"][k] for k in FEATURES] for r in rows] for s,rows in batch.items()}
            y = {s:[r["requested_action"] for r in rows] for s,rows in batch.items()}
            learners = [DecisionTreeClassifier(max_depth=d,min_samples_leaf=10,random_state=51).fit(x["train"],y["train"])
                        for d in (2,3,4,5)]
            tree = max(learners,key=lambda m:m.score(x["val"],y["val"]))
            root = export_node(tree.tree_)
            label_leaves(root,tree.classes_)
            saved = dict(checkpoint=f"models/{policy}/main/best",agent=agent,features=FEATURES,
                         root=root,depth=tree.max_depth,validation_accuracy=tree.score(x["val"],y["val"]))
            outputs = [explain(r,saved) for r in batch["test"]]
            for label,rows in [("all",outputs),
                               ("two_choices",[o for o in outputs if o["timing_guard"] is None]),
                               ("timing_guard",[o for o in outputs if o["timing_guard"] is not None])]:
                matches = sum(o["agrees"] for o in rows)
                raw_matches = sum(o["tree_agrees"] for o in rows)
                scores.append(dict(policy=policy,agent=agent,subset=label,n=len(rows),matches=matches,
                                   raw_matches=raw_matches,raw_fidelity=raw_matches/len(rows) if rows else None,
                                   fidelity=matches/len(rows) if rows else None))
            for match in (True,False):
                sample = next((o for o in outputs if all(o["policy_mask"]) and o["agrees"]==match),None)
                if sample:
                    examples[f"{policy}_{agent}_{match}"]=sample
            (MODELS / f"{policy}_{agent}.json").write_text(json.dumps(saved,indent=2))
    fidelity = pd.DataFrame(scores)
    fidelity.to_csv(OUT / "fidelity.csv", index=False)
    choices = fidelity[fidelity.subset == "two_choices"]
    chart = Figure(figsize=(8, 4.5), layout="constrained")
    axis = chart.subplots()
    percentages = choices.pivot(index="agent", columns="policy", values="fidelity") * 100
    percentages.rename(columns=str.upper).plot.bar(ax=axis, rot=0, color=["#185680", "#c17425"])
    axis.set(xlabel="Signal agent", ylabel="Agreement (%)", ylim=(0, 108),
             title="Tree agreement when both phases were available")
    for bars in axis.containers:
        axis.bar_label(bars, fmt="%.1f", padding=2)
    chart.savefig(OUT / "fidelity.png", dpi=160)
    pd.DataFrame(counts).to_csv(OUT / "split_counts.csv",index=False)
    (OUT / "rules.json").write_text(json.dumps(examples,indent=2))


if __name__ == "__main__":
    fit()

