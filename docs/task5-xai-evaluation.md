# Task 5 | Explain and evaluate the Galaa traffic agents

**Owner:** @0xZeinab · **Implementation branch:** `0xZeinab` · **Dependency:** [Amira's merged Task 4](https://github.com/Salma-Salah420/Reinforcement-learning-Project-/pull/3)

Zeinab, your handoff is a reproducible answer to two questions. How well do the controllers clear the same traffic demand? What explains a particular signal decision, and how reliably does that explanation describe the frozen controller?

## What the instructor added

| Course requirement (Phase 2 & 3 brief, pp. 2–4) | Your contribution to the team submission |
| --- | --- |
| Implement at least two XAI methods, integrate them and explain actual agent decisions. Demonstrate improved interpretability, transparency or trustworthiness. | Deliver rule-based explanations extracted from surrogate decision trees and feature importance measured on the original policies. Show a real decision, the rule, its agreement with the controller and the limits of the explanation. |
| Implement at least two appropriate evaluation methods, give quantitative results and explain their significance. Compare the two implemented RL techniques. | Reuse the existing waiting-time and completion-rate implementations. Rebuild the comparison of DQN, SARSA, fixed-time and longest-queue on matched demand. Explain what each metric reveals, including incomplete heavy runs. |
| Submit organized source with dependencies and run instructions, an implementation report, tables, graphs, explanation examples and a working demonstration. Show at least two agents and both RL techniques. | Provide runnable analysis and demo commands, saved outputs and report-ready findings. Demonstrate both XAI methods, both frozen policies and independent choices by at least two agents. Give Amr a machine-readable explanation for the GUI. |

Two XAI methods and two evaluation methods are **separate requirements**. The instructor allows a choice of techniques. The tree and permutation procedure below are the team's implementation choices. The [team plan](team-plan.pdf), especially pp. 8, 10–11, assigns final evaluation, validation and the explanation interface to Task 5.

## Starting inputs

- Load the published [DQN](../models/dqn/main/best/) and [SARSA](../models/sarsa/main/best/) policies with [the existing controller API](../src/agents/controllers.py). Keep these checkpoints and the evaluation split fixed.
- Use [per-run results](../reports/task4/runs.csv), [held-out decision logs](../reports/task4/decisions/) and [the split manifest](../data/splits/manifest.json). The logs already in this directory are **test** episodes. Generate training and validation decisions with the frozen policies on the corresponding non-test route files. Keep whole episodes and route files disjoint across splits.
- First reproduce [the example decision](../reports/task4/xai_example.json) from the repository root: `python -m src.rl.replay_decision --record reports/task4/xai_example.json`. At 150 s, step 51, Tahrir selected and executed phase 1. Both choices were available. [Task 4 setup, results and replay instructions](task4-implementation.md)

## Implementation and evidence

1. **Rule-based explanations using a surrogate decision tree.** Fit a small interpretable tree per agent and per learned controller to imitate the frozen policy's requested phase. Use only pre-decision information available to the controller. Select tree depth on validation episodes. Return the actual traversed conditions, predicted phase, frozen-policy phase and agreement. Show held-out agreement (fidelity) with decision counts per policy and agent, including a separate score for cases with two available choices. Explain single-choice cases using the applicable timing guard. Keep the logged requested phase, executed phase and any rejection distinguishable. Include a matching decision and a disagreement if observed.
2. **Permutation feature importance on DQN and SARSA.** Re-query each frozen policy after permuting an observed feature, or a documented group of dependent features. Measure the fraction of original choices that change. Preserve valid traffic observations, recompute derived inputs and masks, and compare choices with the same available actions. For example, shuffle queue lengths among compatible decisions for the same agent and recompute the queue difference. Give the seed, repeats, eligible counts, variation and units. Flag constants or groups that cannot be varied independently. Display the ranked features by agent and policy. State that this measures sensitivity of choices, not the effect of changing road traffic on travel time.
3. **Final evaluation.** Rebuild one row per controller and held-out run. Match route hash, demand seed, SUMO seed and horizon across controllers. Compare light, medium and heavy demand. Use [the implemented definitions](../src/rl/episode.py) for mean waiting per scheduled vehicle (including unfinished vehicles and insertion delay) and completion rate (arrived/scheduled). Record counts, truncated runs and last-arrival time for completed runs only. Include one entrance-level queue comparison to show whether improving one approach moved congestion elsewhere. Explain how the recorded queue observations map to each approach.
4. **Explain a real decision to the GUI and the reviewer.** Provide a callable in `src/xai/explain.py` and a small JSON example keyed by policy/checkpoint, run ID, step/time and agent. Include the observation, masks, requested/executed phases, timing constraint if applicable, tree rule, agreement and a reference to the matching policy/agent importance ranking. Describe the ranking as an aggregate across decisions. Use the existing Tahrir replay and show a second agent at the same timestamp. Amr owns the GUI screens. A command-line demo and the JSON handoff let him integrate this immediately.

## Files to deliver

| Deliverable | What the reviewer should find |
| --- | --- |
| `src/xai/`, `models/xai/` | Reproducible fitting, inference and permutation analysis, saved trees, feature order, split provenance and model references. |
| `src/evaluate.py`, `reports/runs.csv` | An evaluation entry point that reuses Task 4 logic and rebuilds the final table. Include controller, scenario, seeds, route hash, scheduled/arrived/unfinished, waiting, completion and truncation. |
| `reports/task5/` and figures | Evaluation summary, per-agent fidelity with denominators, permutation rankings, rule examples, one GUI JSON record, plots and demo output. Include a split/seed table and sample counts. |
| Quality, validation and figure notes | Cover missing fields, duplicates, invalid values, mismatched decision keys or masks, and per-check pass/fail counts. Add a short finding under each figure. Link these from the Task 5 report following the team plan. |
| `README.md`, dependency file and tests | Exact setup, reproduce and demo commands from the repo root, any added dependency versions, a focused test suite, limitations, progress and remaining work. Link the report and outputs. |

## Before marking this PR ready for review

- [ ] A teammate can reproduce the evaluation table and both XAI outputs from a clean checkout with the documented commands.
- [ ] A test checks episode separation, matches an explanation to its source record, and distinguishes a one-action timing guard from a learned choice.
- [ ] Fidelity and importance include their denominators. A repeated run with the documented seed reproduces the importance results within the stated numerical tolerance.
- [ ] Tables retain unfinished vehicles. Cross-check the medium DQN example of 888/888 arrivals over two test runs and the heavy DQN total of 852/1332 against the [published comparison](../reports/task4/comparison.md). Explain any discrepancy.
- [ ] The demo covers both policies and at least two agents. Show the explanation package Amr can consume and one limitation a presenter should mention.
- [ ] Post the tested commit, commands, test results and links to the report, figures and replay example in this PR. Request review when the implementation and evidence are present.
