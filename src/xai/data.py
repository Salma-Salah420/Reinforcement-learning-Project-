"""Collect independent non-test episodes with frozen Task 4 controllers."""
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


def route_rows():
    rows = load_manifest()
    for key in ("file", "sha256"):
        if len({r[key] for r in rows}) != len(rows):
            raise ValueError(f"Repeated route {key} across episodes")
    for r in rows:
        if sha256(ROOT / r["file"]) != r["sha256"]:
            raise ValueError(f"Unexpected route contents: {r['file']}")
    return rows


def log_path(policy, row):
    folder = ROOT / "reports/task4/decisions" if row["split"] == "test" else OUT / "decisions"
    return folder / f"{policy}_{row['split']}_{row['scenario']}_d{row['demand_seed']}.jsonl.gz"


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

