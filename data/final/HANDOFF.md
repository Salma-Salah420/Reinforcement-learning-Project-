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

## 3. End State at 3600 Seconds

| Scenario | Departed | Arrived | Active | Remaining Expected |
|---|---:|---:|---:|---:|
| Light | 252 | 56 | 196 | 210 |
| Medium | 323 | 80 | 243 | 364 |
| Heavy | 333 | 98 | 235 | 568 |

Remaining expected includes vehicles not yet departed and vehicles currently in the network. Active is the number currently inside the network.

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
- Actual delayed-entry vehicle cases have not yet been demonstrated.
- The current demo trace uses a fixed reference policy; it is not a trained RL agent.
- Chapter 1 methodology write-up and explanatory video remain separate deliverables.
- SUMO_HOME warning appears, but the tested simulations completed successfully.

