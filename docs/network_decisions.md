# Approved network design (member 2)

Approved by Ali on 2026-11-28 (second version). Diagram: `docs/network_design.jpeg` (drawn from `data/raw/galaa-cartography.osm`, north is up). Network: `data/final/network/galaa.net.xml`, rebuilt by `data/final/network/run_all.sh` and checked by `verify.py`.

## Controllers (3 RL agents, one per controller)
- **A**: Tahrir inbound + a signal on the ring just before the Tahrir entry (ring signal `sig_R`, 4 ring lanes, after the Tahrir-out and Sad El-Aali exits). Exactly one of them is green. Actions: `P_tahrir`, `P_ring`.
- **B**: Gala Bridge inbound + Charles de Gaulle inbound. No conflict between them. Actions: both green, bridge only, Charles de Gaulle only; never both red. The bridge stop line is before its crossing with Corniche outbound (node 638353681), about 26 m before the ring.
- **C**: Corniche El-Nil inbound alone. Actions: green, red.

## Timing
Green 6 to 24 s. An approach that stops gets 3 s yellow then 2 s red. In A the other approach waits for that clearance; in B and C it starts at once. No approach stays red longer than 72 s (`maxRed` in `config.yaml`, enforced by the environment).

## No signals
- El-Mesaha Street: 1 lane, minor road. It enters the ring at the Tahrir entry point and yields to ring traffic.
- The ring, except controller A's ring signal.
- El-Nil Street (R): it does not enter the ring; it merges onto the outbound bridge.
- The Charles de Gaulle U-turn (OSM way 523721001, inbound to outbound).
- The Corniche El-Nil connector (OSM way 153834018, inbound to outbound, upstream of signal C).
- Al-Agouza tunnel (نفق العجوزة, kept for realism only).

## Exits
Bridge, Tahrir, Corniche, Al-Sad Al-Aali, Charles de Gaulle.

## Removed
Lotfy Hassouna Street.

## Lanes
The ring has 4 lanes, El-Mesaha 1 lane, every other street 3 lanes (team assumption). Only Tahrir in/out and El-Nil Street are tagged with 3 lanes in OSM; the rest is recorded as an assumption in `reports/source_evaluation.md` and `reports/cleaning_changelog.csv`.

## Source
OSM file verified against live OpenStreetMap on 2026-11-28: all 18 network ways had the same version numbers. The Corniche connector (way 153834018) is in the same file.
