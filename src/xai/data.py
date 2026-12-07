"""Collect independent non-test episodes with frozen Task 4 controllers."""
import csv
import gzip
import json
import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile

from src.rl.splits import ROOT, load_manifest, sha256

OUT = ROOT / "reports/task5"
MODELS = ROOT / "models/xai"
POLICIES = ("dqn", "sarsa")
FEATURES = ("queue_0", "queue_1", "phase", "green_seconds", "can_switch")
PUBLISHED_RUNS = ROOT / "reports/task4/runs.csv"


def route_rows():
    rows = load_manifest()
    for key in ("file", "sha256"):
        if len({r[key] for r in rows}) != len(rows):
            raise ValueError(f"Repeated route {key} across episodes")
    for r in rows:
        if sha256(ROOT / r["file"]) != r["sha256"]:
            raise ValueError(f"Unexpected route contents: {r['file']}")
    return rows


def select_run(table, policy, demand_seed, checkpoint=None):
    with Path(table).open(encoding="utf-8", newline="") as stream:
        matches = [r for r in csv.DictReader(stream)
                   if r["controller"] == policy and int(r["demand_seed"]) == demand_seed
                   and (checkpoint is None or r["checkpoint"] == checkpoint)]
    if len(matches) != 1:
        raise ValueError(f"Expected one run for {policy}, demand seed {demand_seed}, checkpoint {checkpoint}; found {len(matches)}")
    return matches[0]


def decision_path(table, run):
    if "decision_log" in run:
        if not run["decision_log"]:
            raise ValueError("This evaluation has no decisions. Rerun with --log-decisions.")
        return Path(table).parent / run["decision_log"]
    # The original submission predates the log-path column.
    if Path(table).resolve() != PUBLISHED_RUNS:
        raise ValueError("This results table has no decision-log reference")
    return PUBLISHED_RUNS.parent / "decisions" / (
        f"{run['controller']}_{run['split']}_{run['scenario']}_d{run['demand_seed']}.jsonl.gz")


def log_path(policy, row):
    if row["split"] == "test":
        return decision_path(PUBLISHED_RUNS, select_run(PUBLISHED_RUNS, policy, row["demand_seed"]))
    return OUT / "decisions" / f"{policy}_{row['split']}_{row['scenario']}_d{row['demand_seed']}.jsonl.gz"


def run_records(table, run):
    expected = {"policy": run["controller"], "checkpoint": run["checkpoint"], "split": run["split"],
                "route_file": run["route_file"], "scenario": run["scenario"], "sumo_seed": int(run["sumo_seed"])}
    if "decision_log" in run:
        expected.update(evaluation_id=run["evaluation_id"], run_id=run["run_id"])
    for record in records(decision_path(table, run)):
        if any(record.get(key) != value for key, value in expected.items()):
            raise ValueError("Decision log identity differs from the selected evaluation row")
        yield record


def records(path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        for line in stream:
            yield json.loads(line)


def collect(job):
    from src.agents.controllers import load_policy
    from src.rl.episode import run_episode
    policy, row = job
    path = log_path(policy, row)
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    model = load_policy(ROOT / f"models/{policy}/main/best")
    run_id = f"{policy}|{row['split']}|{row['scenario']}|d{row['demand_seed']}|s{row['sumo_seed']}"
    with NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        stage = Path(temp.name)
    try:
        with gzip.open(stage, "wt", encoding="utf-8") as stream:
            run_episode(model, ROOT / row["file"], row["sumo_seed"], run_id=run_id,
                        scenario=row["scenario"], split=row["split"], decision_log=stream)
        os.replace(stage, path)
    finally:
        stage.unlink(missing_ok=True)
    print(path.name, flush=True)


if __name__ == "__main__":
    jobs = [(p, r) for r in route_rows() if r["split"] != "test" for p in POLICIES]
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(collect, jobs))

