# Task 3 acceptance

Salma's SUMO traffic environment was accepted in [PR #2](https://github.com/Salma-Salah420/Reinforcement-learning-Project-/pull/2), following [Add updated traffic simulation project #1](https://github.com/Salma-Salah420/Reinforcement-learning-Project-/pull/1).

Run both commands from the repository root with Python 3.9+ and Eclipse SUMO 1.28.0. Set `SUMO_HOME` to the installation directory or put the executable on `PATH`.

| Command | What it verifies |
| --- | --- |
| `python tests/task3_acceptance.py` | Seeded decisions, minimum green, route counts and checksums, departures against TripInfo, per-agent actions and rewards, replay policy, and vehicle positions at a requested time. It also checks readers of older logs. |
| `python tests/verify_galaa.py` | Four independently controlled signal groups, the two measured baselines, zero recorded collisions in those runs, and all 444 per-vehicle arrival times under the matching fixed timetable. |

The [environment handoff](../data/final/HANDOFF.md) gives Amira a reset/step example and Zeinab a decision to look up in the replay. The [scenario table](../data/final/scenario_table.csv) identifies the demand used in each run.
