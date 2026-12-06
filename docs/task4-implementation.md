# Task 4 | DQN and tabular SARSA traffic-signal policies

**Owner:** Amira (@amiraazzam25) · branch `amiraazzam25` · brief: [task4-rl-training.md](task4-rl-training.md)

This document explains what was implemented, how to reproduce it from a fresh checkout and what the held-out comparison shows. Results are in [reports/task4](../reports/task4/).

## 1. The decision problem (Salma's `GalaaEnv`)

| Element | Definition used by every controller |
| --- | --- |
| Agents | Four independent junction controllers: `bridge`, `tahrir`, `mesaha`, `degaulle`. Each acts only on its own local observation. |
| State | `queue_0`, `queue_1` (halting vehicles on the approaches served by phase 0 and phase 1), `phase` (0/1), `green_seconds` (time since the last accepted switch), `can_switch` (green ≥ 9 s). |
| Actions | Every 3 s each agent requests phase 0 or phase 1. Requesting the current phase holds it. Action *k* = request phase *k*; phase *k* gives green to the lanes counted in `queue_k`. |
| Legal actions (environment mask) | Holding is always legal. Switching is legal only after 9 s of green; the environment rejects early switches and records `minimum_green_not_met`. Accepted switches get a 3 s transition inside the step. |
| Reward | Local: `-(queue_0 + queue_1)` at the end of each 3 s step. Learning uses reward / 10. |
| Episode end | *Terminated* when every scheduled vehicle has arrived; *truncated* at the 3,600 s cutoff. |

**Max-green rule for the learned agents.** In the first training run (γ = 0.95, no max green) greedy frozen policies learned to hold one phase indefinitely in some states (for example `bridge` held phase 0 for the whole hour with `queue_1 = 6`), and the network gridlocked on light and medium validation demand while exploration had hidden the problem during training. The learned controllers therefore use a *policy mask*: after 120 s of green, holding is removed while vehicles wait on the other phase (`src/agents/features.py: policy_mask`). The rule is recorded in every checkpoint (`max_green_s`), is applied identically during training, validation, testing and replay, and is logged separately (`legal_mask` = environment legality, `policy_mask` = what the agent could choose). The two baselines use the environment mask only. Set `--max-green 0` to train without it.

## 2. Controllers (`src/agents/controllers.py`)

All four expose `act(observation, mask) -> phase`; `MultiAgentPolicy` holds one controller per junction. Learned agents have **separate parameters per junction** (no sharing): the junctions have different geometry and demand.

* **Fixed-time 60/3** (baseline): switch once green reaches 60 s; the environment inserts the 3 s transition. Equivalent to `scenarios/galaa/03-Multi-Agent-RL/demo.py`.
* **Longest queue** (baseline): choose the legal phase with the larger queue; ties keep the current phase.
* **DQN** (learned): MLP 6-64-64-2 per agent. Features in order `queue_0/20, queue_1/20, (queue_1-queue_0)/20, phase, min(green_seconds/60, 2), can_switch`.
* **Tabular SARSA** (learned): one Q-table per agent over `(queue_0 bin, queue_1 bin, phase, green bin, action)`.

## 3. Learning rules (`src/train.py`)

Both algorithms use masked ε-greedy exploration: a random *legal* action with probability ε, otherwise the legal action with the highest Q (ties keep the current phase). ε decays linearly from 1.0 to 0.05 over the first 60 % of episodes. γ = 0.99 (a 3 s step, so about 100 steps or 5 minutes of look-ahead).

**DQN** (off-policy). For each agent: replay buffer of 50,000 transitions, batch 64, Adam (lr 1e-3), Huber loss, gradient clipping 10, one gradient step per agent every 2 environment steps after 1,000 warm-up transitions, target network copied every 250 gradient steps.

    y = r                                              if the episode terminated naturally
    y = r + γ · max_{a' legal in s'} Q_target(s', a')   otherwise (including the 3,600 s cutoff)

The maximum is taken only over actions allowed by the *next-state* mask (illegal actions are filled with −1e9 before the max).

**SARSA** (on-policy). For each agent, with α = 0.1:

    Q(s, a) ← Q(s, a) + α [ r + γ · Q(s', a') − Q(s, a) ]

where `a'` is the action the ε-greedy behaviour policy actually selects in `s'` (and is then executed). On natural termination the target is `r`.

**Bins.** Queue edges `1, 3, 6, 10, 16, 25` → 7 bins (0 | 1–2 | 3–5 | 6–9 | 10–15 | 16–24 | 25+). Green edges `9, 21, 41, 61` → 5 bins (<9 s, cannot switch | 9–20 | 21–40 | 41–60 | >60). Bin index = `numpy.digitize(value, edges)`. Table shape 7 × 7 × 2 × 5 × 2 per agent.

**3,600 s cutoff.** The time limit is not part of the observation, so a truncated step is not treated as terminal: both algorithms still bootstrap from the next state. Only natural termination uses `y = r`.

**Why these updates reduce queues.** The reward is the negative number of halting vehicles, so maximizing discounted return means keeping both approaches short over the next few minutes. DQN learns that value with a function approximator from replayed experience; SARSA learns the value of the exploring policy it actually follows, which makes it more conservative near costly states.

## 4. Data splits and fair comparison (`src/rl/splits.py`)

The published `light/medium/heavy` files are never used for training or selection. New demand is generated with Salma's generator by changing the **demand seed** (seed offset), because changing only the SUMO seed leaves the scheduled trips identical:

| Split | Seed offsets | SUMO seed | Use |
| --- | --- | ---: | --- |
| train | 100, 110, 120, 130 (× light/medium/heavy) | 7 | episodes sampled uniformly |
| val | 500 | 11 | checkpoint selection every 10 episodes |
| test | 900, 910 | 13 | held-out comparison only |

Route-file SHA-256 hashes, demand seeds and SUMO seeds are in `data/splits/manifest.json`, in each checkpoint's `meta.json` and in every row of `runs.csv`.

**Checkpoint selection.** A checkpoint is saved every 10 episodes and run greedily (ε = 0, no updates) on the three validation files. The checkpoint with the highest mean validation completion rate (ties: lower mean waiting time) is copied to `models/<algo>/main/best`. During testing the policies are frozen.

## 5. Metrics (`src/rl/episode.py`)

* **Completion rate** = arrived / scheduled at the common 3,600 s cutoff (or at natural termination).
* **Mean waiting time (s)** = for **all scheduled vehicles**: SUMO `waitingTime` (time halted, speed < 0.1 m/s) + insertion delay (`departDelay`), divided by the number of scheduled vehicles. Unfinished vehicles in the network count with the waiting they accumulated up to the cutoff (`--tripinfo-output.write-unfinished`), and vehicles never inserted count `cutoff − scheduled depart`. The arrived-only mean is reported separately.
* **Last arrival** when every trip finished; otherwise the run is marked truncated and `remaining` gives the unfinished count.

## 6. Results on held-out test demand

Two unseen route files per level (demand seeds 24323–24325 and 24333–24335), SUMO seed 13, the same files for every controller. Checkpoints: DQN episode 70 of 70, SARSA episode 70 of 100 (both reached 100 % validation completion). Per-run rows: [runs.csv](../reports/task4/runs.csv). Table: [comparison.md](../reports/task4/comparison.md).

| Demand | Controller | Runs | Mean waiting time (s) | Completion rate | Arrived / scheduled | Unfinished | Truncated runs | Mean wait, arrived only (s) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| light | Fixed-time 60/3 | 2 | 30.1 | 1.000 | 532 / 532 | 0 | 0 | 30.1 |
| light | Longest queue | 2 | 3.7 | 1.000 | 532 / 532 | 0 | 0 | 3.7 |
| light | DQN | 2 | 6.6 | 1.000 | 532 / 532 | 0 | 0 | 6.6 |
| light | SARSA | 2 | 6.6 | 1.000 | 532 / 532 | 0 | 0 | 6.6 |
| medium | Fixed-time 60/3 | 2 | 47.3 | 1.000 | 888 / 888 | 0 | 0 | 47.3 |
| medium | Longest queue | 2 | 6.0 | 1.000 | 888 / 888 | 0 | 0 | 6.0 |
| medium | DQN | 2 | 6.7 | 1.000 | 888 / 888 | 0 | 0 | 6.7 |
| medium | SARSA | 2 | 8.7 | 1.000 | 888 / 888 | 0 | 0 | 8.7 |
| heavy | Fixed-time 60/3 | 2 | 2343.7 | 0.249 | 332 / 1332 | 1000 | 2 | 17.8 |
| heavy | Longest queue | 2 | 1834.0 | 0.400 | 533 / 1332 | 799 | 2 | 24.0 |
| heavy | DQN | 2 | 1197.4 | 0.640 | 852 / 1332 | 480 | 1 | 82.0 |
| heavy | SARSA | 2 | 1432.2 | 0.583 | 777 / 1332 | 555 | 1 | 119.7 |

![Held-out performance](../reports/task4/heldout_performance.png)

![Training returns](../reports/task4/training_returns.png)

Validation curve used for checkpoint selection: [validation_curve.png](../reports/task4/validation_curve.png).

### What the metrics show

* **Mean waiting time** (per scheduled vehicle, unfinished included) measures how long vehicles are held; it is the quantity the queue reward approximates. **Completion rate** shows whether the network keeps draining or gridlocks. In heavy runs, the arrived-only waiting time is misleading (the vehicles that arrive are the lucky early ones), so the all-vehicle mean is the primary number.
* **Light and medium.** All four controllers finish every trip. Both learned policies cut mean waiting from 30–47 s (fixed time) to 7–9 s, but the longest-queue rule is still slightly better (3.7 s and 6.0 s). With low demand the greedy rule is close to optimal and the learned agents switch a little more conservatively.
* **Heavy.** Without teleporting (`time-to-teleport = -1`) the ring gridlocks under both baselines in both files (25 % and 40 % completion). On demand seed 24335 both learned policies clear all 666 vehicles (last arrival 1,450 s for DQN, 1,455 s for SARSA). On seed 24325 both still gridlock (DQN 28 %, SARSA 17 % completion), so the heavy-demand advantage is real but not robust: DQN 64 % vs SARSA 58 % mean completion, against 40 % for the best baseline.
* **DQN vs SARSA.** DQN is equal or better on every level (6.6 vs 6.6 s light, 6.7 vs 8.7 s medium, 1,197 vs 1,432 s heavy). DQN generalizes across queue values; SARSA's 7 queue bins merge states that need different actions (for example 10 vs 15 waiting vehicles) and its validation score oscillated between checkpoints.
* **Is it the max-green rule or learning?** Ablation: the longest-queue rule with the same 120 s max-green mask gives practically the same results as plain longest queue (0.400 heavy completion, 1,834 s mean waiting), so the heavy-demand gains come from the learned switching behaviour, not from the rule. Without the rule, the first training run gridlocked on light and medium validation demand.

### Where the policies perform poorly

* Heavy demand seed 24325: both learned policies gridlock, like the baselines.
* Light demand: about 3 s more waiting per vehicle than longest queue.
* Training-return curves are noisy for heavy episodes because ε-greedy exploration itself causes gridlocks; selection therefore relies on greedy validation runs, not on training return.

## 7. Demo and XAI handoff

* `python -m src.demo_policies` prints, for each 3 s decision between t = 150 s and 207 s on held-out medium demand, what `tahrir` and `mesaha` observed and requested, for DQN and then SARSA ([saved output](../reports/task4/demo_output.txt)). At t = 150 s `tahrir` switches to phase 1 (`queue_1 = 1`, 9 s green) while `mesaha` holds phase 0 after 150 s: independent decisions from local observations. Add `--gui` to watch it in sumo-gui.
* **Example for Zeinab:** [xai_example.json](../reports/task4/xai_example.json), keyed by checkpoint `models/dqn/main/best`, scenario `medium`, route file `data/splits/test/offset_900/medium.rou.xml`, SUMO seed 13, step 51 (t = 150 s), agent `tahrir`. Reproduce it with:

      python -m src.rl.replay_decision --record reports/task4/xai_example.json

  The script checks the replay time, both observations, masks, actions, rejection, reward, and episode-end flags. Action values must match within a relative tolerance of 1e-5 or an absolute tolerance of 1e-6. A mismatch names the differing fields and exits with status 1.
* **All decision records** of the held-out runs: `reports/task4/decisions/<policy>_test_<scenario>_d<demand seed>.jsonl.gz` (one JSON line per agent per 3 s step: policy, checkpoint, run id, split, scenario, route file, SUMO seed, step, time, agent, observation, `legal_mask`, `policy_mask`, Q-values, requested and executed action, rejection, reward, next observation, terminated, truncated). Read with `pandas.read_json(path, lines=True)`.

## 8. Reproduce from a fresh checkout

The published `main/best` checkpoints identify the policies used in the comparison and decision logs. Choose a new run name for each training attempt. The trainer reserves the directory before writing; a repeated name exits without changing prior artifacts.

```sh
pip install -r requirements.txt            # eclipse-sumo 1.28.0, numpy, pandas, matplotlib, torch
# set SUMO_HOME to the SUMO installation (pip: python -c "import sumo, os; print(os.path.dirname(sumo.__file__))")

python -m src.rl.splits                     # optional: regenerates data/splits (same hashes as manifest.json)

# short run (about 1 minute each): train, reload in a new process, evaluate
python -m src.train --algo dqn   --episodes 2 --val-every 1 --levels light --run-name smoke --warmup 200
python -m src.train --algo sarsa --episodes 2 --val-every 1 --levels light --run-name smoke
python -m src.evaluate_rl --policies fixed_time longest_queue models/dqn/smoke/best models/sarsa/smoke/best --levels light --out-name _smoke

# full runs used for the results above (about 35 and 50 minutes on 4 CPU cores)
python -m src.train --algo dqn   --episodes 70  --val-every 10 --run-name reproduction
python -m src.train --algo sarsa --episodes 100 --val-every 10 --run-name reproduction
python -m src.evaluate_rl --policies models/dqn/reproduction/best models/sarsa/reproduction/best --out-name _reproduction

# held-out comparison, decision logs, plots, ablation, demo, XAI replay
python -m src.evaluate_rl --log-decisions
python -m src.evaluate_rl --policies longest_queue_max120 --out-name _ablation
python -m src.rl.plots
python -m src.demo_policies
python -m src.rl.replay_decision --record reports/task4/xai_example.json

# checks
python tests/test_task4.py
python tests/task3_acceptance.py
python tests/verify_galaa.py
```

Training uses `--seed 0` by default; SUMO itself is deterministic for a fixed route file and seed, so the evaluation of a saved checkpoint is exactly reproducible (the replay check depends on this). Retraining reproduces the procedure, but PyTorch results can differ slightly across platforms.

**Model artifacts:** `models/dqn/main/best/` (`<agent>.pt` weights + `meta.json` with feature order, normalization, phase mapping, hyperparameters, seeds, file hashes and selected episode) and `models/sarsa/main/best/` (`q_tables.npz`, `visit_counts.npz`, `meta.json` with bin edges and settings). All checkpoints, `training_log.csv`, `validation.csv` and `config.json` are kept under `models/<algo>/main/`.

**Tested on:** SUMO 1.28.0 (pip `eclipse-sumo`), Python 3.13, PyTorch 2.x CPU, Linux; base commit `f466a8c` plus this working tree. All three check suites pass. Record the final commit SHA in the PR after committing.

## 9. Remaining work

* Heavy demand is not solved robustly (one of two held-out files still gridlocks). Next steps: more training episodes on heavy demand, a wider observation (downstream ring occupancy), or Double DQN.
* Only two held-out route files per level; more seeds would give confidence intervals.
* Agree the metric definitions above with Zeinab before her final evaluation; her `src/evaluate.py` can read `reports/task4/runs.csv` and the decision logs directly.
* Run the full commands on a Windows machine once (CI runs the SUMO checks on Windows).
