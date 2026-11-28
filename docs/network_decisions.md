# Approved network design (member 2)

Approved by Ali on 2026-11-28. Diagram: `docs/network_design.png` (drawn from `data/raw/galaa-cartography.osm`, north is up).

## Entries (5 signals, one joint system, controlled by the RL agent)
Tahrir (W), El-Mesaha (M), Corniche El-Nil inbound (N), Gala Bridge inbound (E), Charles de Gaulle inbound (C).
The bridge signal sits about 26 m before the ring, before the crossing with Corniche outbound.

## No signals
- The roundabout ring.
- El-Nil Street (R): it does not enter the ring; it merges onto the outbound bridge.
- The Charles de Gaulle U-turn (OSM way 523721001, inbound to outbound).
- Al-Agouza tunnel (kept for realism only).

## Exits
Bridge, Tahrir, Corniche, Al-Sad Al-Aali, Charles de Gaulle.

## Removed
Lotfy Hassouna Street.

## Lanes
Every street and the ring: 3 lanes (team assumption). Only Tahrir in/out and El-Nil Street are tagged with 3 lanes in OSM; record the rest as an assumption in `reports/source_evaluation.md` and `reports/cleaning_changelog.csv`.

## Phases
2 phases. The only conflict is Tahrir with El-Mesaha. Phase 1: Tahrir, bridge, Corniche, Charles de Gaulle green, Mesaha red. Phase 2: Mesaha, bridge, Corniche, Charles de Gaulle green, Tahrir red. Member 4: the DQN action count is 2, not 4.

## Source
OSM file verified against live OpenStreetMap on 2026-11-28: all 18 network ways had the same version numbers.
