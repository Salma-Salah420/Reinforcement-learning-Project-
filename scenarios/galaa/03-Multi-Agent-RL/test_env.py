
from galaa_env import GalaaEnv

env = GalaaEnv()

try:
    obs = env.reset(seed=23423)

    for i in range(12):
        actions = {
            agent: 1
            for agent in obs
        }

        obs, rewards, terminated, truncated, info = env.step(actions)

        print(
            f"Step {i+1}: "
            f"Time={info['time']}, "
            f"Phases={ {a: s['phase'] for a, s in obs.items()} }, "
            f"Green={ {a: s['green_seconds'] for a, s in obs.items()} }"
        )

        if terminated or truncated:
            break

finally:
    env.close()
