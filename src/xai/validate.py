"""Audit decision logs and report the source line of each failed row check."""
import csv
import gzip
import json
from collections import Counter, defaultdict

from src.agents.features import AGENTS, legal_mask, policy_mask
from .data import FEATURES, OUT, POLICIES, log_path, route_rows

MIN_GREEN_SECONDS = 9
REQUIRED_FIELDS = (
    "observation", "agent", "step", "time_s", "route_file", "sumo_seed",
    "run_id", "policy", "split", "checkpoint", "legal_mask", "policy_mask",
    "requested_action", "executed_action", "rejection", "terminated", "truncated",
)


def records(path):
    with gzip.open(path, "rb") as stream:
        for line in stream:
            try:
                yield json.loads(line)
            except (UnicodeDecodeError, ValueError):
                yield None


def missing_fields(row):
    if not isinstance(row, dict):
        return ["record (expected JSON object)"]
    missing = [field for field in REQUIRED_FIELDS if field not in row]
    if "observation" in row:
        obs = row["observation"]
        if isinstance(obs, dict):
            missing.extend(f"observation.{key}" for key in FEATURES if key not in obs)
        else:
            missing.append("observation (expected object)")
    return missing


def is_phase(value):
    return type(value) is int and value in (0, 1)


def valid_mask(value):
    return isinstance(value, list) and len(value) == 2 and all(type(bit) is bool for bit in value)


def execution_matches(row):
    obs = row["observation"]
    requested, executed = row["requested_action"], row["executed_action"]
    if not is_phase(requested) or not is_phase(executed):
        return False
    if requested == obs["phase"] or obs["can_switch"]:
        return executed == requested and row["rejection"] is None
    elapsed = obs["green_seconds"]
    rejection = row["rejection"]
    return executed == obs["phase"] and isinstance(rejection, dict) and all(
        rejection.get(key) == expected for key, expected in (
            ("reason", "minimum_green_not_met"),
            ("green_elapsed_seconds", elapsed),
            ("minimum_green_seconds", MIN_GREEN_SECONDS),
            ("remaining_seconds", MIN_GREEN_SECONDS - elapsed),
        )
    )


def main():
    totals = defaultdict(Counter)
    missing_details, failures = [], []
    for route in route_rows():
        split = route["split"]
        for name in POLICIES:
            steps = defaultdict(set)
            ends = []
            path = log_path(name, route)
            run = f"{name}|{split}|{route['scenario']}|d{route['demand_seed']}|s{route['sumo_seed']}"
            for line, row in enumerate(records(path), start=1):
                location = (split, name, path.name, line)
                missing = missing_fields(row)
                totals[(split, "required_fields")]["fail" if missing else "pass"] += 1
                if missing:
                    missing_details.extend((*location, field) for field in missing)
                    failures.append((*location, "required_fields", ", ".join(missing)))
                    continue

                obs = row["observation"]
                agent, step = row["agent"], row["step"]
                valid_key = agent in AGENTS and type(step) is int and step > 0
                valid_obs = (is_phase(obs["phase"]) and type(obs["can_switch"]) is bool
                             and all(type(obs[k]) is int and obs[k] >= 0
                                     for k in ("queue_0", "queue_1", "green_seconds"))
                             and obs["can_switch"] == (obs["green_seconds"] >= MIN_GREEN_SECONDS))
                masks_ok = (valid_obs and all(valid_mask(row[k]) for k in ("legal_mask", "policy_mask"))
                            and list(legal_mask(obs)) == row["legal_mask"]
                            and list(policy_mask(obs)) == row["policy_mask"])
                requested = row["requested_action"]
                checks = {
                    "source": (row["route_file"] == route["file"] and row["sumo_seed"] == route["sumo_seed"]
                               and row["run_id"] == run and row["policy"] == name and row["split"] == split
                               and row["checkpoint"] == f"models/{name}/main/best", "unexpected run or checkpoint"),
                    "decision_key": (valid_key and step not in steps[agent] and row["time_s"] == 3*(step-1),
                                     "invalid agent, duplicate step or inconsistent timestamp"),
                    "features": (valid_obs, "invalid phase, queue counts, green age or switch permission"),
                    "masks": (masks_ok, "expected two boolean flags matching the observation in each mask"),
                    "actions": (masks_ok and is_phase(requested) and row["policy_mask"][requested],
                                "frozen policy must request an available phase"),
                    "execution": (valid_obs and execution_matches(row),
                                  "executed phase or rejection disagrees with the requested phase and timing"),
                    "end_flags": (type(row["terminated"]) is bool and type(row["truncated"]) is bool
                                  and not (row["terminated"] and row["truncated"]), "invalid episode-end flags"),
                }
                if valid_key:
                    steps[agent].add(step)
                    if row["terminated"] is True or row["truncated"] is True:
                        ends.append((agent, step))
                for check, (passed, reason) in checks.items():
                    totals[(split, check)]["pass" if passed else "fail"] += 1
                    if not passed:
                        failures.append((*location, check, reason))

            reference = steps[AGENTS[0]]
            last = max(reference, default=0)
            complete = last > 0 and len(reference) == last and all(steps[a] == reference for a in AGENTS)
            complete &= sorted(ends) == sorted((a, last) for a in AGENTS)
            totals[(split, "complete_episode")]["pass" if complete else "fail"] += 1
            if not complete:
                failures.append((split, name, path.name, "", "complete_episode", "incomplete steps or end flags"))

    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / "quality_checks.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(["split", "check", "passed", "failed"])
        for (split, check), counts in sorted(totals.items()):
            writer.writerow([split, check, counts["pass"], counts["fail"]])
    for file, columns, details in (
        ("quality_missing_fields.csv", ["field"], missing_details),
        ("quality_failures.csv", ["check", "reason"], failures),
    ):
        with (OUT / file).open("w", newline="", encoding="utf-8") as stream:
            writer = csv.writer(stream)
            writer.writerow(["split", "policy", "log_file", "line", *columns])
            writer.writerows(details)
    if failures:
        raise ValueError("Failed checks in reports/task5/quality_checks.csv (details in quality_failures.csv)")


if __name__ == "__main__":
    main()
