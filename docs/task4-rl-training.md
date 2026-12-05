# Task 4 | Train and compare two traffic-signal policies

**Owner:** Amira (@amiraazzam25)

**Starting point:** the [accepted SUMO environment](../data/final/HANDOFF.md) on `main` at `442064c`. Push the implementation to `amiraazzam25` so this pull request tracks the handoff.

## What the course requires

The Phase 2 & 3 submission brief asks the **team** to demonstrate at least two intelligent agents, implement and explain at least two RL algorithms, compare their performance using at least two evaluation methods, and integrate at least two XAI methods that explain actual decisions (pp. 1–2). The implementation report, results, and working demonstration must show those components and identify remaining work (p. 3). The 50% Phase 2 milestone applies to the whole project.

Amira owns the two learned controllers and their reproducible comparison. DQN is the algorithm in the [team plan](team-plan.pdf), p. 7. **Tabular SARSA is the proposed second algorithm** because it gives the team an on-policy comparison with DQN and can work with binned local queues. The course allows other suitable RL algorithms. If the team selects another, record the choice and rationale here before running the comparison. Zeinab owns the two XAI methods and the final evaluation analysis; agree on metric definitions and the decision log with her.

## Build against Salma's environment

1. Use `GalaaEnv` from `src.env.traffic_env` for all four local agents: `bridge`, `tahrir`, `mesaha`, and `degaulle`. Each observes its two queues, current phase, green duration and switch eligibility. Every three seconds it requests phase 0 or 1. SUMO applies the minimum-green rule; the local reward is the negative sum of the two queues. Show a timestamp with at least two agents' observations and actions so a reviewer can trace their independent decisions.
2. **DQN:** implement masked epsilon-greedy training, experience replay and a target network. Apply the next-state mask when computing the bootstrap target. Save the weights, feature order, normalization and phase mapping required to reload the policy.
3. **SARSA:** document queue and time bins, state encoding and legal actions. Train using the next action actually selected by the behavior policy. Save the Q-table, bin boundaries and policy settings. For both algorithms, use the immediate reward as the final target on natural termination and document how the 3,600-second cutoff is handled.
4. Expose a common action interface, such as `act(observation, mask)`. Document whether agents have separate parameters or share them. Keep the **60 s green / 3 s transition** schedule and the team's **longest legal queue** controller as comparison baselines. The two learned entries in the results table are DQN and SARSA (or the documented replacement).

## Run a fair comparison

- Separate training, validation and held-out test demand. Select checkpoints on validation, then freeze both policies and disable exploration and updates during testing. Record the route file hash, demand seed, SUMO seed, training seed, horizon and checkpoint. Changing only the SUMO seed can leave the scheduled trips identical. Use separate generated route files for unseen demand and pair the same file and SUMO seed across all controllers.
- For light, medium and heavy traffic, report **mean vehicle waiting time** (seconds; state the denominator and treatment of unfinished trips) and **completion rate** (arrived / scheduled at the common cutoff). Record the last arrival time when all trips finish, or mark the run truncated and report how many remain. Compare each learned policy to the other and to the baselines on matching runs.
- Deliver a CSV with one row per run, a comparison table, training-return curves and a held-out performance plot. Explain what each metric tells us and where either policy performs poorly. Acceptance depends on reproducible measurements; report the observed outcome even if fixed signals finish sooner.

## Handoff for the report, demo and XAI

| Deliverable | How a teammate verifies it |
| --- | --- |
| Source, dependencies, configuration and commands | From a fresh checkout, follow the documented commands to train a short run, reload each saved policy in a new process and evaluate both on the same held-out demand. |
| DQN weights, SARSA table and training logs | Recover preprocessing, hyperparameters, checkpoint selection and seeds. Confirm each loaded controller chooses legal actions with exploration disabled. |
| Decision records for Zeinab | Include policy/checkpoint, run, scenario, seed, step/time and agent, pre-action observation, legal mask, requested and executed action, rejection reason if any, reward, next observation and termination flags. Give Zeinab one real decision she can reproduce from the frozen model. |
| Report and demo evidence | Explain each update rule and its role in reducing queues. Demonstrate both policies on SUMO and at least two agents, attach the comparison and a short progress/remaining-work note. Supply Zeinab with the example used in the demo. |

## Review checklist

- [ ] Both algorithms train on the accepted SUMO environment and reload successfully.
- [ ] The two baselines and both learned policies are evaluated on matched held-out runs.
- [ ] Results include both metrics, completion counts, curves and a quantitative interpretation.
- [ ] Zeinab can reproduce a logged action with the supplied checkpoint.
- [ ] Training/evaluation commands, artifacts, and the tested commit SHA are posted in the PR. Existing SUMO environment and 444-trip reference checks still pass.
