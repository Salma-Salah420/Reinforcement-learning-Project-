"""Run one SUMO episode with a frozen multi-agent policy, measure it and
optionally write per-decision records for XAI.

Metric definitions (agreed denominators, see docs/task4-implementation.md):

* scheduled   = vehicles in the route file
* arrived     = vehicles that finished before the 3,600 s cutoff
* completion_rate = arrived / scheduled
* mean_waiting_time_s = sum over ALL scheduled vehicles of
      (time halted in the network, SUMO ``waitingTime``)
    + (insertion delay, SUMO ``departDelay``; for a vehicle never inserted
       by the cutoff: cutoff - scheduled depart)
  divided by ``scheduled``. Unfinished trips therefore count with the
  waiting they accumulated up to the cutoff.
* mean_waiting_time_arrived_s = same sum over arrived vehicles / arrived
* last_arrival_s = last arrival time when every trip finished, else empty and
  ``truncated`` = True with ``remaining`` vehicles.
"""
import json
from src.rl.diagnostics import measurement_args, measurements
import tempfile
import time as wallclock
import xml.etree.ElementTree as ET
from pathlib import Path

from src.env.traffic_env import GalaaEnv, HORIZON, INTERVAL
from src.agents.features import AGENTS, legal_mask

ROOT = Path(__file__).resolve().parents[2]


def scheduled_departures(route_file):
    root = ET.parse(route_file).getroot()
    return {v.get("id"): float(v.get("depart")) for v in root.findall("vehicle")}


def trip_metrics(route_file, tripinfo_file, cutoff):
    schedule = scheduled_departures(route_file)
    infos = {t.get("id"): t for t in ET.parse(tripinfo_file).findall("tripinfo")}
    total_wait, arrived_wait, arrivals = 0.0, 0.0, []
    for vid, depart in schedule.items():
        t = infos.get(vid)
        if t is None:  # never inserted before the cutoff
            total_wait += max(0.0, cutoff - depart)
            continue
        wait = float(t.get("waitingTime")) + float(t.get("departDelay"))
        total_wait += wait
        if t.get("vaporized", "") == "" and float(t.get("arrival")) >= 0:
            arrivals.append(float(t.get("arrival")))
            arrived_wait += wait
    n, a = len(schedule), len(arrivals)
    return {
        "scheduled": n,
        "departed": len(infos),
        "arrived": a,
        "remaining": n - a,
        "never_inserted": n - len(infos),
        "inserted_unfinished": len(infos) - a,
        "completion_rate": a / n,
        "mean_waiting_time_s": total_wait / n,
        "mean_waiting_time_arrived_s": (arrived_wait / a) if a else None,
        "last_arrival_s": max(arrivals) if a == n else None,
    }


def _jsonable(obs):
    return {k: (bool(v) if k == "can_switch" else (int(v) if k in ("phase",) else float(v) if isinstance(v, float) else v))
            for k, v in obs.items()}


def check_horizon(horizon):
    if not 0 < horizon <= HORIZON or horizon % INTERVAL:
        raise ValueError(f"horizon must be a positive multiple of {INTERVAL} seconds up to {HORIZON}")


def run_episode(policy, route_file, sumo_seed, run_id="run", scenario="", split="",
                decision_log=None, gui=False, horizon=HORIZON, print_agents=None, print_from=0,
                evaluation_id=None, network=None):
    """Evaluate a frozen ``MultiAgentPolicy``. Returns a metrics dict.

    ``decision_log``: an open text file; one JSON line per agent decision.
    ``print_agents``: list of agents whose decisions are printed (demo).
    """
    check_horizon(horizon)
    route_file = Path(route_file)
    env = GalaaEnv(gui=gui)
    started = wallclock.time()
    with tempfile.TemporaryDirectory() as tmp:
        tripinfo = Path(tmp) / "tripinfo.xml"
        args = ["--route-files", str(route_file.resolve()),
                "--tripinfo-output", str(tripinfo),
                "--tripinfo-output.write-unfinished", "true"]
        args += measurement_args(Path(tmp))
        if network is not None:
            args += ["--net-file", str(Path(network).resolve())]
        try:
            obs = env.reset(seed=sumo_seed, sumo_args=args)
            total_reward, step, info = 0.0, 0, {"time": 0}
            terminated = truncated = False
            while not env.done and env.time < horizon:
                actions, masks = policy.act(obs)
                qvals = policy.q_values(obs) if decision_log is not None else None
                t_before = env.time
                next_obs, rewards, terminated, truncated, info = env.step(actions)
                truncated = truncated or (not terminated and env.time == horizon)
                step += 1
                total_reward += sum(rewards.values())
                if print_agents and t_before >= print_from:
                    parts = [f"{a}: q=({obs[a]['queue_0']},{obs[a]['queue_1']}) phase={obs[a]['phase']} "
                             f"green={obs[a]['green_seconds']}s -> request {actions[a]}"
                             f"{' (rejected)' if a in info['rejections'] else ''}"
                             for a in print_agents]
                    print(f"t={t_before:>5}s | " + " | ".join(parts))
                if decision_log is not None:
                    for a in AGENTS:
                        rec = {
                            "policy": policy.name,
                            "checkpoint": policy.checkpoint,
                            "run_id": run_id,
                            "split": split,
                            "scenario": scenario,
                            "route_file": route_file.resolve().relative_to(ROOT).as_posix()
                            if route_file.resolve().is_relative_to(ROOT) else str(route_file),
                            "sumo_seed": sumo_seed,
                            "step": step,
                            "time_s": t_before,
                            "agent": a,
                            "observation": _jsonable(obs[a]),
                            "legal_mask": [bool(x) for x in legal_mask(obs[a])],
                            "policy_mask": [bool(x) for x in masks[a]],
                            "q_values": None if qvals is None or qvals[a] is None
                            else [float(x) for x in qvals[a]],
                            "requested_action": int(actions[a]),
                            "executed_action": int(info["executed_actions"][a]),
                            "rejection": info["rejections"].get(a),
                            "reward": float(rewards[a]),
                            "next_observation": _jsonable(next_obs[a]),
                            "terminated": bool(terminated),
                            "truncated": bool(truncated),
                        }
                        if evaluation_id is not None:
                            rec["evaluation_id"] = evaluation_id
                        decision_log.write(json.dumps(rec) + "\n")
                obs = next_obs
        finally:
            env.close()
        metrics = trip_metrics(route_file, tripinfo, cutoff=float(info["time"]))
        metrics.update(measurements(Path(tmp), route_file, tripinfo, float(info["time"])))
    metrics.update({
        "episode_return": total_reward,
        "decisions": step,
        "end_time_s": info["time"],
        "terminated": bool(terminated),
        "truncated": bool(truncated),
        "wallclock_s": round(wallclock.time() - started, 1),
    })
    return metrics
