"""Conditional permutation of observed inputs, evaluated on frozen controllers."""
from collections import defaultdict
from functools import lru_cache
from random import Random

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.agents.controllers import load_policy
from src.agents.features import AGENTS, legal_mask
from .data import FEATURES, OUT, POLICIES, ROOT, checked_log, records, route_rows

GROUPS = {"queues": (0,1), "phase": (2,), "timing": (3,4)}
SEED = 51
REPEATS = 5


def analyze():
    OUT.mkdir(parents=True, exist_ok=True)
    results, audits = [], []
    for name in POLICIES:
        model = load_policy(ROOT / f"models/{name}/main/best")
        for agent in AGENTS:
            @lru_cache(None)
            def query(state):
                obs = dict(zip(FEATURES,state))
                mask = model.mask(obs)
                return tuple(mask), int(model.controllers[agent].act(obs, mask))

            examples = []
            for row in route_rows():
                if row["split"] != "test":
                    continue
                steps = set()
                for r in records(checked_log(name,row)):
                    if r["agent"] != agent:
                        continue
                    obs = r["observation"]
                    state = tuple(obs[k] for k in FEATURES)
                    mask, action = query(state)
                    key = f"{name}|test|{row['scenario']}|d{row['demand_seed']}|s{row['sumo_seed']}"
                    valid = (r["run_id"] == key and r["step"] not in steps and
                             r["checkpoint"] == model.checkpoint and r["route_file"] == row["file"]
                             and r["time_s"] == (r["step"]-1)*3 and min(state[:2]) >= 0
                             and state[2] in (0,1) and state[3] >= 0 and state[4] == (state[3]>=9)
                             and list(mask) == r["policy_mask"] and list(legal_mask(obs)) == r["legal_mask"]
                             and action == r["requested_action"])
                    if not valid:
                        raise ValueError(f"Invalid decision {key}/{agent}/{r['step']}")
                    steps.add(r["step"])
                    if all(mask):
                        examples.append((row["file"],state,action))
                if not steps or len(steps) != max(steps):
                    raise ValueError("Incomplete decision sequence")
                audits.append(dict(policy=name,agent=agent,route=row["file"],passed=len(steps),failed=0))
            for group, indices in GROUPS.items():
                # Condition on the complementary raw inputs and route. Every
                # substituted observation is itself a recorded valid state.
                pools = defaultdict(list)
                for route,state,action in examples:
                    pools[(route,tuple(x for i,x in enumerate(state) if i not in indices))].append((state,action))
                pools = [p for p in pools.values() if len({s for s,a in p})>1]
                eligible = sum(map(len,pools))
                rates = []
                for repeat in range(REPEATS):
                    rng = Random(SEED+repeat)
                    changed = 0
                    for pool in pools:
                        donors = [s for s,a in pool]
                        rng.shuffle(donors)
                        for (_,original), donor in zip(pool,donors):
                            mask,new = query(donor)
                            if not all(mask):
                                raise ValueError("Permutation altered available actions")
                            changed += new != original
                    if eligible:
                        rates.append(changed/eligible)
                results.append(dict(policy=name,agent=agent,group=group,eligible=eligible,
                    two_choice=len(examples),change_fraction=np.mean(rates) if rates else None,
                    repeat_sd=np.std(rates) if rates else None,repeats=REPEATS,seed=SEED))
    table = pd.DataFrame(results).sort_values(["policy","agent","change_fraction"],ascending=[True,True,False])
    table.to_csv(OUT / "importance.csv", index=False)
    pd.DataFrame(audits).to_csv(OUT / "decision_checks.csv",index=False)
    ax = table.pivot(index=["policy","agent"],columns="group",values="change_fraction").plot.bar(figsize=(10,5),rot=25)
    ax.set_ylabel("Fraction of eligible choices changed")
    ax.figure.tight_layout()
    ax.figure.savefig(OUT / "importance.png")
    plt.close(ax.figure)


if __name__ == "__main__":
    analyze()

