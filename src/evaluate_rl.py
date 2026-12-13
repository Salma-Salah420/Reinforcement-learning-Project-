"""Held-out comparison of the four Task 4 controllers.

    python -m src.evaluate_rl                       # default: both baselines + models/*/main/best
    python -m src.evaluate_rl --policies fixed_time longest_queue models/dqn/main/best models/sarsa/main/best

Every controller runs on exactly the same held-out route files
(``data/splits/test``, never used for training or checkpoint selection) with
the same SUMO seed. Learned policies are frozen: epsilon = 0 and no updates.

Outputs (``reports/task4/``):
* ``runs.csv``              one row per (controller, route file) run
* ``comparison.csv/.md``    mean per controller and demand level
* ``decision_log`` in each CSV row points to that run's compressed decisions.
"""
import argparse
import csv
from contextlib import nullcontext
import gzip
import subprocess
from tempfile import NamedTemporaryFile
from uuid import uuid4
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports" / "task4"
DEFAULT_POLICIES = ["fixed_time", "longest_queue", "models/dqn/main/best", "models/sarsa/main/best"]
LABELS = {"fixed_time": "Fixed-time 60/3", "longest_queue": "Longest queue", "dqn": "DQN", "sarsa": "SARSA",
          "longest_queue_max120": "Ablation: longest queue + 120 s max green"}

FIELDS = ["controller", "policy_spec", "checkpoint", "split", "scenario", "route_file", "route_sha256",
          "demand_seed", "sumo_seed", "horizon_s", "scheduled", "departed", "arrived", "remaining",
          "completion_rate", "mean_waiting_time_s", "mean_waiting_time_arrived_s", "last_arrival_s",
          "end_time_s", "terminated", "truncated", "episode_return", "decisions", "wallclock_s", "commit",
          "run_id", "evaluation_id", "decision_log", "never_inserted", "inserted_unfinished",
          "collisions", "teleports", "emergencyStops", "emergencyBraking", "collision_events",
          "direct_scheduled", "direct_arrived", "direct_mean_wait",
          "bypass_scheduled", "bypass_arrived", "bypass_mean_wait"]


def git_commit():
    """Short HEAD SHA, with ``+dirty`` when tracked files have uncommitted changes."""
    try:
        sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True,
                             text=True, check=True).stdout.strip()
        dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=no"], cwd=ROOT,
                               capture_output=True, text=True).stdout.strip()
        return sha + ("+dirty" if dirty else "")
    except Exception:
        return ""


def _run(job):
    import sys
    sys.path.insert(0, str(ROOT))
    from src.agents.controllers import make_policy
    from src.rl.episode import run_episode
    from src.rl.splits import sha256
    spec, row, output_dir, relative_log, horizon, evaluation_id = job
    route = ROOT / row["file"]
    digest = sha256(route)
    if digest != row["sha256"]:
        raise ValueError(f"Route SHA-256 mismatch before simulation: {route}")
    policy = make_policy(spec)
    run_id = f"{policy.name}|{row['split']}|{row['scenario']}|d{row['demand_seed']}|s{row['sumo_seed']}"
    log = gzip.open(output_dir / relative_log, "xt", encoding="utf-8") if relative_log else nullcontext()
    with log as stream:
        m = run_episode(policy, route, row["sumo_seed"], run_id=run_id, scenario=row["scenario"],
                        split=row["split"], decision_log=stream, horizon=horizon, evaluation_id=evaluation_id)
    return {
        "controller": policy.name, "policy_spec": spec, "checkpoint": policy.checkpoint,
        "split": row["split"], "scenario": row["scenario"], "route_file": row["file"],
        "route_sha256": digest, "demand_seed": row["demand_seed"], "sumo_seed": row["sumo_seed"],
        "horizon_s": horizon, "run_id": run_id, "evaluation_id": evaluation_id, "decision_log": relative_log, **m,
    }


def summarize(rows, suffix="", output_dir=OUT):
    import pandas as pd
    df = pd.DataFrame(rows)
    order = [c for c in ["fixed_time", "longest_queue", "dqn", "sarsa", "longest_queue_max120"]
             if c in set(df.controller)]
    levels = [l for l in ["light", "medium", "heavy"] if l in set(df.scenario)]
    g = df.groupby(["scenario", "controller"]).agg(
        runs=("arrived", "size"),
        mean_waiting_time_s=("mean_waiting_time_s", "mean"),
        completion_rate=("completion_rate", "mean"),
        arrived=("arrived", "sum"),
        scheduled=("scheduled", "sum"),
        remaining=("remaining", "sum"),
        truncated_runs=("truncated", "sum"),
        mean_waiting_time_arrived_s=("mean_waiting_time_arrived_s", "mean"),
        episode_return=("episode_return", "mean"),
    ).reset_index()
    g["scenario"] = pd.Categorical(g["scenario"], levels)
    g["controller"] = pd.Categorical(g["controller"], order)
    g = g.sort_values(["scenario", "controller"])
    g.to_csv(output_dir / f"comparison{suffix}.csv", index=False)
    lines = ["| Demand | Controller | Runs | Mean waiting time (s) | Completion rate | Arrived / scheduled "
             "| Unfinished | Truncated runs | Mean wait, arrived only (s) |",
             "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"]
    for _, r in g.iterrows():
        arr = "" if pd.isna(r.mean_waiting_time_arrived_s) else f"{r.mean_waiting_time_arrived_s:.1f}"
        lines.append(f"| {r.scenario} | {LABELS[r.controller]} | {r.runs} | {r.mean_waiting_time_s:.1f} | "
                     f"{r.completion_rate:.3f} | {r.arrived} / {r.scheduled} | {r.remaining} | "
                     f"{int(r.truncated_runs)} | {arr} |")
    (output_dir / f"comparison{suffix}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return "\n".join(lines)


def main(argv=None):
    import sys
    sys.path.insert(0, str(ROOT))
    from src.rl.splits import load_manifest
    from src.rl.episode import check_horizon
    p = argparse.ArgumentParser()
    p.add_argument("--policies", nargs="+", default=DEFAULT_POLICIES)
    p.add_argument("--split", default="test", choices=["test", "val"])
    p.add_argument("--levels", nargs="+", choices=["light", "medium", "heavy"], default=["light", "medium", "heavy"])
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--log-decisions", action="store_true",
                   help="write per-decision JSONL for each run to reports/task4/decisions/")
    p.add_argument("--horizon", type=int, default=3600)
    p.add_argument("--out-name", default="", help="suffix for runs/comparison files, e.g. _ablation")
    p.add_argument("--output-dir", type=Path, default=OUT, help="directory for this evaluation and its logs")
    args = p.parse_args(argv)

    try:
        check_horizon(args.horizon)
    except ValueError as error:
        p.error(str(error))
    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    evaluation_id = uuid4().hex
    folder = Path("decisions") / evaluation_id
    if args.log_decisions:
        (output_dir / folder).mkdir(parents=True)
    rows = [r for r in load_manifest(args.split) if r["scenario"] in args.levels]
    jobs = []
    for index, spec in enumerate(args.policies):
        for row in rows:
            relative_log = ""
            if args.log_decisions:
                filename = f"{index}_{row['split']}_{row['scenario']}_d{row['demand_seed']}.jsonl.gz"
                relative_log = (folder / filename).as_posix()
            jobs.append((spec, row, output_dir, relative_log, args.horizon, evaluation_id))

    commit = git_commit()
    with ProcessPoolExecutor(args.workers) as pool:
        results = []
        for res in pool.map(_run, jobs):
            res["commit"] = commit
            results.append(res)
            print(f"{res['controller']:14s} {res['scenario']:6s} d{res['demand_seed']} wait="
                  f"{res['mean_waiting_time_s']:.1f}s completion={res['completion_rate']:.3f} "
                  f"remaining={res['remaining']}", flush=True)
    print(summarize(results, args.out_name, output_dir))
    with NamedTemporaryFile(mode="w", dir=output_dir, encoding="utf-8", newline="", delete=False) as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
        w.writeheader()
        w.writerows(results)
    Path(f.name).replace(output_dir / f"runs{args.out_name}.csv")


if __name__ == "__main__":
    main()
