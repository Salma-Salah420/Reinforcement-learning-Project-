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
