# Galaa Square — Cairo Smart Mobility

A local, interactive frontend prototype for explainable multi-agent reinforcement learning in adaptive traffic signal control. The 3D roundabout and 2D network map share geometry extracted from OpenStreetMap, centered on **Galaa Square, Dokki, Giza, Greater Cairo**.

**This is a frontend demonstration.** Traffic values, phase schedules, DQN metrics, and Decision Tree explanations are simulated. No SUMO runtime, trained agent, live infrastructure, backend, or external AI API is connected.

## Run

Requirements: Node.js 22.12+ (Node 24 recommended) and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, normally **http://127.0.0.1:5173/**.

The repository includes a compiled application and all assets in `dist/`. Double-click `start.bat` in the repository root, or this folder, to open the packaged demo at **http://127.0.0.1:4173/**. Keep the server window open while using the application. Node.js 24 is recommended. No dependency installation is needed for the packaged build.

For source editing, install dependencies using `npm ci` and run `npm run dev`, or `start.bat --dev` on Windows.

## Production build

```sh
npm run build
npm run preview
```

The included `dist/` folder is a static production build. It can be served locally without installing dependencies:

```sh
node scripts/serve-dist.mjs
```

Then visit **http://127.0.0.1:4173/**. No deployment was performed.

## What to explore

- Start, pause, reset, and change playback speed between 0.5× and 4×.
- Orbit with left drag, pan with right drag, and zoom with the mouse wheel. Equivalent camera buttons are available.
- Switch between the geographic 3D scene and north-up 2D map. Zoom out in 3D to see the surrounding streets as a flat OpenStreetMap basemap.
- Toggle lane markings, traffic overlays, labels, signal indicators, and buildings.
- Select a road approach in the control panel, map, 3D road, or street label.
- Navigate to Traffic Control, RL Controller, Analytics, and Explainable AI. Section URLs use hash navigation.
- Change traffic demand in a section workspace. This changes future boundary arrivals without moving or regenerating existing vehicles.
- Inspect Decision Tree conditions, expand each panel, filter event severity, and export a JSON snapshot.
- Open **3D vehicle library** to rotate and inspect 30 imported car models and the locally reconstructed Cairo CTA MCV C120 bus.
- Open the Sheraton photo from the 2D map or **Geometry & sources** to compare the modeled buildings with the 2011 photograph.

Reduced-motion users start with playback paused. Small screens use a reorganized single-column layout, lower pixel ratio and no dynamic shadow map; vehicle state remains identical across screen sizes. A geographic 2D fallback is shown when WebGL cannot initialize.

## Geometry

The supplied attachments were two dashboard design references and a build brief. No SUMO, CAD, surveyed GIS, or project proposal file was supplied in the working folder. An OSM API extract was retrieved on **2026-11-16** and preserved in `source/galaa.osm`.

The display includes 46 road segments, 52 building footprints and parts, the mapped central grass island, a clipped river polygon, six mapped crossings, and four mapped signal control points. Detailed provenance, per-road confidence, the coordinate transform, and rendering assumptions are in [GEOMETRY_AUDIT.md](GEOMETRY_AUDIT.md).

To regenerate the static network data:

```sh
python -m pip install -r scripts/requirements.txt
python scripts/prepare_network.py
python scripts/prepare-world.py
```

Preprocessing is optional for normal use. It reads the preserved source extract and makes no network requests.

## Simulation model and limitations

One local simulation clock drives phase state, vehicle motion, metrics, charts, and event timestamps. The illustrative 50-second cycle pairs Tahrir with Kornish in the first stage and Galaa Bridge with Al Nil in the second. Each stage has 20 seconds of green, 3 seconds of amber, and 2 seconds of all-red clearance.

The local fixed-step traffic engine follows 20 connected origin-to-exit journeys across five inbound approaches. Vehicle identities persist across OSM way boundaries, 2D/3D switching, and screen resizing. Vehicles enter and leave only at the display boundary, fading over 18 metres. There is no per-segment recycling.

Signals control inbound movements only. Tahrir, Galaa Bridge and Kornish each have one inbound group. Both southern entries (Charles de Gaulle and Al Nil) share the Al Nil group. Tahrir to the southbound exit and Bridge to Kornish use the free bypass paths; the mapped Nil to Bridge bypass is also unsignalized. Free turns yield to conflicting traffic. All outbound routes remain unsignalized, and a vehicle admitted past its inbound stop line continues after the phase changes.

At 20 updates per simulated second, the engine maintains following gaps and checks oriented vehicle bodies. Vehicles can follow compatible movements through the same conflict areas. Crossing movements wait for clearance before entering, and a reservation is released when the rear clears it or the signal closes before the vehicle enters. The demonstrated flow includes modeled merge yields and capacity limits. Arrival intervals are 20 seconds for each principal origin and 27 seconds for each southern origin at Typical demand, scaled by the demand slider. Admission is capped at ten vehicles per origin; additional arrivals wait outside the displayed network. There is no lane-changing model or SUMO integration.

The engine runs a 176-second deterministic warmup. Queues count stopped vehicles before their inbound gate; waiting time is measured from stopped simulation steps; volume is completed exits in the last 60 seconds scaled to an hour; completed trips count vehicles that reached the route boundary after reset. Charts sample recorded engine history. Occupancy remains an illustrative occupied-length index, and the performance/reward formulas are demo indices. Operational values are not measurements of real Cairo traffic.

The DQN panel is illustrative. Its reward curve and episode progress do not represent training. The interactive Decision Tree suggests an action for explanation only; it does not override the phase schedule. The fixed-time comparison uses a synthetic 44-second baseline, not an empirical benchmark.

Building footprints are geographic; most heights, all facade treatments, rooftop equipment, and island landscaping are illustrative. The scene is a procedural urban model rather than a photogrammetric reconstruction. It now includes the two OSM-tagged 25-level Sheraton building parts, varied balcony facades, roof parapets and equipment, asphalt grain, an animated Nile, a flat surrounding map, and a reference-informed central plaza with landscaped insets, connecting walks and the Taha Hussein monument group. Landmark proportions and landscaping remain illustrative.

## Project structure

```text
src/
  App.tsx                       Dashboard panels, section workspaces, accessible controls
  components/Chart.tsx          Apache ECharts lifecycle and resizing
  components/NetworkMap.tsx     2D SVG map from shared metric geometry
  scenes/GalaaSquareScene.tsx   R3F roads, buildings, vehicles, signals, camera and fallback
  data/network.json             Preprocessed OSM-derived data
  data/network.ts               Typed network and signal group mapping
  model.ts                      Pure phase and polyline functions
  traffic/routes.ts             Connected OSM journeys and inbound control groups
  traffic/engine.ts             Fixed-step queues, following gaps and conflict reservations
  traffic/index.ts              Shared engine, measured demo metrics and control points
  store.ts                      Zustand UI state and shared simulation clock
  styles.css                    Responsive control-room design system
scripts/
  prepare_network.py            Reproducible offline OSM conversion
  prepare-world.py              Flat context and 3D surface generation
  world-qa.mjs                   World overview, close-up and mobile captures
  browser-qa.mjs                 Browser interaction and responsive checks
  serve-dist.mjs                 Dependency-free local production server
source/galaa.osm                 Original study-area OSM extract
source/galaa-context.osm         Expanded OSM extract for the flat surroundings
tests/model.test.ts              Model and geometry invariant tests
qa/                             Captured screenshots and machine-readable results
.agents/skills/                  Requested skills and the custom project skill
```

## Validation

```sh
npm test
npm run build
# With the dev server running, and Chrome installed:
node scripts/browser-qa.mjs
```

Set `CHROME_PATH` to a Chrome executable on another machine. Set `QA_URL` to test a different local port. See [VISUAL_QA.md](VISUAL_QA.md) for executed checks, screenshots, measured rendering evidence, and limits.

The stack uses React 19, TypeScript, Vite, Three.js, React Three Fiber, Drei, Apache ECharts, Zustand, Lucide, and locally packaged Manrope / IBM Plex Sans Arabic. Styling uses plain CSS design tokens. `package-lock.json` pins the resolved versions. Rollup uses its supported WebAssembly package to avoid a blocked native module on this Windows environment.

## Vehicle assets

Showroom assets are in `public/models/vehicles` and instanced traffic versions are in `public/models/traffic`. The 30 imported models are credited individually in [CREDITS.md](public/models/CREDITS.md). The CTA bus is a project-built reconstruction of the MCV C120 from photo references. The Arch.R.Kee line 26 SketchUp file is linked in the library and was unavailable to the project because the download was blocked.

To rebuild the bus and optimized fleet:

```sh
node scripts/build-cta-bus.mjs
node scripts/prepare-vehicles.mjs
```

## Attribution

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The preserved source and derived network are included. Font and dependency attribution is recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
