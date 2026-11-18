# Visual QA and movement verification

## Paired signals and queue discharge

The prior traffic engine admitted one of ten stopped Tahrir cars during its green in a controlled test. The paired 20-second green admitted nine of ten cars past the stop line in both the Tahrir-to-Bridge and Kornish-to-Tahrir queues. Five of the Tahrir cars and seven of the Kornish cars reached the roundabout before green ended. The same headway/collision checks ran while both groups were green.

The 3,600-second peak-demand regression completed 477 trips across all 20 routes, compared with 169 at the same demand on the prior world build. It evaluated 64,866,238 oriented-body pairs at 20 Hz with zero overlaps, illegal gate crossings, discontinuous positions or interior spawns/removals. The 11 model tests, Vite production build and 23 browser checks passed. The browser verified both green indications and all six responsive sizes. This is a simulator comparison under the recorded demand and routes.

[Traffic regression data](qa/traffic-regression.json)


## World update (2026-11-17)

The 3D environment now has a flat OSM context, a textured road and bridge deck, modeled riverwalk edges, an animated Nile, updated Sheraton facades, smaller inbound signal fixtures, and a reference-built layout inside the roundabout. TypeScript and Vite production build passed. Ten model tests passed, including a one-hour peak-demand replay with 84,645,098 vehicle pair checks, zero overlaps or illegal gate crossings, and 169 completed trips across all 20 routes.

The world browser check verified the flat context and WebGL water render, compared water-only pixels before and after playback, captured the junction and context from different cameras, and checked the mobile viewport. Its [result](qa/world-qa.json) and images are below.

- [World overview](qa/world-overview.png)
- [Roundabout close-up](qa/world-square.png)
- [Flat context from above](qa/world-context.png)
- [Mobile render](qa/world-mobile.png)

## Earlier verification

Date: 2026-11-16. Application: Galaa Square - Cairo Smart Mobility.

## Result

Production build and TypeScript compilation passed. Ten model tests and 20 browser checks passed against the local compiled application. No page errors, console errors or failed requests were recorded. No deployment was performed.

## Movement corrections

The old per-road looping animation and group-wide red-phase freeze were replaced by continuous origin-to-exit journeys. Five incoming approaches use four signal groups; both southern approaches share Al Nil. Exiting vehicles do not obey incoming signals. Tahrir-to-south and Bridge-to-Kornish bypass the ring and yield without a red-light stop. The mapped Nil-to-Bridge bypass is also unsignalized.

Stable vehicle identities, boundary fading, following gaps, oriented-body collision checks and conservative conflict-path reservations replace segment recycling and overlapping motion. Signal indicators face the approaching direction and use the same model gate positions as vehicle stopping. Queue, delay, volume and completion values now use the actual shared traffic engine.

## One-hour deterministic replay

The peak slider setting (1.3) was replayed for 3,600 simulated seconds / 72,000 steps. This is the configured illustrative arrival model, not a measured real-world peak flow.

- 84,592,334 pairwise oriented-body checks; zero overlaps.
- Zero red/amber gate crossings, position jumps, interior spawns or interior removals.
- All 20 origin/destination routes completed; 184 trips completed in total.
- Each ten-minute window completed between 27 and 36 trips.
- Separate isolated tests verify every controlled movement holds on red/amber, free turns finish with all signals red, and all four exits remain free on red.
- Reset is deterministic, and different frame partitions produce identical engine state.

Evidence: [traffic-regression.json](qa/traffic-regression.json). Tests: `tests/model.test.ts`.

## Browser flow

The user story is local controls -> shared fixed-step engine -> R3F/SVG vehicles and signals -> measured demo KPIs/export. There is no API, backend or external runtime dependency.

| Boundary | Evidence |
|---|---|
| Playback -> engine | Pause/reset and 4x phase advance passed |
| Engine -> both map views | Vehicle IDs and positions identical after 3D -> 2D -> 3D; five inbound controls present |
| Demand -> arrivals | Changing demand while paused preserves current measured values and vehicle state |
| Engine -> dashboard/export | Exported queue equals the sum of its four inbound groups |
| Rendering | No errors or failed requests; repeated 3D mounting passed |

## Executed browser checks

1. Passed: 3D rendering, pause and reset.
2. Passed: 4× speed advances phases and paused clock remains fixed.
3. Passed: Approach selection synchronizes control, map and policy explanation.
4. Passed: All five scene layers toggle.
5. Passed: Camera controls change rendered view.
6. Passed: Fullscreen scene and return.
7. Passed: Five inbound controls and identical vehicle identities/positions across 2D/3D.
8. Passed: Navigation and demand selection preserve existing paused vehicles and measured KPIs.
9. Passed: Decision tree node inspection.
10. Passed: All eight expandable panels and Escape dismissal.
11. Passed: Four analytics filters.
12. Passed: Event severity filtering.
13. Passed: Notifications and operator profile.
14. Passed: Geometry provenance dialog.
15. Passed: Snapshot export with consistent simulated metrics.
16. Passed: Six responsive viewports without horizontal overflow.
17. Passed: Recorded steady-state browser frame timings.
18. Passed: Repeated 3D mount/unmount without runtime errors.
19. Passed: Reduced-motion preference starts paused.
20. Passed: No console errors, page errors, or failed network requests.

Machine-readable evidence: [results.json](qa/results.json). Sample: [exported-demo-snapshot.json](qa/exported-demo-snapshot.json).

## Responsive captures

All six viewports passed the horizontal-overflow check. Full-page capture height can exceed the viewport; vertical scrolling is intentional. The 1600-pixel desktop and 390-pixel mobile captures were visually inspected after the movement changes. The roundabout, controls and panels remain visible without overlap.

| Viewport | Document height | Evidence |
|---|---|---|
| 1920 x 1080 | 1178 px | [Screenshot](qa/dashboard-1920x1080.png) |
| 1600 x 900 | 1163 px | [Screenshot](qa/dashboard-1600x900.png) |
| 1440 x 900 | 1174 px | [Screenshot](qa/dashboard-1440x900.png) |
| 1366 x 768 | 1174 px | [Screenshot](qa/dashboard-1366x768.png) |
| 768 x 1024 | 2264 px | [Screenshot](qa/dashboard-768x1024.png) |
| 390 x 844 | 3596 px | [Screenshot](qa/dashboard-390x844.png) |

## Rendering measurement

Chrome 157.0.8103.78, headless Windows, 1600 x 900, device scale 1. Renderer: `ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)`.

Across 160 requestAnimationFrame samples after warmup, median 7.0 ms and p95 13.9 ms. Sampled Three.js counters: 481 draw calls, 150,690 triangles, 485 geometries, 8 textures, DPR 1.

These are local frame-scheduling measurements, not GPU timer results or guaranteed FPS. RTX 4050 performance, physical touch devices and long-duration GPU memory usage were not measured. Vehicle meshes remain instanced; physics is fixed-step outside React; resources are disposed on unmount. Mobile preserves the same traffic state while disabling shadows and lowering DPR.

## Limits

The simulation uses increased illustrative arrivals and conservative reservations, with at most ten admitted vehicles per origin. The initial warmup has 34 vehicles; the peak replay reaches 50 concurrent vehicles. Queues form under this load, while all 20 movements complete over the replay. It is not calibrated for real junction capacity and has no lane-changing model. Stop-line setbacks and lateral offsets are model assumptions, not surveyed geometry. Four signal timings remain illustrative. Source access tags are preserved; the user-specified second southern connection is documented in GEOMETRY_AUDIT.md.

DQN training, the Decision Tree policy and the fixed-time baseline remain illustrative. Geometry is faithful to the retained OSM extract, not an independent survey. The build retains non-fatal large-chunk warnings for Three.js and charts. Chrome was tested; Safari and Firefox were not. All work remains local.


## Increased traffic and visual fidelity

The arrival rate is approximately seven times the previous version, with a ten-vehicle cap per origin. The one-hour collision/lifecycle regression was re-run at the new peak demand; all assertions passed. A tenth test checks that the two previously omitted Sheraton building parts retain their 25-level source tags and 80 m level-derived heights.

Ten model tests, the production build, 20 browser checks and the separate detailed-scene capture passed. The final desktop and fullscreen/detail captures were visually inspected: the roundabout remains visible, the taller hotel parts occupy their source footprints, and vehicle details and the new landscaped island are visible. Building/vehicle meshes are still instanced where repeated; no reference-image background was used.

- [Detailed scene](qa/realism-scene.png)
- [Island and vehicle detail](qa/realism-detail.png)
- [Detailed rendering check](qa/realism-visual.json)

The landmark sculpture is a procedural approximation informed by the linked references in GEOMETRY_AUDIT.md, not an exact sculptural reconstruction. Facades and furniture remain illustrative. Both new towers retain their mapped boundaries; only the missing source feature classification was corrected.
