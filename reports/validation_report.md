# Browser validation

Both Playwright suites passed on the packaged checkout with Chrome. The illustrated test checks geographic and pixel lane IDs, continuity between connected curves, protagonist routes and unchanged simulation time when switching cameras while paused.

| Illustrated demand | Seed | Completed | Distinct trip choices | Simulated duration |
| --- | --- | --- | --- | --- |
| Mixed | 9001 | 80/80 | 26 | 593 s |
| Bridge | 9002 | 80/80 | 23 | 638.5 s |
| Nile and tunnel | 9003 | 80/80 | 21 | 438.25 s |

The story test opens the simulation from the home screen and exercises the counter setting and navigation. The camera and garage suite visits both driver views and inspects the vehicle models. These are simulation and browser checks. Field traffic timings and individual facade details still need independent measurements.
