# Traffic policy evaluation and explanation

## Evaluation

[Per-run measurements](../task4/runs.csv) and the [summary](evaluation.csv) cover four controllers and six held-out routes. Each controller faced the same demand, SUMO seed and 3,600-second horizon. The runner verifies the route hash against the split manifest. Task 4's waiting metric includes insertion delays and waiting accumulated by unfinished vehicles. Completion divides arrivals by scheduled vehicles. Each demand level has only two test files.

![Wait and completion by demand](evaluation.png)

Longest queue had the lowest mean wait on light and medium demand. All four controllers completed those routes. Under heavy demand DQN recorded 852 arrivals out of 1,332, compared with SARSA's 777. Each learned controller left one run unfinished. Mean waiting across the two heavy runs was 1,197 seconds for DQN and 1,432 for SARSA. Counting only arrivals would omit substantial waiting. The results describe these specific routes.

[Approach-level queue measurements](approaches.csv) average halted vehicles over matched timestamps up to the earliest end of each route across controllers. At Tahrir, phase 0 covers the two tahrir_in_near lanes and phase 1 covers the two ring_175 lanes. Giving each heavy route equal weight, DQN had 6.66 halted vehicles on the incoming approach versus 6.75 for SARSA. The ring approach averaged 1.12 versus 0.92. The approaches moved in opposite directions despite DQN's higher network completion.

## Conditional permutation importance

[Rankings, eligible counts and repeat variation](importance.csv) use five permutations with seeds 51 through 55. Each compares the original choice with the frozen controller's choice after a permutation. Donors share the route, agent, all complementary inputs and a two-action mask. The two queues move jointly, preserving observed combinations. The controller recalculates queue difference or SARSA bins on each query. Elapsed time and switch permission move together. Switch permission is constant on the two-choice subset. Strata with no variation are excluded. Eligible counts differ between groups. The standard deviation measures permutation variability across repeats.

![Frozen policy choice sensitivity](importance.png)

Each bar is the average fraction of choices changed among the decisions eligible for that input group. For Tahrir DQN, permuting the current phase changed 32.6% of 551 eligible decisions on average, and jointly permuting the queues changed 15.2% of 1,687. The groups can cover different sets of traffic states, so the bars describe sensitivity on each group's eligible set. At Tahrir, phase permutation changed 48.3% of 2,111 eligible SARSA decisions. At Mesaha only 53 DQN decisions supported phase permutation. Travel-time impacts require simulation.

## Quality and validation

[Decision checks](decision_checks.csv) cover 30,908 learned-policy records. For each agent and route, the analysis requires a complete, unique step sequence, expected checkpoint and route, correct timestamp, valid phase, nonnegative queues and green age, matching timing permissions and action masks, and exact reproduction of the logged requested phase. A missing required field or failed check stops analysis. The checked table contains passed and failed record counts by route. Evaluation verifies the complete four-by-six comparison, route hashes, seeds, horizon, completion accounting and both published DQN totals.

## Reproduce from the project root

Use Python with the project requirements. For simulation, set SUMO_HOME to a SUMO 1.28.0 installation containing bin/sumo.exe on Windows, or expose the binary on PATH. The simulator runs headless. Commands below can also be run separately.

On Windows with Anaconda, if the importance command exits with OpenMP error #15, set `$env:MKL_THREADING_LAYER = 'SEQUENTIAL'` in the same PowerShell session and rerun the command.

```sh
python -m pip install -r requirements.txt
python -m src.evaluate
python -m src.xai.importance
python -m src.rl.replay_decision --record reports/task4/xai_example.json
python -m src.xai.data
python -m src.xai.fit
python -m src.xai.explain
python -m src.xai.validate
python -m unittest discover -s tests
```

## Decision trees: the official version

Explanations in the dashboard, in `python -m src.xai.explain` and in the discussion notebook use the revised trees in [reports/review/xai](../review/xai/). On two-choice test decisions they match DQN on 90.95% and find 901 of 909 phase changes. For SARSA they match 99.51% and find 733 of 779. [Scores for both versions](../review/xai/original_switch.csv).

The section below describes the first version. It is kept because the final report compares the two: the first version looked accurate yet missed phase changes, which is why the trees were revised. The revision was designed after seeing those test errors, so the [three extra stress schedules](../review/xai/fresh_switch.csv) are the independent check.

## First version of the trees

Each of four agents has a separate [saved tree](../../models/xai/) for each frozen policy. The 24 training episodes contain 58,532 decisions. Six validation episodes contain 12,384 decisions. Validation accuracy selected the depth from 2 through 5, with the shallower tree winning ties. The final test covers 12 held-out episodes and 30,908 decisions. [Split files, route hashes, seeds and counts](split_counts.csv).

| Policy | Both phases available | Timing guard, before mask | Timing guard, after mask | All decisions after mask |
| --- | ---: | ---: | ---: | ---: |
| DQN | 10,347/12,081 (85.65%) | 3,349/3,355 (99.82%) | 3,355/3,355 (100%) | 13,702/15,436 (88.77%) |
| SARSA | 12,263/12,597 (97.35%) | 2,853/2,875 (99.23%) | 2,875/2,875 (100%) | 15,138/15,472 (97.84%) |

![Two-choice fidelity by agent and policy](fidelity.png)

The Bridge DQN tree matched 70.6% of two-choice decisions, compared with 99.7% at Mesaha. A timing guard allows only one phase, which guarantees agreement after applying the mask. The two-choice column measures how well the trees imitate an actual choice. Counts are pooled across agents. [Per-agent counts and scores](fidelity.csv).

## Demo

[Dashboard examples](gui_example.json) and the [demo transcript](demo_output.txt) show Bridge and Tahrir at 150 seconds for both policies. At Tahrir the DQN started in phase 0 with queues of 0 and 1 vehicles. Both phases were available. The tree predicted phase 1 and the controller requested and executed phase 1. At Bridge the minimum-green constraint allowed only one phase. Each JSON record includes its run, agent, time, masks, traversed rule, raw and masked predictions and aggregate importance ranking.

The [rule examples](rules.json) come from the first version and include disagreements. At Bridge on step 504 of the first light DQN test run the tree predicted phase 0 and DQN requested phase 1. A displayed rule describes the surrogate's prediction and fidelity quantifies how closely it tracks the controller.

## Verification

[Per-check counts](quality_checks.csv) cover all three splits. [Missing fields](quality_missing_fields.csv) and [failure details](quality_failures.csv) identify each affected log, line and reason. The validator checks policy eligibility and SUMO execution separately, continues after a malformed record and returns a failure after writing the reports.
