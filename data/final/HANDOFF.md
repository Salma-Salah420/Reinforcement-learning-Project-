# Galaa Multi-Agent Traffic RL - Handoff

## 1. Environment
- Environment: GalaaEnv
- Agents: bridge, tahrir, mesaha, degaulle
- Decision interval: 3 seconds
- Minimum green: 9 seconds
- Simulation horizon: 3600 seconds
- Observation: queue_0, queue_1, phase, green_seconds, can_switch
- Reward: negative sum of queue_0 and queue_1

## 2. Scenario Summary

| Scenario | Seed | Total Vehicles | Cars | Buses | Trucks |
|---|---:|---:|---:|---:|---:|
| Light | 23423 | 266 | 233 | 18 | 15 |
| Medium | 23424 | 444 | 403 | 27 | 14 |
| Heavy | 23425 | 666 | 584 | 47 | 35 |

Demand unit: vehicles.
Time unit: seconds.

The canonical demand manifest is `data/final/scenarios/manifest.json`. The SHA-256 column in `data/final/scenario_table.csv` covers the checked-out LF route files.

## 3. End State at 3600 Seconds

| Scenario | Departed | Arrived | Active | Remaining Expected |
|---|---:|---:|---:|---:|
| Light | 252 | 56 | 196 | 210 |
| Medium | 323 | 80 | 243 | 364 |
| Heavy | 333 | 98 | 235 | 568 |

Remaining expected includes vehicles not yet departed and vehicles currently in the network. Active is the number currently inside the network.

The published light replay uses **`hold_phase_zero`**. All four agents request phase zero for the full hour. Under that policy, 56 of 266 scheduled vehicles arrived and 210 remained at the cutoff.

For the **`fixed_60_3`** comparison, run `python tests/verify_galaa.py`. This uses the original 444-trip demand and alternates 60 seconds of green with a 3-second transition. All 444 arrived; the last arrival was at 1,618.3 simulated seconds.

### Reproduce a decision

From the repository root, Amira can use the following public API. The light, medium and heavy scenario seeds are listed above.

```python
from src.env.traffic_env import GalaaEnv

env = GalaaEnv()
try:
    before = env.reset(scenario="light", seed=23423)
    actions = {agent: state["phase"] for agent, state in before.items()}
    after, rewards, terminated, truncated, info = env.step(actions)
finally:
    env.close()
```

For Zeinab and the GUI, `python -m src.env.snapshot --time-seconds 21` selects light replay step 7. The bridge agent observed 18 seconds of green before holding phase zero. The returned vehicle frame is at the end of the decision interval. It contains `light_0022`, whose TripInfo departure was 16.20 s with 0.03 s of delay.

## 4. Generated Deliverables
- data/final/demo_trace.jsonl
- data/final/scenarios/light.rou.xml
- data/final/scenarios/medium.rou.xml
- data/final/scenarios/heavy.rou.xml
- data/final/scenarios/manifest.json
- data/final/scenario_table.csv
- data/final/scenario_table.md
- data/final/scenario_end_state.json
- data/final/scenario_end_state.csv
- src/env/snapshot.py
- src/env/traffic_env.py
- config.yaml

## 5. Tests Completed
- Environment import and reset/step smoke tests: PASS
- Safety rejection for switching before minimum green: PASS
- Same seed and same actions reproducibility test: PASS
- Scenario files sorted by departure time: PASS
- Scenario demand files are distinct: PASS
- End-state collection at 3600 seconds for all scenarios: PASS

## 6. Known Limitations / Follow-up
- A changed-seed acceptance test using the demand generator should be run separately; distinct scenario files alone do not prove this test.
- The light replay includes delayed insertions. For example, `light_0191` was scheduled at 790.32 s and entered at 791.80 s, a delay of 1.48 s.
- Chapter 1 methodology write-up and explanatory video remain separate deliverables.
- SUMO_HOME warning appears, but the tested simulations completed successfully.

