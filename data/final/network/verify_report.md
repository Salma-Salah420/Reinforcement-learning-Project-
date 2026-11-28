| # | condition | how checked | result | detail |
|---|---|---|---|---|
| 1 | 5 signals in exactly 3 controllers A (Tahrir + ring), B (bridge + CdG), C (Corniche) | tl ids and the entry of every controlled link | PASS | {'A': ['R', 'W'], 'B': ['C', 'E'], 'C': ['N']}; nodes=['sig_C', 'sig_E', 'sig_N', 'sig_R', 'sig_W'] |
| 2 | No signal on Mesaha, ring (except A's one ring signal), tunnel, El-Nil, CdG U-turn, Corniche connector, exits | edges with a tl link or ending at a tl node | PASS | {} |
| 3 | Phases: A = Tahrir xor ring; B = both / bridge only / CdG only, never both red; C = green / red; Y 3 s + red 2 s on the entry that stops; green 24 | phase states per link index of each entry | PASS | A: 24s:rrrrGGG 3s:rrrryyy 2s:rrrrrrr 24s:GGGGrrr 3s:yyyyrrr 2s:rrrrrrr || B: 24s:GGGGGG 3s:yyyGGG 2s:rrrGGG 24s:rrrGGG 3s:GGGyyy 2s:GGGrrr 24s:GGGrrr || C: 24s:GGG 3s:yyy 2s:rrr 24s:rrr |
| 4 | Agent green limits min 6 / max 24 written in galaa.tll.xml | minDur/maxDur on green phases | PASS | {('6', '24')} (static net keeps durations only; maxRed 72 s from config.yaml is for the environment) |
| 5 | Bridge-in stop line before the crossing with Corniche-out (638353681) | walk downstream from sig_E | PASS | 2.8 m to the crossing; 28.9 m to the ring |
| 6 | Corniche connector exists, one-way inbound -> outbound, upstream of signal C, no signal | connector's from/to neighbours; walk Corniche-in from the connector to sig_N | PASS | 153834018 21.5 m, 3 lanes, 30 km/h; diverge -> sig_N 40.5 m; sig_N -> ring centre 12.3 m |
| 7 | Stop lines: W, C, N just before the ring; ring signal R on the ring right before the Tahrir entry, after the Tahrir-out / Sad El-Aali exits | distances from sig nodes; ring signal edge neighbours | PASS | W 12.0 m, C 17.2 m, N 12.3 m; R: 10.7 m (lane length) before the Tahrir/Mesaha merge 6788354420, 18.9 m after the exits ['24749403#0', '28856290#0']; controls 4 ring lanes |
| 8 | Ring: only A's ring signal, marked roundabout, one-way counter-clockwise, no edge < 5 m | roundabout element; loop signed area | PASS | signed area 2006 m² (CCW); edges [10.7, 18.9, 28.9, 40.1, 46.8] |
| 9 | El-Nil never enters the ring; only reaches Bridge-out | shortest paths | PASS | reaches ['Bridge out'] |
| 10 | CdG U-turn inbound -> outbound, no signal | from/to neighbours | PASS | 523721001 22.3 m |
| 11 | Tunnel exists, grade-separated, no signal | tunnel end nodes vs ring/approach nodes | PASS | [('50219743', 551), ('724041960', 551)]; shared=none |
| 12 | Lotfy Hassouna (285588474) absent | edge ids by OSM way | PASS |  |
| 13 | Lanes: ring 4, Mesaha 1, every other edge 3 | lane count per edge | PASS | all 31 edges as expected |
| 14 | Exits: Tahrir, Bridge, Corniche, CdG, Sad El-Aali out | edges with no successors | PASS | sinks=['24749403', '28856290', '50219737', '50219743', '50219745', '50219749', '724041960'] |
| 15 | Each signalled entry reaches every exit; no U-turns except CdG U-turn and Corniche connector | shortest paths; dir='t' connections | PASS | {'W': 5, 'M': 5, 'N': 5, 'E': 5, 'C': 5}; turnarounds=none |
| 16 | Bridge, tunnel and connector edges follow the OSM oneway direction | edge vector · nearest OSM segment > 0 | PASS | {'24749354': True, '24749354_stop': True, '33804465#3': True, '50219749#0': True, '50219749#2': True, '50219743': True, '724041960': True, '153834018': True} |
| 17 | Edge names match the drawing labels | name table | PASS | all match |
| 18 | sumo loads the network | sumo -n ... --end 1 | PASS | exit 0 |

18/18 PASS
