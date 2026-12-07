"""Audit decision records for all splits and preserve per-check denominators."""
import csv
from collections import Counter, defaultdict
from math import isfinite

from src.agents.features import AGENTS, legal_mask, policy_mask
from .data import FEATURES, OUT, POLICIES, log_path, records, route_rows

REQUIRED_FIELDS = (
    "observation", "agent", "step", "time_s", "route_file", "sumo_seed",
    "run_id", "policy", "split", "checkpoint", "legal_mask", "policy_mask",
    "requested_action", "executed_action", "terminated", "truncated",
)


def main():
    totals = defaultdict(Counter)
    missing_details = []
    for route in route_rows():
        split = route["split"]
        for name in POLICIES:
            steps = defaultdict(set)
            ends = []
            path = log_path(name, route)
            for line, r in enumerate(records(path), start=1):
                missing = [field for field in REQUIRED_FIELDS if field not in r]
                if "observation" in r:
                    observation = r["observation"]
                    if isinstance(observation, dict):
                        missing.extend(f"observation.{field}" for field in FEATURES if field not in observation)
                    else:
                        missing.append("observation (expected object)")
                totals[(split, "required_fields")]["fail" if missing else "pass"] += 1
                if missing:
                    missing_details.extend((split, name, path.name, line, field) for field in missing)
                    continue
                obs = r["observation"]
                agent, step = r["agent"], r["step"]
                run = f"{name}|{route['split']}|{route['scenario']}|d{route['demand_seed']}|s{route['sumo_seed']}"
                checks = {
                    "source": r["route_file"] == route["file"] and r["sumo_seed"] == route["sumo_seed"]
                              and r["run_id"] == run and r["policy"] == name and r["split"] == route["split"]
                              and r["checkpoint"] == f"models/{name}/main/best",
                    "decision_key": agent in AGENTS and step not in steps[agent] and r["time_s"] == 3*(step-1),
                    "features": all(isfinite(obs[k]) for k in FEATURES)
                                and min(obs["queue_0"], obs["queue_1"], obs["green_seconds"]) >= 0
                                and obs["phase"] in (0, 1) and obs["can_switch"] == (obs["green_seconds"] >= 9),
                    "masks": list(legal_mask(obs)) == r["legal_mask"] and list(policy_mask(obs)) == r["policy_mask"],
                    "actions": r["requested_action"] in (0, 1) and r["policy_mask"][r["requested_action"]]
                               and r["executed_action"] in (0, 1) and r["legal_mask"][r["executed_action"]],
                }
                steps[agent].add(step)
                if r["terminated"] or r["truncated"]:
                    ends.append((agent,step))
                for check, passed in checks.items():
                    totals[(split, check)]["pass" if passed else "fail"] += 1
            last = max(steps[AGENTS[0]], default=0)
            complete = last > 0 and all(steps[a] == set(range(1,last+1)) for a in AGENTS)
            complete &= sorted(ends) == sorted((a,last) for a in AGENTS)
            totals[(split, "complete_episode")]["pass" if complete else "fail"] += 1
    with (OUT / "quality_checks.csv").open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["split","check","passed","failed"])
        for (split, check), counts in sorted(totals.items()):
            writer.writerow([split,check,counts["pass"],counts["fail"]])
    with (OUT / "quality_missing_fields.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(["split", "policy", "log_file", "line", "field"])
        writer.writerows(missing_details)
    if any(counts["fail"] for counts in totals.values()):
        raise ValueError("Failed checks in reports/task5/quality_checks.csv")


if __name__ == "__main__":
    main()
