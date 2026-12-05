# Task 3 acceptance and DQN handoff

Follow-up to [Add updated traffic simulation project â€” #1](https://github.com/Salma-Salah420/Reinforcement-learning-Project-/pull/1). The original PR closed without merging. This handoff covers Salmaâ€™s SUMO environment. Amira starts DQN training from the accepted commit after the checks below pass. Zeinab consumes the decision trace for XAI.

## What Salma needs to deliver

| Area | Change to deliver | Evidence for acceptance |
| --- | --- | --- |
| Existing web and research tools | Make the SUMO settings coexist with the configuration used by the web build and research runner. One option is a separate SUMO config file. | Rebuild the web simulation and parse its inline scripts; run the existing research entry point from a clean checkout. Both commands exit successfully. |
| Departure accounting | Record each vehicleâ€™s actual insertion time and departure delay. Regenerate the published trace with the corrected code. | Compare the live events and saved events with SUMO TripInfo for the same IDs. At commit `5c80e47`, `light_0022` entered at 16.20 s with a 0.03 s delay. Both the live and published events reported 16.30 s and 0.13 s. |
| DQN and XAI transition | For each decision, record scenario, seed, step, time, per-agent observation before the decision, legal-action mask in phase order [0, 1], requested and executed actions, rejection reason where applicable, reward, resulting observation and episode-end flags. | Replay the recorded actions. Match the saved inputs to the pre-step state and the saved outputs to the post-step state. The test uses `obs_before`, `action_mask`, and `obs_after` alongside the existing fields. Use scenario, seed, step and agent to locate a decision. |
| GUI snapshot | Extend `load_snapshot` to retrieve the requested recorded time. Include active vehicle IDs, SUMO x/y in metres and SUMO heading in degrees. Keep existing callers working. | `load_snapshot(time_seconds=t)` returns a record with `time_seconds` and `vehicles` containing `id`, `x`, `y`, `angle`. Compare that recorded frame with TraCI at the same time. |
| Demand and policy labels | Generate the scenario table and canonical manifest from the route files actually shipped. Remove or update conflicting metadata. Preserve the file bytes used for SHA-256 across checkouts. Label the zero-phase replay and the alternating 60 s green / 3 s transition reference separately in the trace and report. | Check light/medium/heavy counts, seeds and hashes. Every published baseline step carries its actual `policy`: `hold_phase_zero` or `fixed_60_3`. Report the demand, policy, completed trips and remaining trips together. |
| Regression protection | Retain the four independent controllers, minimum-green rule, repeatability and original 444-trip timing reference. | Repeat a seeded run, reject an early switch, accept a legal independent switch and replay the reference. All 444 vehicle IDs and arrival times must match the fixed-signal TripInfo. |

## Run from the repository root

Use Python 3.9+ and Node.js 22+. Install Eclipse SUMO **1.28.0** and set `SUMO_HOME` to its installation directory, or put its executable on `PATH`. The repository includes the matching TraCI libraries. Run the research command in a clean checkout because it writes experiment outputs under `reports/runs/`.

```sh
python tests/task3_acceptance.py
python tests/verify_galaa.py
node tests/task3_web_smoke.cjs
node research/run.cjs
```

## Sign-off

- [ ] All four commands pass on the same candidate commit. Attach the check run or console results.
- [ ] Commit the corrected data, replay and handoff documentation alongside the code that produced them.
- [ ] Identify the canonical demand manifest and policy used for each reported result. Include one vehicle matched to TripInfo and one decision matched to its timestamped GUI snapshot.
- [ ] Give Amira the accepted commit SHA, environment import, reset/step example and scenario/seed list. Give Zeinab the matching replay and decision lookup example.
