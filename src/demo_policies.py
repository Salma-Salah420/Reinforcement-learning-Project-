"""Demonstrate the learned controllers making independent decisions.

    python -m src.demo_policies                         # DQN and SARSA, t = 150..207 s, console
    python -m src.demo_policies --policy models/dqn/main/best --gui --seconds 900

Each line shows, at the same simulated second, what two agents observed
(queue_0, queue_1, phase, green time) and which phase each requested. The
agents act only on their own local observation, so their choices differ.
"""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.agents.controllers import make_policy  # noqa: E402
from src.rl.episode import run_episode  # noqa: E402

DEFAULT_ROUTE = "data/splits/test/offset_900/medium.rou.xml"


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--policy", nargs="+", default=["models/dqn/main/best", "models/sarsa/main/best"])
    p.add_argument("--route-file", default=DEFAULT_ROUTE)
    p.add_argument("--sumo-seed", type=int, default=13)
    p.add_argument("--seconds", type=int, default=210, help="simulated seconds to run")
    p.add_argument("--show-from", type=int, default=150, help="first simulated second to print")
    p.add_argument("--agents", nargs="+", default=["tahrir", "mesaha"])
    p.add_argument("--gui", action="store_true", help="open sumo-gui")
    args = p.parse_args(argv)
    for spec in args.policy:
        policy = make_policy(spec)
        print(f"\n=== {policy.name.upper()} ({spec}) on {args.route_file}, SUMO seed {args.sumo_seed} ===")
        m = run_episode(policy, ROOT / args.route_file, args.sumo_seed, gui=args.gui,
                        horizon=args.seconds, print_agents=args.agents,
                        print_from=args.show_from)
        print(f"after {m['end_time_s']} s: arrived {m['arrived']}/{m['scheduled']}, "
              f"vehicles still expected {m['remaining']}")


if __name__ == "__main__":
    main()
