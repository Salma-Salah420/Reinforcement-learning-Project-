"""Rebuild the final matched comparison from Task 4's per-run measurements."""
import itertools
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.xai.data import OUT, ROOT, PUBLISHED_RUNS, route_rows, run_records, select_run


def verify_reference(summary):
    for level, pair in [("medium",(888,888)), ("heavy",(852,1332))]:
        if tuple(summary.loc[(level,"dqn"),["arrived","scheduled"]]) != pair:
            raise ValueError(f"Historical DQN totals differ for {level}")


def main(verify=False):
    OUT.mkdir(parents=True, exist_ok=True)
    runs = pd.read_csv(ROOT / "reports/task4/runs.csv")
    rows = [r for r in route_rows() if r["split"] == "test"]
    policies = ["fixed_time", "longest_queue", "dqn", "sarsa"]
    expected = set(itertools.product(policies, (r["file"] for r in rows)))
    if len(runs) != len(expected) or set(zip(runs.controller, runs.route_file)) != expected:
        raise ValueError("Missing or duplicate policy/route pairs")
    queues = []
    for r in rows:
        batch = runs[runs.route_file == r["file"]]
        for column, key in [("route_sha256","sha256"), ("demand_seed","demand_seed"),
                            ("sumo_seed","sumo_seed"), ("scenario","scenario"), ("scheduled","vehicles")]:
            if not batch[column].eq(r[key]).all():
                raise ValueError(f"Mismatch in {column} for {r['file']}")
        if not batch.horizon_s.eq(3600).all():
            raise ValueError("Unexpected horizon")
        # Compare the same timestamps up to the earliest end across controllers.
        until = batch.end_time_s.min()
        for policy in policies:
            buckets = {}
            selected_run = select_run(PUBLISHED_RUNS, policy, r["demand_seed"])
            for rec in run_records(PUBLISHED_RUNS, selected_run):
                if rec["time_s"] >= until:
                    continue
                for phase in (0, 1):
                    key = (rec["agent"], phase)
                    buckets.setdefault(key, []).append(rec["observation"][f"queue_{phase}"])
            for (agent, phase), counts in buckets.items():
                queues.append(dict(controller=policy, scenario=r["scenario"], route=r["file"],
                                   agent=agent, phase=phase, samples=len(counts), mean_queue=np.mean(counts)))
    if (not np.allclose(runs.arrived / runs.scheduled, runs.completion_rate)
            or not (runs.remaining == runs.scheduled-runs.arrived).all()
            or not (runs.last_arrival_s.isna() == (runs.remaining > 0)).all()):
        raise ValueError("Inconsistent completion accounting")
    summary = runs.groupby(["scenario","controller"]).agg(wait_seconds=("mean_waiting_time_s","mean"),
        completion=("completion_rate","mean"), arrived=("arrived","sum"), scheduled=("scheduled","sum"),
        unfinished=("remaining","sum"), truncated_runs=("truncated","sum"))
    if verify:
        verify_reference(summary)
    runs.to_csv(ROOT / "reports/runs.csv", index=False)
    summary.to_csv(OUT / "evaluation.csv")
    pd.DataFrame(queues).to_csv(OUT / "approaches.csv", index=False)
    fig, axes = plt.subplots(1,2,figsize=(11,4))
    for col, ax, unit in zip(["wait_seconds","completion"],axes,["Seconds per scheduled vehicle","Fraction arriving"]):
        summary[col].unstack().loc[["light","medium","heavy"]].plot.bar(ax=ax,rot=0)
        ax.set_ylabel(unit)
        ax.set_xlabel("Traffic demand")
    fig.tight_layout()
    fig.savefig(OUT / "evaluation.png")
    plt.close(fig)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify-reference", action="store_true")
    main(parser.parse_args().verify_reference)

