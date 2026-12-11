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

Four traffic-signal agents share a SUMO network. Train or replay DQN and SARSA, compare them with fixed timing and longest queue, and inspect actual decisions in the web GUI.

## Demo

![Recording of the Cartoon City dashboard with the current 3D world, moving vehicles and live traffic counters](docs/readme/traffic-replay.gif)

*Actual recording of the Cartoon City dashboard using the original 3D art packs. The live counters and entrance signals come from a medium-demand SUMO run controlled by DQN. Fog obscures the ends of the modeled road network.*

<details open>
<summary><strong>3D view with the original buildings and vehicle models</strong></summary>

![Galaa Square in the web GUI with the original 3D buildings, bridge and traffic](docs/readme/galaa-3d.jpg)

*Project capture with the original city and vehicle packs.* [Run this 3D view locally](#original-3d-scene) · [See the analysis dashboard](docs/readme/analysis-dashboard.jpg)

</details>

## Quick start

On Windows, double-click **[Start_ez.cmd](Start_ez.cmd)** from the extracted project folder. It checks the project files, finds or installs Python and SUMO 1.28.0, prepares missing Python packages, and opens the live dashboard once SUMO starts. Keep the launcher window open while using the simulation. First-time setup requires internet access. Run `Start_ez.cmd -CheckOnly` to prepare and verify the setup without launching the dashboard.

Double-click **[Start_ez_no_gui.cmd](Start_ez_no_gui.cmd)** to run a single DQN simulation in the console. It uses Medium demand (444 trips) by default and prints the arrival count and simulated time at the end. From Command Prompt, `Start_ez_no_gui.cmd -Demand Light` or `Start_ez_no_gui.cmd -Demand Heavy` selects another demand level.

Use Python 3.11 and a browser with WebGL for the 3D view. From the cloned repository, run the following in PowerShell:

```powershell
py -3.11 -m venv .venv
$python = ".\.venv\Scripts\python.exe"
& $python -m pip install -r requirements.txt
$env:SUMO_HOME = & $python -c "import pathlib, sumo; print(pathlib.Path(sumo.__file__).resolve().parent)"
```

If you have a standalone SUMO 1.28.0 installation, set `SUMO_HOME` to its installation folder containing `bin`. On other platforms use the virtual environment's Python with the same module commands.

### Original 3D scene

The screenshot above uses the buildings Ali prepared for the [original 3D scene](https://github.com/Salma-Salah420/Reinforcement-learning-Project-/tree/dc9a5a047a7e64da984f71cb3b2a459e81f85e20). Install the original three art files from your licensed local copies in the paths under [Art assets and credits](#art-assets-and-credits). Stop any server using port 8831, then run:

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

- **[Cartoon City dashboard](http://127.0.0.1:8831/)** shows live traffic counters and the four entrance signals. Press `5` to show or hide the camera, zoom and fullscreen controls. The speed slider requests `1×` to `200×` real time, subject to machine performance.
- **Live traffic demand** starts on Medium (444 trips). Choosing Light (266 trips), Medium, or Heavy (666 trips) restarts the run with the selected route file and a 150-second simulated warm-up. The evaluation table keeps its own demand filter.
- **[Decision explanations](http://127.0.0.1:8831/#explanations)** show live DQN decisions, saved DQN and SARSA examples, decision-tree rules, feature importance and the held-out evaluation. The [standalone 3D viewer](http://127.0.0.1:8831/world/) and [earlier analysis dashboard](http://127.0.0.1:8831/classic) are also available.
- **SUMO desktop view** is also available. On Windows, open `Start.cmd` inside one of the [three reference scenarios](scenarios/galaa/).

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

The controllers serve **Tahrir Street, El Mesaha Street, Charles de Gaulle Street and Galaa Bridge**. Each observes two queues, the active phase and its timing. It requests phase 0 or 1 every 3 seconds. The local reward penalizes the number of halted vehicles. The environment enforces timing constraints and records both the requested and executed phases. [Environment handoff](data/final/HANDOFF.md) · [Training implementation](docs/task4-implementation.md)

- **DQN and tabular SARSA** were trained separately. The released checkpoints were selected on validation routes and evaluated on six unseen route files using matched traffic schedules.
- **Decision-tree rules** approximate actual choices made by the frozen policies. **Conditional permutation importance** measures how often changing eligible feature values changes a policy's decision. The dashboard identifies live and recorded decisions, shows timing constraints and reports tree fidelity. [XAI methods and evidence](reports/task5/README.md)

## Results

| Controller | Light mean wait | Medium mean wait | Heavy mean wait | Heavy arrivals |
| --- | ---: | ---: | ---: | ---: |
| Fixed timing | 30.1 s | 47.3 s | 2,343.7 s | 332 / 1,332 (24.9%) |
| Longest queue | 3.7 s | 6.0 s | 1,834.0 s | 533 / 1,332 (40.0%) |
| DQN | 6.6 s | 6.7 s | 1,197.4 s | 852 / 1,332 (64.0%) |
| SARSA | 6.6 s | 8.7 s | 1,432.2 s | 777 / 1,332 (58.3%) |

The comparison uses two unseen routes per demand level and a 3,600-second cutoff per run. Waiting includes insertion delays and waiting accumulated by unfinished vehicles. All policies completed the light and medium routes. Longest queue had the lowest wait at those two levels. DQN completed the most heavy-demand trips, and both learned policies left one heavy run unfinished. These are results on synthetic demand. [Comparison and run counts](reports/task4/comparison.md) · [Per-run data](reports/task4/runs.csv)

The separate 444-trip reference compares priority control with fixed timing using the same schedule. Last arrival was at 1,245.8 s and 1,618.3 s, respectively, with zero recorded collisions in both reference runs. The SUMO environment reproduced all arrival times when driven with the fixed timetable. [Reference report](scenarios/galaa/Report.html)

## Team and development

The table shows the primary contribution for each team member. The links lead to the implementation or evidence used in the demonstration.

| Team member | Contribution | Project evidence |
| --- | --- | --- |
| **Amr Yasser · Team Lead** | Built the web GUI, gathered and integrated the GUI files, fixed SUMO issues, and leads ongoing GUI development. | <a href="docs/readme/galaa-3d.jpg"><img src="docs/readme/galaa-3d.jpg" width="220" alt="Galaa Square 3D in the web GUI"></a> |
| **Ali Abdo** | Built the original SUMO road network and signal setup, and prepared the 3D buildings used in the web scene. | <a href="docs/readme/ali-sumo-network.png"><img src="docs/readme/ali-sumo-network.png" width="220" alt="Ali's Galaa Square network running in SUMO"></a> |
| **Salma Salah** | Delivered the four-agent traffic environment, repeatable demand scenarios, and decision and snapshot handoff for training. | <a href="data/final/SCENARIO_REPORT.md"><img src="docs/readme/traffic-demand.png" width="220" alt="Light, medium and heavy demand generated for SUMO"></a> |
| **Amira Azzam** | Implemented, trained and compared DQN and tabular SARSA. Published the checkpoints, learning curves and held-out comparisons. | <a href="docs/task4-implementation.md"><img src="reports/task4/heldout_performance.png" width="220" alt="Held-out policy performance compared against the baselines"></a> |
| **Zeinab Saleh** | Implemented decision-tree explanations and conditional permutation importance, measured fidelity, and audited the decision records. | <a href="reports/task5/README.md"><img src="reports/task5/fidelity.png" width="220" alt="Decision-tree fidelity for each controller and signal agent"></a> |

The implementation progressed from the SUMO network and matched reference routes to the multi-agent environment, training and evaluation, then agent explanations and the integrated web demo. [Team plan](docs/team-plan.pdf) · [Environment acceptance](docs/task3-acceptance.md) · [XAI review](reports/task5/review.md)

## Reproduce and verify

From the repository root with the configured Python environment:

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

- **Three.js and Lalezar.** See the bundled [Three.js license](src/live/world/vendor/THREE-LICENSE.txt) and [Lalezar Open Font License](src/live/Lalezar-OFL.txt).
- **Map data.** © OpenStreetMap contributors and Overture Maps Foundation. See [the source manifest](data/raw/MANIFEST.csv) and [OpenStreetMap attribution and license](https://www.openstreetmap.org/copyright).
- **README design.** The demo-first layout and quick links draw on [Markdownify](https://github.com/amitmerchant1990/electron-markdownify#readme) and [Best-README-Template](https://github.com/othneildrew/Best-README-Template), collected in [Awesome README](https://github.com/matiassingers/awesome-readme).
- **README badges.** Provided by [Shields.io](https://shields.io/) with brand icons from [Simple Icons](https://simpleicons.org/).
