# Heavy traffic in the web dashboard

The live web demo defaults to frozen DQN. Select DQN or SARSA, then choose the optional assisted version on Heavy to enable the rule. The historical example below uses DQN. Light and Medium keep the original policy. Training, the SUMO network and the published evaluation files are unchanged.

## Why the circle stopped

In the web replay with SUMO seed 13 and test demand offset 900, the four ring detectors kept reporting 9, 3, 5 and 2 stopped vehicles at Bridge, Mesaha, De Gaulle and Tahrir. Vehicles on the circle blocked each other's downstream space. Other routes continued to finish for a while. No more vehicles arrived after the decision interval ending at 858 seconds.

## How the live controller responds

Every three simulated seconds, RingRelief adds the four ring detector counts. At 7 or more it prioritizes clearing the ring. It releases at 2 or fewer. These are experimental settings selected during replay testing. The controller respects both timing masks. No arrivals are synthesized, no vehicles are removed by the rule and the route file stays the same.

| Agent | Phase serving the circle |
| --- | --- |
| Bridge | 1 |
| Tahrir | 1 |
| Mesaha | 1, entry red while the circle retains priority |
| De Gaulle | 0 |

The dashboard compares the fitted surrogate with the unassisted policy proposal. Executed shows the actual phase after intervention. The override count is per agent decision. Reward is the negative sum of the two local queues at the end of the interval.

## Reproduction and limits

Start the web demo and select Heavy, then DQN + RingRelief to see the assisted run. The live server uses `data/splits/test/offset_900/heavy.rou.xml` and seed 13. The completion screen stays visible for six seconds before the next run. The following times refer to completed three-second intervals, with no adjustment for the 150-second warm-up.

| Demand offset | SUMO seed | Controller | Arrived | End (s) | Overrides | Collisions | Teleports |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 900 | 13 | Original DQN | 186 / 666 | 3600 (limit) | 0 | 0 | 0 |
| 900 | 13 | DQN + relief | 666 / 666 | 1311 | 25 | 0 | 0 |
| 910 | 13 | DQN + relief | 666 / 666 | 1482 | 36 | 0 | 0 |
| 900 | 23423 | DQN + relief | 666 / 666 | 1419 | 50 | 1 | 1 |
| 910 | 23423 | DQN + relief | 666 / 666 | 1437 | 38 | 0 | 0 |

The alternate-seed collision was reported at 258.5 s on internal lane `:j246_2_0` between a car and a bus. SUMO recorded a collision teleport in that run. Emergency braking still occurs. These diagnostic replays informed threshold selection and cannot serve as an independent evaluation of generalization. The dashboard evaluation table continues to use the original held-out reports.
