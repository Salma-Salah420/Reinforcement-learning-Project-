"""Reference policy for checking the environment before training."""
import argparse
from galaa_env import GalaaEnv, INTERVAL


def policy(observations, time):
    # Reproduce the fixed signal timetable:
    # 60 seconds green + 3 seconds transition per phase.
    phase = ((time + INTERVAL) // 63) % 2
    return {agent: phase for agent in observations}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--gui", action="store_true")
    args = ap.parse_args()

    # Use 60 seconds green for the fixed-signal reference test.
    env = GalaaEnv(gui=args.gui)

    try:
        obs = env.reset()

        while not env.done:
            obs, rewards, ended, truncated, info = env.step(
                policy(obs, env.time)
            )

        print(
            "Finished decision interval at",
            info["time"],
            "s. Vehicles remaining:",
            info["remaining"]
        )
    finally:
        env.close()