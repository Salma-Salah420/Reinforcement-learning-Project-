
"""Generate a detailed SUMO demo trace using GalaaEnv."""
import sys
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

sys.path.insert(
    0,
    str(ROOT / "scenarios" / "galaa" / "03-Multi-Agent-RL")
)

from galaa_env import GalaaEnv


SCENARIO = "light"
SEED = 23423

ROUTE_FILE = (
    ROOT / "data" / "final" / "scenarios"
    / f"{SCENARIO}.rou.xml"
)

TRACE_FILE = ROOT / "data" / "final" / "demo_trace.jsonl"

AGENTS = ("bridge", "tahrir", "mesaha", "degaulle")
ACTIONS = {agent: 0 for agent in AGENTS}

TRACE_FILE.parent.mkdir(parents=True, exist_ok=True)

env = GalaaEnv(gui=False)

departed_all = set()
arrived_all = set()
pending_observed_all = set()
delayed_all = {}

try:
    obs = env.reset(
        seed=SEED,
        sumo_args=("--route-files", str(ROUTE_FILE.resolve()))
    )

    with TRACE_FILE.open("w", encoding="utf-8") as trace:

        step_number = 0

        while not env.done:

            obs, rewards, terminated, truncated, info = env.step(
                dict(ACTIONS)
            )

            step_number += 1

            # Use all departure events captured inside GalaaEnv.step().
            departure_events = info["departed_vehicles"]
            delayed_events = info["delayed_departures"]

            departed_now = {
                event["vehicle_id"]
                for event in departure_events
            }

            arrived_now = set(info["arrived_vehicles"])
            pending_now = set(info["delayed_vehicles"])

            departed_all.update(departed_now)
            arrived_all.update(arrived_now)
            pending_observed_all.update(pending_now)

            for event in delayed_events:
                delayed_all[event["vehicle_id"]] = event

            record = {
                "scenario": SCENARIO,
                "seed": SEED,
                "step": step_number,
                "time_seconds": info["time"],

                "requested_actions": info["requested_actions"],
                "executed_actions": info["executed_actions"],
                "action_rejection_reason": info["rejections"],

                "observations": obs,
                "rewards": rewards,

                "departed_this_step": sorted(departed_now),
                "departure_events": departure_events,
                "departed_total": len(departed_all),

                "delayed_departures_this_step": delayed_events,
                "delayed_departures_total": len(delayed_all),

                "pending_vehicles": sorted(pending_now),
                "vehicles_observed_pending": sorted(
                    pending_observed_all
                ),

                "arrived_this_step": sorted(arrived_now),
                "arrived_total": len(arrived_all),

                "remaining": info["remaining"],
                "terminated": terminated,
                "truncated": truncated
            }

            trace.write(
                json.dumps(record, ensure_ascii=False) + "\n"
            )

    print("TRACE CREATED:", TRACE_FILE)
    print("Scenario:", SCENARIO)
    print("Seed:", SEED)
    print("Steps:", step_number)
    print("Scheduled vehicles:", len(env.scheduled_departures))
    print("Departed:", len(departed_all))
    print("Delayed departures:", len(delayed_all))
    print("Arrived:", len(arrived_all))
    print("Vehicles observed pending:", len(pending_observed_all))
    print("Remaining:", info["remaining"])
    print("Final time:", info["time"])

finally:
    env.close()
