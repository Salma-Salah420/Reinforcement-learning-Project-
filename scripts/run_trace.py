


import sys
import json
import copy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

sys.path.insert(
    0,
    str(ROOT / "scenarios" / "galaa" / "03-Multi-Agent-RL")
)

from galaa_env import GalaaEnv


SCENARIO = "light"
SEED = 23423

TRACE_FILE = ROOT / "data" / "final" / "demo_trace.jsonl"

AGENTS = ("bridge", "tahrir", "mesaha", "degaulle")
ACTIONS = {agent: 0 for agent in AGENTS}

POLICY = "hold_phase_zero"

TRACE_FILE.parent.mkdir(parents=True, exist_ok=True)

env = GalaaEnv(gui=False)

departed_all = set()
arrived_all = set()
pending_observed_all = set()
delayed_all = {}

try:
    obs = env.reset(
        scenario=SCENARIO,
        seed=SEED
    )

    with TRACE_FILE.open("w", encoding="utf-8") as trace:
        step_number = 0

        while not env.done:
            obs_before = copy.deepcopy(obs)

            action_mask = {
                agent: [
                    bool(
                        state["can_switch"]
                        or phase == state["phase"]
                    )
                    for phase in (0, 1)
                ]
                for agent, state in obs_before.items()
            }

            obs_after, rewards, terminated, truncated, info = env.step(
                dict(ACTIONS)
            )

            step_number += 1

            vehicles = []

            for vehicle_id in sorted(env.conn.vehicle.getIDList()):
                x, y = env.conn.vehicle.getPosition(vehicle_id)

                vehicles.append({
                    "id": vehicle_id,
                    "x": float(x),
                    "y": float(y),
                    "angle": float(
                        env.conn.vehicle.getAngle(vehicle_id)
                    )
                })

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
                "policy": POLICY,

                "obs_before": obs_before,
                "action_mask": action_mask,

                "requested_actions": info["requested_actions"],
                "executed_actions": info["executed_actions"],
                "action_rejection_reason": info["rejections"],

                "obs_after": obs_after,
                "observations": obs_after,
                "rewards": rewards,

                "vehicles": vehicles,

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

            obs = obs_after

    print("TRACE CREATED:", TRACE_FILE)
    print("Scenario:", SCENARIO)
    print("Seed:", SEED)
    print("Policy:", POLICY)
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
