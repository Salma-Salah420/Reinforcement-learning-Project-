# Galaa Square | Working demonstration

## Run the system

On Windows, extract the full source archive into a writable folder and double-click **Start_Demo.cmd**. The launcher checks the required files, 64-bit Python 3.11 or newer, dependencies and Eclipse SUMO 1.28.0. First-time setup can install missing software and needs internet access. The two simulations run sequentially without a 3D renderer. Keep the console open until the replay opens in your browser.

On a configured machine, use the following commands from the project root with SUMO_HOME set to the SUMO installation.

```sh
python -m pip install -r requirements.txt
python -m src.submission_demo
```

Open **logs/Working-Demonstration.html** for the new runs. For an offline presentation, open **Working-Demonstration.html** beside this guide. It includes every recorded interval, needs no server and makes no network requests. Use Start_ez.cmd separately for the 3D viewer.

## Present the experiment

1. **Set up the comparison.** Both frozen policies use 444 vehicles on Medium offset 900, demand seed 24324 and SUMO seed 13. At the top of each panel, the totals describe the complete run. The slider changes only the selected decision.
2. **Show agent independence.** At 150 seconds, Tahrir requests phase 1 and Mesaha requests phase 0. Pick another agent to inspect local queues, current green duration, allowed choices, two action values and reward after the step. Different earlier choices explain why the panels can show different traffic states at the same time.
3. **Explain an actual decision.** Select Tahrir at 150 s. DQN gives phase 1 the higher Q-value. Its surrogate tree predicts the same phase. Click **Original tree mismatch** to reach Tahrir at 180 s, where the original tree predicts phase 1 but DQN requests and applies phase 0. The revised tree predicts phase 0 in this case. The simulator follows the controller. A timing guard can also restrict the action to one phase.
4. **Compare explanations.** The tree shows the path for one observation. The importance bars measure how often changing a group of inputs changes choices across eligible held-out observations. The two-choice agreement score excludes forced decisions.
5. **Compare outcomes.** In the saved replay DQN and SARSA both finish all 444 trips. Mean waits are 5.94 and 8.19 seconds. The lower table combines two schedules per demand level. Medium therefore covers 888 trips per controller and means of 6.72 and 8.66 seconds. Heavy covers 1,332 trips per controller. Use the Heavy tab to discuss the effect of unfinished trips.

## Additional Heavy trials

Run `python -m src.heavy_pairs` from the project root to write **logs/heavy_pairs.csv**. Compare it with the copy in reports/submission or Phase 3/Additional Results. This generates three additional demand files in temporary storage, checks for repeated hashes, then evaluates frozen DQN twice per schedule with the dashboard rule disabled and enabled. These runs are separate from the published evaluation. RingRelief reduced average waiting across the three schedules but delayed the last arrival on each one. The original evaluation remains unchanged.

## New audit

The live dashboard starts with DQN. Switch to SARSA or enable optional RingRelief on Heavy. The saved decision replay uses the unassisted controllers. Open Results.ipynb in the extracted source to recompute comparisons, including the two demand seeds and incident counts. See reports/review/README.md for the stress tests.

## Evidence

- The original chapters describe the methods, the 24 published runs and the extra six trials.
- `reports/task4/runs.csv` contains the per-run measurements. `reports/task5/` contains evaluation, fidelity and importance files.
- `python -m src.rl.replay_decision --record reports/task4/xai_example.json` verifies the saved Tahrir decision using SUMO.
- The optional licensed 3D assets are excluded from the source archive. They are unnecessary for the demonstration. The project README explains the built-in scene and asset credits.
