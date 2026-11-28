| # | condition | how checked | result | detail |
|---|---|---|---|---|
| 1 | Exactly 5 signalled entries in ONE traffic light | TLS list; incoming edges of its links mapped to OSM way | PASS | tl ids=['galaa_entries']; controlled ways=['24749354', '28856741', '30595171', '34888545', '50219740']; tl nodes=['sig_E', 'sig_M', 'sig_W', 'sig_C', 'sig_N'] |
| 2 | No signal on ring, tunnel, El-Nil, U-turn, exits | edges with a tl link or ending at a tl node | PASS | {} |
| 3 | 2 green phases; P1/P2 as agreed; W,M never together; Y 3 s + AR 2 s; green 24 (6/24) | phase states read per link index of each entry | PASS | 24s GGGGGGrrrGGGGGG | 3s GGGGGGrrrGGGyyy | 2s GGGGGGrrrGGGrrr | 24s GGGGGGGGGGGGrrr | 3s GGGGGGyyyGGGrrr | 2s GGGGGGrrrGGGrrr; min/max in tll={('6', '24')} (static net drops them) |
| 4 | Bridge-in stop line before the crossing with Corniche-out (638353681) | walk downstream from sig_E | PASS | sig_E -> 638353681 = 2.8 m; straight line to nearest ring junction = 28.9 m |
| 5 | Ring: no signals, marked roundabout, one-way counter-clockwise | roundabout element; follow ring edges; signed area of the loop (x east, y north) | PASS | edges=4 closed loop=True signed area=2003 m² (CCW); ring edge lengths=[27.2, 28.1, 39.9, 45.9] |
| 6 | El-Nil never enters the ring; only reaches Bridge-out | shortest paths from El-Nil to every ring edge and exit | PASS | reaches ['Bridge out']; merges at 7924984494 |
| 7 | CdG U-turn from CdG-in to CdG-out, no signal | U-turn edge's from/to node neighbours | PASS | 523721001 6788354468 -> 6788354462, 22.3 m |
| 8 | Tunnel exists, grade-separated, no signal | tunnel edges' end nodes vs ring/approach nodes | PASS | [('50219743', 550.7), ('724041960', 551.0)]; shared with ring=[]; shared with approaches=[] |
| 9 | Lotfy Hassouna (285588474) absent | edge ids by OSM way | PASS |  |
| 10 | Every edge has 3 lanes | lane count of all edges | PASS | all 28 edges = 3 |
| 11 | Exits: Tahrir, Bridge, Corniche, CdG, Sad El-Aali out | edges with no successors | PASS | missing=[]; all sinks=['24749403', '28856290', '50219737', '50219743', '50219745', '50219749', '724041960'] |
| 12 | Each entry reaches every exit; no U-turns except the CdG U-turn | shortest paths; connections with dir='t' | PASS | {'W': 5, 'M': 5, 'N': 5, 'E': 5, 'C': 5}; turnaround connections=none |
| 13 | Bridge and tunnel edges follow the OSM oneway direction | edge vector · nearest OSM segment vector > 0 | PASS | {'24749354': True, '24749354_stop': True, '33804465#3': True, '50219749#0': True, '50219749#2': True, '50219743': True, '724041960': True} |
| 14 | Edge names match the labels in network_design.png | edge name vs label table | PASS | all match |
| 15 | sumo loads the network | sumo -n ... --end 1 | PASS | exit 0 |

15/15 PASS
