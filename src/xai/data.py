"""Collect independent non-test episodes with frozen controllers."""
import csv
import gzip
import hashlib
import json
import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile

from src.rl.splits import ROOT, load_manifest, sha256

OUT = ROOT / "reports/task5"
MODELS = ROOT / "models/xai"             # first version, kept for the v1/v2 comparison
REVIEWED = ROOT / "reports/review/xai"   # official trees used for explanations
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


def source_digest(path):
    # Git may check text out as CRLF on Windows and LF in CI.
    if path.suffix in (".py", ".xml", ".json"):
        return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    return sha256(path)


def model_digest(folder):
    files = [p for p in sorted(Path(folder).iterdir()) if p.suffix in (".pt",".npz",".json")]
    if not files:
        raise ValueError("No checkpoint files")
    return hashlib.sha256(json.dumps([(p.name,source_digest(p)) for p in files]).encode()).hexdigest()


def identity(policy, row):
    return dict(policy=policy, checkpoint=model_digest(ROOT / f"models/{policy}/main/best"),
                route=sha256(ROOT / row["file"]), sumo_seed=row["sumo_seed"],
                network=source_digest(ROOT / "scenarios/galaa/03-Multi-Agent-RL/Circle.net.xml"),
                environment=source_digest(ROOT / "scenarios/galaa/03-Multi-Agent-RL/galaa_env.py"),
                features=source_digest(ROOT / "src/agents/features.py"),
                controller=source_digest(ROOT / "src/agents/controllers.py"))


def is_current(path, fingerprint):
    meta = path.with_suffix(".identity.json")
    if not (path.is_file() and meta.is_file()):
        return False
    try:
        return json.loads(meta.read_text()) == {**fingerprint, "log":sha256(path)}
    except (ValueError, OSError):
        return False


def checked_log(policy, row):
    path = log_path(policy, row)
    if not is_current(path, identity(policy,row)):
        raise ValueError(f"Missing or stale log for {path}. Refresh train/val logs or re-evaluate the test checkpoint.")
    return path


def collect(job):
    from src.agents.controllers import load_policy
    from src.rl.episode import run_episode
    policy, row = job
    path = log_path(policy, row)
    if row["split"] == "test":
        raise ValueError("Published test records must be generated through evaluation")
    fingerprint = identity(policy,row)
    if is_current(path, fingerprint):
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
        if fingerprint != identity(policy, row):
            raise ValueError("Inputs changed during collection")
        os.replace(stage, path)
        path.with_suffix(".identity.json").write_text(json.dumps({**fingerprint,"log":sha256(path)}, indent=2))
    finally:
        stage.unlink(missing_ok=True)
    print(path.name, flush=True)


if __name__ == "__main__":
    jobs = [(p, r) for r in route_rows() if r["split"] != "test" for p in POLICIES]
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(collect, jobs))

