<h1 align="center">
  <img src="docs/readme/logo.png" alt="حكاوي الميدان · Hekawy El Midan">
</h1>

<p align="center"><strong>Explainable multi-agent traffic signal control in Galaa Square, Dokki</strong></p>

<p align="center">
  <a href="#quick-start">Quick start</a> |
  <a href="#demo">Demo</a> |
  <a href="#how-it-works">Architecture</a> |
  <a href="#results">Results</a> |
  <a href="#team-and-development">Team</a> |
  <a href="#art-assets-and-credits">Credits</a>
</p>

<p align="center">
  <a href="#quick-start"><img src="https://img.shields.io/badge/SUMO-1.28.0-007D58?style=flat" alt="SUMO 1.28.0"></a>
  <a href="#how-it-works"><img src="https://img.shields.io/badge/agents-4-2D6B85?style=flat" alt="4 traffic signal agents"></a>
  <a href="#results"><img src="https://img.shields.io/badge/policies-DQN%20%2B%20SARSA-9A651A?style=flat" alt="DQN and SARSA policies"></a>
  <a href="https://github.com/Salma-Salah420/Reinforcement-learning-Project-/actions"><img src="https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?style=flat&amp;logo=githubactions&amp;logoColor=white" alt="GitHub Actions CI"></a>
</p>

<p align="center">
  <a href="requirements.txt"><img src="https://img.shields.io/badge/Python-3776AB?style=flat-square&amp;logo=python&amp;logoColor=white" alt="Python"></a>
  <a href="docs/task4-implementation.md"><img src="https://img.shields.io/badge/PyTorch-EE4C2C?style=flat-square&amp;logo=pytorch&amp;logoColor=white" alt="PyTorch"></a>
  <a href="reports/task5/README.md"><img src="https://img.shields.io/badge/scikit--learn-F7931E?style=flat-square&amp;logo=scikitlearn&amp;logoColor=white" alt="scikit-learn"></a>
  <a href="src/live/world/"><img src="https://img.shields.io/badge/Three.js-252B32?style=flat-square&amp;logo=threedotjs&amp;logoColor=white" alt="Three.js"></a>
  <a href="src/live/world/world.js"><img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&amp;logo=javascript&amp;logoColor=black" alt="JavaScript"></a>
</p>

**Can four traffic signals clear Galaa Square faster by responding to local queues?** In this SUMO study, longest queue gave the shortest waits in Light and Medium traffic. Under Heavy demand, DQN completed the most trips in total across the two test schedules, but not on each one: on the first schedule all four controllers gridlocked and longest queue finished ahead of DQN.

<p align="center">
  <a href="Discussion.ipynb"><strong>Discussion notebook</strong></a> ·
  <a href="reports/submission/Phase-1-Proposal.pdf">Phase 1 proposal</a> ·
  <a href="reports/submission/Implementation-Report.pdf">Implementation report</a> ·
  <a href="reports/submission/Final-Report.pdf">Final report</a> ·
  <a href="reports/submission/README.md">Offline demo</a> ·
  <a href="Results.ipynb">Results notebook</a> ·
  <a href="reports/review/README.md">Experiment records</a>
</p>

## Demo

[![Medium traffic in the live 3D view with moving cars, seven signal groups and a running clock](docs/readme/traffic-replay.gif)](docs/readme/galaa-3d.png)

*DQN, Medium, Experiment 1. The clock and counters follow the live SUMO run. Click the recording for a full-resolution screenshot. The [original 3D assets](#original-3d-scene) are optional.*

### Try the two Heavy experiments

1. Launch [Start_ez.cmd](Start_ez.cmd) and select **Heavy** and **DQN**. Leave **RingRelief** off.
2. Switch between **Experiment 1** and **Experiment 2** below the map. Both use 666 trips with the same route counts. Every departure time changes.
3. Select the result below the map to inspect the two schedules side by side. The live counters show progress so far. The recorded result describes a complete run.
4. Open **Decision explanations** and choose the saved **DQN** example for **Tahrir**. At 150 seconds, the entry is clear and one vehicle waits on the ring. The policy requests phase 1, the tree predicts phase 1 and SUMO applies it.

[![At 150 seconds the Tahrir surrogate follows queue size and green time to phase 1](docs/readme/tahrir-decision.png)](reports/review/README.md)

<details>
<summary><strong>Overhead camera · Heavy traffic · Experiment 2</strong></summary>

![Galaa Square, its bridge and approaches viewed from above in Experiment 2](docs/readme/overhead.png)

Press `5` to reveal the camera and fullscreen controls. Press it again to hide them.

</details>

## Quick start

Extract the repository into a writable folder on Windows. Choose one launcher.

| Launcher | What opens |
| --- | --- |
| [Start_ez.cmd](Start_ez.cmd) | Live 3D dashboard with unassisted DQN and Medium demand by default. Keep the console open. |
| [Start_ez_no_gui.cmd](Start_ez_no_gui.cmd) | One console run with 444 Medium trips. Use `-Demand Light` or `-Demand Heavy` for a different load. |
| [Start_Demo.cmd](Start_Demo.cmd) | A new Medium comparison of DQN and SARSA followed by a browser replay. |

The launchers check dependencies. First-time setup may download Python, SUMO and required packages. Run `Start_ez.cmd -CheckOnly` to check the setup without starting the dashboard. For an offline walkthrough, open [Working-Demonstration.html](reports/submission/Working-Demonstration.html) from the extracted folder.

### Manual setup

Use Python 3.11 and a browser with WebGL for the 3D view. From the cloned repository, run the following in PowerShell:

```powershell
py -3.11 -m venv .venv
$python = ".\.venv\Scripts\python.exe"
& $python -m pip install -r requirements.txt
$env:SUMO_HOME = & $python -c "import pathlib, sumo; print(pathlib.Path(sumo.__file__).resolve().parent)"
```

If you have a standalone SUMO 1.28.0 installation, set `SUMO_HOME` to its installation folder containing `bin`. On other platforms use the virtual environment's Python with the same module commands.

### Original 3D scene

The demo uses the buildings Ali prepared for the [original 3D scene](https://github.com/Salma-Salah420/Reinforcement-learning-Project-/tree/dc9a5a047a7e64da984f71cb3b2a459e81f85e20). Install the original three art files from your licensed local copies in the paths under [Art assets and credits](#art-assets-and-credits). Stop any server using port 8831, then run:

```powershell
& $python -m src.live.server --ali-assets --port 8831
```

This mode verifies the three SHA-256 hashes against the original scene files before opening the server, so a missing file or a different pack version produces an actionable error. Open the [Cartoon City dashboard](http://127.0.0.1:8831/). The original models shown in the recording require these local files.

### Run with the built-in scene

For a checkout without the external art packs, launch the same simulation with the built-in city and vehicle models:

```powershell
& $python -m src.live.server --port 8831
```

On Windows, `Start-Cartoon-City.cmd` launches the viewer with the Python and SUMO in your current environment. It uses the original art when the required files are present. Use the strict command above for the original presentation.

### Dashboard controls

| Control | Behavior |
| --- | --- |
| [Live dashboard](http://127.0.0.1:8831/) | Light schedules 266 trips, Medium 444 and Heavy 666. The simulation opens after a 150-second warm-up. The speed slider requests 1× to 200×, subject to hardware limits. |
| Experiment | Switch schedules while keeping the controller, speed and pause state. Both use SUMO seed 13. Completed results stay in memory until the server restarts. |
| Policy | Select DQN or SARSA. Under Heavy demand, the optional RingRelief rule gives priority to circulating traffic and counts the proposals it changes. |
| [Explanations](http://127.0.0.1:8831/#explanations) | Compare a live or recorded request with the applied phase and inspect the tree path and feature importance. The evaluation section has its own traffic filter. |

Other views include the [standalone 3D viewer](http://127.0.0.1:8831/world/) and [classic dashboard](http://127.0.0.1:8831/classic). For SUMO desktop, run `Start.cmd` inside [Fixed Signals](scenarios/galaa/02-Fixed-Signals/) or [Multi-Agent RL](scenarios/galaa/03-Multi-Agent-RL/).

## How it works

```mermaid
flowchart LR
    R[SUMO network and trip schedules] --> S[Live SUMO simulation]
    S --> E[TraCI observations and action masks]
    E --> P[Four local controllers]
    P -->|Requested signal phases| S
    S --> L[Decision logs and trip outcomes]
    L --> X[Decision trees and feature importance]
    S --> V[Live 3D viewer]
    X --> D[Analysis dashboard]
```

The controllers serve **Tahrir Street, El Mesaha Street, Charles de Gaulle Street and Galaa Bridge**. Each observes two queues, the active phase and its timing. It requests phase 0 or 1 every 3 seconds. The local reward penalizes the number of halted vehicles. The environment enforces timing constraints and records both the requested and executed phases. [Demand scenarios](data/final/scenario_table.md) · [Training implementation](docs/task4-implementation.md)

- **DQN and tabular SARSA** were trained separately. The released checkpoints were selected on validation routes and evaluated on six unseen route files using matched traffic schedules.
- **Decision-tree rules** approximate actual choices made by the frozen policies. **Conditional permutation importance** measures how often changing eligible feature values changes a policy's decision. The dashboard identifies live and recorded decisions, shows timing constraints and reports tree fidelity. [XAI methods and evidence](reports/task5/README.md)

## Results

**Original comparison** · Two experiments per level, no RingRelief.

| Controller | Light mean wait | Medium mean wait | Heavy mean wait | Heavy arrivals |
| --- | ---: | ---: | ---: | ---: |
| Fixed timing | 30.1 s | 47.3 s | 2,343.7 s | 332 / 1,332 (24.9%) |
| Longest queue | 3.7 s | 6.0 s | 1,834.0 s | 533 / 1,332 (40.0%) |
| DQN | 6.6 s | 6.7 s | 1,197.4 s | 852 / 1,332 (64.0%) |
| SARSA | 6.6 s | 8.7 s | 1,432.2 s | 777 / 1,332 (58.3%) |

These 24 runs use six held-out synthetic schedules per controller. The 3,600-second cutoff applies to each run. Mean wait includes insertion delay and accumulated waiting for unfinished trips. All four controllers completed every Light and Medium trip.

**Why does DQN show 852 arrivals when a Heavy run has 666 trips?** Experiment 1 ended with 186 arrivals, 241 trips still waiting to enter and 239 still inside. Experiment 2 completed all 666. Together that gives 852 of 1,332 trips.

| Heavy arrivals out of 666 | Experiment 1 | Experiment 2 |
| --- | ---: | ---: |
| Fixed timing | 141 | 191 |
| Longest queue | 229 | 304 |
| DQN | 186 | 666 |
| SARSA | 111 | 666 |

**Why does every controller fail Experiment 1?** Both schedules send the same 666 vehicles over the same routes. Only the departure times differ. In Experiment 1 the circle fills and vehicles block each other's exits, so queues stop changing while SUMO teleporting is off. Agents see only their two local queues, not the space ahead on the circle. The rule that does watch the circle, RingRelief, clears the same schedule with all 666 trips. These are two test schedules and one training seed, so the totals describe these runs and do not prove a general ranking.

<details>
<summary><strong>Inspect the two Heavy schedules in the dashboard</strong></summary>

![Heavy comparison with four unassisted controllers and the two DQN schedules](docs/readme/heavy-results.jpg)

</details>

RingRelief runs have a separate comparison because the rule can override a learned action. Check collisions and teleports alongside completion. A vehicle can reach its destination after a simulator intervention.

[Original run records](reports/task4/runs.csv) · [Comparison](reports/task4/comparison.md) · [Additional experiments](reports/review/README.md) · [444-trip fixed-schedule check](tests/verify_galaa.py)

## Team and development

| Team member | Contribution | Project evidence |
| --- | --- | --- |
| **Amr Yasser · Team Lead** | Built the web GUI, gathered and integrated the GUI files, fixed SUMO issues, and integrated the experiment selector and live decision views. | <a href="docs/readme/galaa-3d.png"><img src="docs/readme/galaa-3d.png" width="220" alt="Galaa Square 3D in the web GUI"></a> |
| **Ali Abdo** | Built the original SUMO road network and signal setup, and prepared the 3D buildings used in the web scene. | <a href="docs/readme/ali-sumo-network.png"><img src="docs/readme/ali-sumo-network.png" width="220" alt="Ali's Galaa Square network running in SUMO"></a> |
| **Salma Salah** | Delivered the four-agent traffic environment, repeatable demand scenarios, and the decision and snapshot records used for training. | <a href="data/final/SCENARIO_REPORT.md"><img src="docs/readme/traffic-demand.png" width="220" alt="Light, medium and heavy demand generated for SUMO"></a> |
| **Amira Magdy Saad Abou El Azayem** | Implemented, trained and compared DQN and tabular SARSA. Published the checkpoints, learning curves and held-out comparisons. | <a href="docs/task4-implementation.md"><img src="reports/task4/heldout_performance.png" width="220" alt="Held-out policy performance compared against the baselines"></a> |
| **Zeinab Mahmoud Saleh** | Implemented decision-tree explanations and conditional permutation importance, measured fidelity, and audited the decision records. | <a href="reports/task5/README.md"><img src="docs/readme/tahrir-decision.png" width="220" alt="Recorded Tahrir decision and its tree path"></a> |

The implementation progressed from the SUMO network and matched reference routes to the multi-agent environment, training and evaluation, then agent explanations and the integrated web demo.

## Reproduce and verify

Run `python -m src.verify_results` from the repository root to check 70 stored run records without starting SUMO. These include repeated controls and separate studies. The [notebook](Results.ipynb) shows how to reconstruct the tables.

With the configured Python environment and SUMO available, run the following checks.

```sh
python -m src.demo_policies
python -m src.rl.replay_decision --record reports/task4/xai_example.json
python -m unittest discover -s tests
python tests/task3_acceptance.py
python tests/verify_galaa.py
```

The demo compares Tahrir and El Mesaha decisions under both trained policies. The replay verifies a saved Tahrir decision in SUMO. To build a separate evaluation and explanation without editing the published tables:

```sh
python -m src.evaluate_rl --log-decisions --output-dir reports/local-review
python -m src.rl.plots --runs reports/local-review/runs.csv
python -m src.xai.explain --runs reports/local-review/runs.csv --policy dqn --demand-seed 24324 --agent tahrir --step 51
```

| Folder | Contents |
| --- | --- |
| [scenarios/galaa](scenarios/galaa/) | SUMO roads, signal timing, routes and reference reports |
| [data/final](data/final/) and [data/splits](data/splits/) | Demand profiles, traces and train, validation and test schedules |
| [src/env](src/env/), [src/agents](src/agents/), [models](models/) | Traffic environment, policies and saved checkpoints |
| [src/xai](src/xai/) and [reports](reports/) | Explainability, metrics and evaluation artifacts |
| [src/live](src/live/) | Local web server, analysis dashboard and Three.js scene |
| [tests](tests/) | SUMO acceptance, policy replay and explanation checks |

## Art assets and credits

The original 3D presentation uses **ilkhom23's** city and vehicle packs from CGTrader. Obtain licensed FBX copies from their source listings and place the extracted files under the paths below. Rename the files to match the paths if needed.

| Original asset | Local path | Source |
| --- | --- | --- |
| City FBX | `src/live/world/models/city/city.fbx` | [Low Poly City Pack 01 Collection](https://www.cgtrader.com/free-3d-models/exterior/cityscape/low-poly-city-01-ready-collection) |
| Vehicle FBX | `src/live/world/models/cars/cars.fbx` | [Low Poly Cars Vol 01](https://www.cgtrader.com/free-3d-models/car/concept-car/cars-pack-41-objects-cars-tyres-trucks-lowpoly) |
| Shared 1,024 × 1,024 color atlas used by Ali | `src/live/world/models/textures/color_1024x1024.jpg` | Texture archive for the original packs |

These three files are local and Git-ignored under the [CGTrader license](https://help.cgtrader.com/hc/en-us/articles/360015124437-Royalty-Free-License). Rendered images in this README show the project in use. The download-free scene art is generated by [the project's own model code](src/live/world/built-in-models.js).

- **Surface textures.** The [texture files](src/live/assets/manifest.json) were generated with the Higgsfield image model.
- **Three.js and Lalezar.** See the bundled [Three.js license](src/live/world/vendor/THREE-LICENSE.txt) and [Lalezar Open Font License](src/live/Lalezar-OFL.txt).
- **Map data.** © OpenStreetMap contributors and Overture Maps Foundation. See [the source manifest](data/raw/MANIFEST.csv) and [OpenStreetMap attribution and license](https://www.openstreetmap.org/copyright).
- **README design.** The demo-first layout and quick links draw on [Markdownify](https://github.com/amitmerchant1990/electron-markdownify#readme) and [Best-README-Template](https://github.com/othneildrew/Best-README-Template), collected in [Awesome README](https://github.com/matiassingers/awesome-readme).
- **README badges.** Provided by [Shields.io](https://shields.io/) with brand icons from [Simple Icons](https://simpleicons.org/).
