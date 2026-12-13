"""Train free-choice explanation trees and measure switch detection separately from forced actions."""
import argparse
import csv
import json
from collections import defaultdict, Counter
from pathlib import Path
import numpy as np

from src.agents.features import AGENTS, sarsa_state
from .data import FEATURES, MODELS, POLICIES, ROOT, checked_log, model_digest, records, route_rows, sha256

DEST = ROOT / "reports/review/xai"


def save(name, rows):
    with (DEST/name).open("w", newline="", encoding="utf8") as stream:
        w = csv.DictWriter(stream, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def score(tp, tn, fp, fn):
    n = tp + tn + fp + fn
    def ratio(a, b):
        return a/b if b else None
    return dict(n=n, tp=tp, tn=tn, fp=fp, fn=fn, fidelity=ratio(tp+tn,n),
                always_hold=ratio(tn+fp,n), switch_precision=ratio(tp,tp+fp),
                switch_recall=ratio(tp,tp+fn), switch_f1=ratio(2*tp,2*tp+fp+fn),
                hold_f1=ratio(2*tn,2*tn+fp+fn))


def choose(train, val):
    from sklearn.tree import DecisionTreeClassifier
    from .fit import export_node, label_leaves
    x, y = np.asarray(train[0]), np.asarray(train[1])
    xv, yv = np.asarray(val[0]), np.asarray(val[1])
    changed = y != x[:,2]
    positive = yv != xv[:,2]
    best = None
    for depth in (2,3,4,5,6):
        for leaf in (2,10):
            for weight in (1,3,9):
                clf = DecisionTreeClassifier(max_depth=depth, min_samples_leaf=leaf, random_state=51)
                clf.fit(x,y,sample_weight=np.where(changed,weight,1))
                pred = clf.predict(xv) != xv[:,2]
                m = score(*[int(a.sum()) for a in (positive & pred, ~positive & ~pred,
                                                    ~positive & pred, positive & ~pred)])
                macro = ((m["switch_f1"] or 0) + (m["hold_f1"] or 0)) / 2
                key = (macro,m["fidelity"],-clf.get_depth(),-clf.get_n_leaves(),-weight)
                if best is None or key > best[0]:
                    best = key, clf, m, weight
    key, tree, m, weight = best
    root = export_node(tree.tree_)
    label_leaves(root, tree.classes_)
    return dict(root=root, features=FEATURES, depth=tree.get_depth(), min_leaf=tree.min_samples_leaf,
                weight=weight, validation_macro_f1=key[0], validation=m, n_train=len(y))


def train():
    DEST.mkdir(parents=True, exist_ok=True)
    for policy in POLICIES:
        batches = {a:{"train":([],[]),"val":([],[])} for a in AGENTS}
        inputs = {}
        for route in route_rows():
            if route["split"] == "test":
                continue
            path = checked_log(policy,route)
            inputs[path.name] = sha256(path)
            for r in records(path):
                if not all(r["policy_mask"]):
                    continue
                x,y = batches[r["agent"]][route["split"]]
                x.append([r["observation"][f] for f in FEATURES])
                y.append(r["requested_action"])
        for a,b in batches.items():
            saved = choose(b["train"],b["val"])
            checkpoint = f"models/{policy}/main/best"
            saved.update(checkpoint=checkpoint, agent=a, model_sha256=model_digest(ROOT/checkpoint), inputs=inputs)
            (DEST/f"{policy}_{a}.json").write_text(json.dumps(saved,indent=2))
            print(policy,a,saved["depth"],saved["validation_macro_f1"],flush=True)


def predict(tree, obs):
    node = tree["root"]
    while "feature" in node:
        node = node["left" if obs[node["feature"]] <= node["threshold"] else "right"]
    return node["phase"]


def evaluate(fresh=False):
    output, coverage = [], []
    visits = np.load(ROOT/"models/sarsa/main/best/visit_counts.npz")
    for p in POLICIES:
        matrices = defaultdict(Counter)
        counts = defaultdict(Counter)
        unseen = defaultdict(set)
        trees = {(version,a):json.loads((folder/f"{p}_{a}.json").read_text())
                 for version,folder in [("original",MODELS),("reviewed",DEST)] for a in AGENTS}
        digest = model_digest(ROOT/f"models/{p}/main/best")
        if any(trees["reviewed",a]["model_sha256"]!=digest for a in AGENTS):
            raise ValueError("Stale explanation tree")
        if fresh:
            folder = DEST.parent / "stress"
            paths = [(r,folder/f"{p}_{r['scenario']}.jsonl.gz") for r in json.loads((folder/"manifest.json").read_text())]
        else:
            paths = [(r,checked_log(p,r)) for r in route_rows() if r["split"]=="test"]
        for row,path in paths:
            for r in records(path):
                if (r["route_file"], r["sumo_seed"], r["policy"]) != (row["file"],row["sumo_seed"],p):
                    raise ValueError("Wrong logged run")
                if not all(r["policy_mask"]):
                    continue
                o,a = r["observation"],r["agent"]
                action = r["requested_action"]
                switch = o["phase"] != action
                for version in ("original","reviewed"):
                    predicted = o["phase"] != predict(trees[version,a],o)
                    category = ("t" if predicted==switch else "f")+("p" if predicted else "n")
                    for agent in (a,"all"):
                        for scenario,seed in (("all","all"),(row["scenario"],"all"),(row["scenario"],row["demand_seed"])):
                            matrices[version,agent,scenario,seed][category] += 1
                if p=="sarsa":
                    state = sarsa_state(o)
                    for key in ((a,row["demand_seed"]),(a,"all"),("all","all")):
                        counter = counts[key]
                        counter["n"] += 1
                        if np.isclose(*r["q_values"]):
                            counter["ties"] += 1
                        if not visits[a][state].any():
                            counter["unseen"] += 1
                            unseen[key].add((a,*state))
                            if "first" not in counter:
                                counter["first"] = r["time_s"]
        for (version,a,scenario,seed),c in matrices.items():
            output.append(dict(policy=p, tree=version, agent=a, scenario=scenario, seed=seed,
                               **score(*(c[k] for k in ("tp","tn","fp","fn")))))
        for (a,seed),c in counts.items():
            coverage.append(dict(agent=a,seed=seed,choices=c["n"],ties=c["ties"],unseen=c["unseen"],
                                 distinct_unseen=len(unseen[a,seed]),first_s=c.get("first") if seed!="all" else None))
    prefix = "fresh" if fresh else "original"
    save(prefix+"_switch.csv",output)
    save(prefix+"_coverage.csv",coverage)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--fresh", action="store_true", help="Score previously frozen trees on the extra stress files")
    if ap.parse_args().fresh:
        evaluate(True)
    else:
        train()
        evaluate()
