# Hekawy El Midan: build and review report

Branch `feat/hekawy-midan`, created from `feat/cartoon-city` (7431fdc). Reviewed on 2026-12-08
on Windows with SUMO 1.28.0, in the built-in browser at a 1366×768 viewport.

## Launch

```powershell
python -m src.live.server --port 8831
```

Then open http://127.0.0.1:8831 (or double-click `Start-Cartoon-City.cmd`). URL shortcuts used for
the review: `#cam=top`, `#cam=ride&tunnel=1` (follow the next car that will use the tunnel),
`#cam=ride&follow=<SUMO id>`, `#orbit=yaw,pitch,distance,x,z`.

## What changed

| Area | Change |
|---|---|
| Server (`src/live/server.py`) | Lane shapes keep SUMO z; vehicles are read with `VAR_POSITION3D`; each vehicle carries its lane and whether its route uses the north or south tunnel. Internal (junction) lanes are exported so the turns are painted as asphalt. Signals are exported per physical approach (incoming edge and stop line), with one pole on the right-hand curb, placed just past the stop line and moved back or outward until it is clear of every lane and turn. Trench polygons and portals come from the ramp lanes. Phase states are exported for the XAI labels. Static `/assets/` route for replaceable art. |
| Tunnel (`scene3d.js`) | Ground is cut over the four ramps; ramps, retaining walls, parapets, portal frames, covered tube walls, ceiling and lights are built from the SUMO lane shapes. Vehicles get their height from SUMO z and pitch from the ramp slope. The roof (ground) hides vehicles after the portal. The in-car camera keeps the same SUMO ID underground. |
| Signals | One pole per approach (7 approaches for 13 links), heads read `getRedYellowGreenState()` by link index, red / amber / red-and-amber / green / off. Same grouping in the overhead map, the 3D scene, the side panel and the in-car HUD. |
| Vehicles | Five silhouettes (private car, Cairo taxi, microbus, bus, light pickup) with outlines; kind and colour come from a hash of the SUMO ID, so a vehicle keeps its look for the whole trip. |
| City | Egyptian facade placeholders (shopfront band, balconies, shutters, AC units), rooftop tanks, dishes and stair rooms, sidewalks and curbs painted around every lane, Galal placeholder figure on duty at the Tahrir pole. Footprint slivers that would sit on the ramp walls are dropped. |
| Cameras | New default orbit from the south-west: island, bridge, Nile and both tunnel approaches in one frame, no roof in front of the island. In-car view: 60° field of view, HUD with vehicle ID, kind, street, "inside the Agouza tunnel" and the approach signal. |
| GUI | Nav names the three destinations (live square, agent decisions, recorded evaluation). Live/recorded badges. XAI view names each agent's two queues and phases by street, shows requested vs executed phase, the timing constraint when one applies, the surrogate rule, agreement (✓/✗), and labels feature importance as an aggregate of saved tests. |

## Tunnel depth: deliberate approximation

SUMO places the portals 1.27 m (north) and 1.54 m (south) below grade and the mid-tunnel at 5.0 m.
A 1.3 m portal cannot clear a car, let alone a bus. The renderer keeps SUMO's profile but maps
height through one monotone function for roads, walls and vehicles alike:
`render = -6.8 m × smoothstep(min(1, -z / 1.27))`. Ramps therefore descend from 0 to 6.8 m over
their 25 m length (steeper than reality) and the covered section is level at 6.8 m. SUMO's own
z values are unchanged and are what the server sends.

## Checks against the running build

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Overhead view vs network and footprints; every entry and exit; Mesaha | **Pass (visual).** All 7 street mouths drawn from SUMO lanes; Mesaha Street is open between Tahrir and Charles de Gaulle; Nile Street joins the bridge pocket; Lotfy Hassouna joins El Sadd El Aali. Both tunnel routes are drawn dashed under ground. | `screens/02-overhead-map.png` |
| 2 | Vehicles stay on the visible asphalt through the roundabout; jitter, heading, disappearance | **Pass (automated).** 150 s of live state, 1,338 samples, 74 vehicles: 0 samples with the front bumper or body centre more than 0.6 m outside a SUMO lane edge (the same geometry the asphalt is painted from), 0 heading jumps over 25° in one sample, vehicles disappear only on the five terminal edges where routes end. | `python scripts/check_live_tracks.py 150` with the server running |
| 3a | Tunnel, Agouza → Charles de Gaulle (south tube) from the driver's seat | **Pass.** One ID, `medium_0276`: `main_corniche_in` → `tun_south_approach` (z −0.3) → `tun_south_covered` (z −1.6 … −5.0) → `tun_south_exit` → `main_degaulle_out` in daylight. | `screens/04a-c` |
| 3b | Tunnel, Charles de Gaulle → Agouza (north tube) | **Pass.** One ID, `medium_0427`: `main_degaulle_in` → `tun_north_approach` → `:portal_degaulle_in` → `tun_north_covered` (z −5.0) → `tun_north_exit` (z −0.29) → `main_corniche_out`. | `screens/05a-c` |
| 3c | Descent seen from outside; roof hides the vehicle | **Pass (visual)** for the ramp, walls and portal from outside; the ground is opaque over the covered section, so vehicles inside are hidden from above. | `screens/10-tunnel-entrance-outside.png` |
| 4a | Bridge approach, driver's view, one pole, indication through a phase change | **Pass.** One pole on the right curb. Red+amber shown while SUMO link 0 was `u`, green while it was `G` (simulation paused at the change). An earlier red frame was also checked, before the pole was moved forward to stay in view at the stop line. | `screens/06a-b` |
| 4b | Tahrir approach, same check | **Pass.** One pole for both lanes; red while link 4 was `r`, green while it was `G`. | `screens/07a-b` |
| 5 | Cameras, pause/resume, speed, live decision, recorded evaluation | **Pass.** Orbit / overhead / in-car switch with one click; pause shows "متوقفة مؤقتًا" and freezes time; 4× speed worked; live decision for Tahrir shows a minimum-green constraint; the evaluation table shows DQN, SARSA, fixed-time and longest-queue by demand level. | `screens/08-xai-panel.jpg`, `screens/09-evaluation.jpg` |
| 6 | Final screenshots vs character and environment references | **Partial.** No character references or photos were found in the repository, project files or conversation, and no Higgsfield art exists, so likeness and art-match checks could not be run. Scale was checked: Galal beside a taxi and a signal pole reads at human scale. | `screens/07a-tahrir-signal-red.png` |

## Not done, approximate or unverified

- **No Higgsfield artwork.** The connector here is read-only; all 29 slots in
  `src/live/assets/manifest.json` are pending and filled by procedural placeholders. Prompts,
  references, filenames and export settings are in `art-direction.md`.
- **Characters** other than a low-poly Galal placeholder are not in the app, and there is no
  dialogue system yet. Amr's sheet needs his photo first.
- **Building heights** are derived from footprint area (4 to 12 storeys), not surveyed.
- **Tunnel depth** is exaggerated as described above.
- **Sidewalks and curbs** are painted on the ground texture, not raised geometry.
- **Recording:** no continuous tunnel recording; the browser pane could not run animation in the
  background and headless Chrome was too slow with software WebGL. Frame sequences are provided.
- **Screenshots** are 800 px wide captures of a 1366×768 viewport.
- **Left-lane drivers** at a two-lane approach cannot always see the right-curb pole from the
  stop line; the in-car HUD shows the approach signal from SUMO.
- The ring approach before the bridge (`ring_351`) has an exit on its right-hand side, so its
  pole stands on the island side of the ring. All other poles are on the right curb.
- Q-values are logged per decision but not shown (the XAI logic was left unchanged on purpose).
