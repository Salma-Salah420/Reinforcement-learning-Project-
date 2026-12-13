# Final experiments and evidence

Open the offline decision replay in `reports/submission` or run `python -m src.verify_results`. The executed [notebook](../../Results.ipynb) reconstructs summary tables from saved run records. The training, simulation and XAI pipelines are Python modules. A notebook was added for inspection at the final review.

## What is comparable?

| Evidence in this directory | Records | Comparison |
|---|---:|---|
| [Replay](replay/runs.csv) | 24 | Four original controllers × six schedules. Compare each key with [Task 4](../task4/runs.csv). |
| [DQN with relief](relief/runs.csv) | 2 | Two original Heavy files. Count changed agent requests in overrides_*.json. |
| [Stress](stress/runs.csv) | 15 | Five controllers × three additional synthetic Heavy files. |
| [SARSA with relief](sarsa_relief/runs.csv) | 5 | Both original Heavy files plus the three stress files. Filter the cohort before averaging. |
| [Paired training](paired/runs.csv) | 12 | Two algorithms × two new training seeds × three stress schedules. Use the short checkpoints only here. |
| [Junction](junction/runs.csv) | 12 | Original and reduced-speed variants of the native fixed plan. Includes repeated controls. |

70 records cover several questions. They are dependent observations. Do not pool them to rank controllers. The 444-trip reference in scenarios/galaa, warm-up display and additional [historical hybrid runs](../submission/heavy_pairs.csv) are separate experiments. The earlier comparison in reports/task4 covers the four signal controllers alone.

## Control and metrics

The web viewer starts with Medium and a 150 s warm-up. The live experiment selector uses offset 900 for Experiment 1 and offset 910 for Experiment 2. Choose either under the map to restart SUMO on that schedule. Test offsets 900 and 910 have 266, 444 or 666 scheduled trips each. SUMO seed 13 controls simulator randomness. The demand seed controls the route generator. Network flows are synthetic. The historical run ID in a reproduction reflects the working tree at execution, not a published revision of this package.

* One SUMO TLS identifier Galaa has 13 controlled links grouped into seven signal groups. Four policies act on disjoint sets. They share traffic dynamics. Each receives local queues, phase, time green and permission to switch. Independent policies do not message each other. The hybrid rule has access to multiple queues.
* Every 3 s each agent requests phase 0 or 1. The environment blocks a change before 9 s green. Learned policies also prohibit holding at 120 s with opposing demand. During a change the affected links use SUMO state u (red plus yellow, stop). A 0.1 s simulation step differs from a control interval. The local reward after the interval equals minus the sum of both local queue counters. Its cumulative value is distinct from vehicle waiting time.
* Mean wait divides total halted time plus insertion delay by scheduled trips. Never-inserted trips contribute the time from requested departure to the cutoff. Inserted but unfinished trips contribute their recorded wait through 3,600 s. Last arrival is left blank when incomplete. Compare policy completion alongside mean wait and incidents.
* The direct partition includes routes using at least one Galaa-controlled connection in the signal network. Remaining routes bypass these connections but still share road space. See [diagnostics](../../src/rl/diagnostics.py). SUMO collisions, emergency braking, emergency stops and teleports are separate fields. Recorded arrival can follow a teleport.
* DQN led the four signal controllers at 852 trips and 1,197.44 s. DQN with relief cleared all trips at 95.05 s. The optional intervention has access to additional queues.
* [RingRelief](../../src/rl/relief.py) enters at a ring queue sum of 7 and exits at 2 or fewer. Target phases for Bridge, Tahrir, Mesaha and De Gaulle are 1, 1, 1 and 0. Disallowed phases remain masked. Mesaha holds entry while its ring segment has priority. Counts are changes per agent, even if several occur at one instant. Activation does not guarantee an override.

[Queue reconstruction](queues.csv) sums the four post-step local queue readings at each 3 s boundary. The audit checks every local reward and total episode return using all 24 original decision logs. The sum excludes traffic outside the detectors. A short completed run and a truncated run cover different numbers of observations.

## Reliability and failure cases

The baseline is sensitive to schedules. DQN arrived with 186 then 666 trips on the original Heavy pair. Mean DQN waiting times were 2,237.74 and 157.14 seconds. The schedules preserve the number of trips per route while assigning new departure times. The paired short study fixes order seed 203 and exposes each algorithm once to each of 12 training files per seed. Both use the same three validation files at episode 12. The budget is much shorter than the original 70 and 100 episodes. These results describe short-run sensitivity. They cannot separate training duration from every other difference or establish population-level superiority.

[Stress manifest](stress/manifest.json) records route hashes, demand seeds and simulator seeds. Random uses the original generator. Pulse compresses each 90 s departure window into its first 45 s. Tahrir attempts to reassign every fourth vehicle to a valid route from Tahrir serving its original exit (104 routes changed). Each file has 666 vehicles. Seeds vary between cases, so differences between cases cannot be attributed solely to traffic shape. Methods are matched within a case.

In the original replay, fixed timing recorded a collision and a teleport at demand 24335. See [two vehicles around 198.5 seconds](junction/trace.csv). Capping ring_bridge_pocket and internal j351 lanes at 4.5 m/s removed the collision in these six trials but Heavy arrivals fell from 332 to 326 and mean wait rose over the full set. The modified network stays in the experiment folder. On stress data SARSA logged three collisions on Tahrir-biased traffic. SARSA with relief logged one collision at 574.3 s in Pulse despite full completion. Read collision_events in the corresponding CSV for lane and vehicle IDs, including the paired checkpoints. No policy is certified for deployment.

## Explanations

Eight revised trees in [xai](xai/) are the official explanations. The first version and its metrics stay under models/xai and reports/task5 for comparison. Each predicts the policy proposal only for free decisions. Training uses train decisions. Selection uses validation macro F1 across hold and switch, followed by fidelity and simpler trees. Original test weaknesses motivated the revision. Their revised scores are retrospective. The three extra stress files provide an additional check. The trees do not control SUMO.

Compare [original schedules](xai/original_switch.csv) with [stress schedules](xai/fresh_switch.csv). Filter agent, scenario and seed to all for the aggregate. Each file also includes subtotals. Switch means requesting a different phase from the current one. A permanent hold classifier scores 92.48% on original DQN free choices and catches zero switches. Revised DQN catches 901/909 with 1,085 false positives. SARSA Mesaha originally caught zero of 29 switches and now catches 18 with two false positives.

[Coverage](xai/original_coverage.csv) counts repeated visits per agent and discrete state. A zero count for both actions flags an unseen training bin. Conditional permutation importance in reports/task5 measures a policy change rate, not a causal effect. For DQN Bridge phase, 869 of 2,878 free observations had eligible donors. The 35.44% change rate is relative to those eligible observations. Five repeats use seed 51. The demo also perturbs one queue by one while preserving the mask.

Historical decision records were checked against the frozen policy before attaching identity files during review. Those sidecars are retrospective integrity checks. They bind saved bytes, policy weights, routes, network, controller and feature sources. SHA-256 uses normalized line endings for selected source files and exact bytes for routes and logs.

## Reproduction from the extracted source

Use a configured shell with SUMO 1.28.0 and the dependencies in requirements.txt. Run the following in the source root. Each new study requires a new destination. Run stress before the other studies that read its manifest.

```sh
python -m unittest discover -s tests
python -m src.verify_results
python -m src.evaluate_rl --output-dir logs/replay-check --workers 2
python -m src.review_trials stress
python -m src.review_trials relief
python -m src.review_trials sarsa_relief
python -m src.review_trials paired
python -m src.junction_trial
python -m src.submission_demo
```

New trial tables go under logs/review. The paired command uses the four included checkpoints. To retrain in a separate working copy with unused run names, use this pattern for dqn and sarsa with seeds 17 and 41, pairing the suffix and seed. The supplied paired evaluator reads paired_17 and paired_41. For a complete re-fit use a disposable source copy with those four output directories moved aside first.

```sh
python -m src.train --algo dqn --episodes 12 --val-every 12 --schedule-seed 203 --seed 17 --run-name paired_17
python -m src.xai.review
python -m src.xai.review --fresh
```

The XAI commands regenerate review trees and scores in reports/review/xai from the packaged logs. The second command scores the frozen trees on the packaged stress logs. The original policy checkpoints and test table remain separate.
