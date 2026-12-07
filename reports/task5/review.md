# Task 5 review and GUI handoff

**Assessment.** Zeinab's two XAI methods and the comparison of the four traffic controllers are ready for GUI integration. The review found two weaknesses in the audit of decision logs. Both were reproduced by editing copies of the published Tahrir decision. All original records passed the corrected audit.

## Findings and fixes

| Finding | Why it matters | Change |
| --- | --- | --- |
| Swapping the executed phase on an accepted request passed validation. Removing the rejection field also passed. | The GUI could attribute a phase change to the controller that SUMO never executed, or fail when reading the missing field. | Require the rejection field. Check the requested phase against the frozen policy mask. Independently check what SUMO executed. Accepted requests must match execution and carry a null rejection. A switch attempted too early must retain the current phase and carry the simulator's minimum-green reason and timing. |
| An invalid phase or a short action mask stopped the audit before it wrote the reports. | One damaged row could hide errors in every subsequent decision. | Validate the observation and both masks before indexing. Record the split, policy, file, line, check and reason. Continue to the end of the audit, write the reports, and return a failure if any check failed. Malformed JSON also has line-level coverage. |

The regression tests exercise the accepted switch, a false rejection, an authentic minimum-green rejection, incorrect rejection details, missing data, a malformed mask and a subsequent readable decision. The GitHub policy job now discovers both Task 4 and Task 5 tests.

## Verification

| Check | Observed result |
| --- | --- |
| `python -m unittest discover -s tests` | 15 tests passed on Windows. |
| `python -m src.xai.validate` | All 101,824 agent records across 42 episodes passed: 58,532 training, 12,384 validation and 30,908 test records. [Counts](quality_checks.csv) · [Failure details](quality_failures.csv) |
| `python -m src.rl.replay_decision --record reports/task4/xai_example.json` | SUMO 1.28.0 reproduced Tahrir's DQN decision at 150 seconds, including the masks, action values and resulting transition. |
| `python -m src.xai.importance` and `python -m src.xai.explain` | The importance CSV, four GUI examples and demo transcript matched the published files. The [reproduction instructions](README.md) include the Windows/Anaconda setting used for the importance run. |

## How to present the result

Use the logged requested and executed phases for the decision shown on screen. Display a timing guard whenever only one phase was available. When both phases were available, label the tree rule as an approximation and show agreement for the selected decision. At Bridge, the DQN tree agreed on 2,031 of 2,878 such held-out decisions (70.6%). The importance ranking summarizes many decisions for the selected policy and agent. These distinctions let the presenter explain both a successful prediction and a disagreement. [GUI examples](gui_example.json) · [Per-agent fidelity](fidelity.csv)
