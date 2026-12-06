"""Reproduce one logged decision from a frozen checkpoint (for XAI / Zeinab).

A decision is keyed by (checkpoint, route file / scenario, SUMO seed, step, agent).
The script restarts SUMO, replays the frozen multi-agent policy from reset up to
that step (SUMO is deterministic for a fixed route file and seed), and prints
the agent's observation, legal mask, Q-values and chosen action. With
``--record`` it also checks the result against a JSONL decision record.

    python -m src.rl.replay_decision --checkpoint models/dqn/main/best \
        --route-file data/splits/test/offset_900/light.rou.xml --sumo-seed 13 \
        --step 120 --agent tahrir

    python -m src.rl.replay_decision --record reports/task4/xai_example.json
"""
import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from src.agents.controllers import make_policy  # noqa: E402
from src.agents.features import AGENTS, legal_mask  # noqa: E402
from src.env.traffic_env import GalaaEnv  # noqa: E402


def replay(checkpoint, route_file, sumo_seed, step, agent):
    policy = make_policy(checkpoint)
    env = GalaaEnv()
    try:
        obs = env.reset(seed=sumo_seed, sumo_args=["--route-files", str((ROOT / route_file).resolve())])
        for k in range(1, step + 1):
            actions, masks = policy.act(obs)
            if k == step:
                q = policy.controllers[agent].q_values(obs[agent])
                t_before = env.time
                next_obs, rewards, terminated, truncated, info = env.step(actions)
                return {
                    "checkpoint": checkpoint, "route_file": route_file, "sumo_seed": sumo_seed,
                    "step": step, "time_s": t_before, "agent": agent,
                    "observation": obs[agent], "legal_mask": [bool(x) for x in legal_mask(obs[agent])],
                    "policy_mask": [bool(x) for x in masks[agent]],
                    "q_values": None if q is None else [float(x) for x in q],
                    "requested_action": actions[agent],
                    "executed_action": info["executed_actions"][agent],
                    "rejection": info["rejections"].get(agent),
                    "reward": rewards[agent], "next_observation": next_obs[agent],
                    "terminated": terminated, "truncated": truncated,
                    "other_agents": {a: {"observation": obs[a], "requested_action": actions[a]}
                                     for a in AGENTS if a != agent},
                }
            obs, _, terminated, truncated, _ = env.step(actions)
            if terminated or truncated:
                raise ValueError(f"Episode ended at step {k}, before step {step}")
    finally:
        env.close()


def decision_mismatches(actual, expected):
    fields = ("time_s", "observation", "legal_mask", "policy_mask", "requested_action",
              "executed_action", "rejection", "reward", "next_observation", "terminated", "truncated")
    mismatches = [key for key in fields if key not in expected or actual[key] != expected[key]]
    values = actual["q_values"]
    logged = expected.get("q_values")
    if values is None:
        q_match = "q_values" in expected and logged is None
    else:
        q_match = (isinstance(logged, list) and len(logged) == len(values)
                   and all(type(y) in (int, float) and math.isfinite(y)
                           and math.isclose(x, y, rel_tol=1e-5, abs_tol=1e-6)
                           for x, y in zip(values, logged)))
    if not q_match:
        mismatches.append("q_values")
    return mismatches


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--record", help="JSON/JSONL decision record to reproduce and verify")
    p.add_argument("--checkpoint")
    p.add_argument("--route-file")
    p.add_argument("--sumo-seed", type=int)
    p.add_argument("--step", type=int)
    p.add_argument("--agent", choices=AGENTS)
    args = p.parse_args(argv)

    expected = None
    if args.record:
        text = Path(args.record).read_text(encoding="utf-8").strip()
        try:
            expected = json.loads(text)          # a single JSON object
        except json.JSONDecodeError:
            expected = json.loads(text.splitlines()[0])  # first line of a JSONL log
        args.checkpoint = expected["checkpoint"]
        args.route_file = expected["route_file"]
        args.sumo_seed = expected["sumo_seed"]
        args.step = expected["step"]
        args.agent = expected["agent"]
    result = replay(args.checkpoint, args.route_file, args.sumo_seed, args.step, args.agent)
    print(json.dumps(result, indent=2, default=lambda o: o.item() if hasattr(o, "item") else str(o)))
    if expected is not None:
        mismatches = decision_mismatches(result, expected)
        if mismatches:
            print("MISMATCH: " + ", ".join(mismatches), file=sys.stderr)
            sys.exit(1)
        print("MATCH: replayed decision equals the logged record", file=sys.stderr)


if __name__ == "__main__":
    main()
