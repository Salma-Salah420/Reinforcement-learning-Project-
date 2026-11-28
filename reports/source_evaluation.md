# Geographic evidence

OpenStreetMap supplies directed road links, intersections and building outlines. Overture fills gaps in the footprint layer. The registered aerial view guides the drawing and helps identify overhanging facades. The bank facade has a photo-based reference. Other facade details, untagged heights, lane widths and signal phases are model assumptions. [Sources and snapshot hashes](../data/raw/MANIFEST.csv).

# SUMO network (`data/final/network/galaa.net.xml`)

Built only from `data/raw/galaa-cartography.osm` and the approved design in `docs/network_decisions.md` and `docs/network_design.jpeg`, with SUMO/netconvert 1.28.0. `data/final/network/run_all.sh` rebuilds it, and `verify.py` checks every approved rule against the built net (`verify_report.md`: 18/18 pass).

From OSM: the road geometry, one-way directions, the roundabout, the Charles de Gaulle U-turn (way 523721001), the Corniche El-Nil connector (way 153834018), the Al-Agouza tunnel and the crossing of bridge-in with Corniche-out (node 638353681).

Team rules and model assumptions:
- Lanes: the ring 4, El-Mesaha 1, every other edge 3 (including the U-turn, the connector and the tunnel). OSM tags 3 lanes only on Tahrir in, Tahrir out and El-Nil Street.
- Speeds: 50 km/h on approaches, exits, bridge and tunnel; 30 km/h on the ring, the U-turn and the Corniche connector. OSM has no speed tags here.
- Three signal controllers, one RL agent each: A = Tahrir inbound + a signal on the ring just before the Tahrir entry; B = bridge inbound + Charles de Gaulle inbound; C = Corniche inbound. El-Mesaha is unsignalled. The 4 OSM signal tags inside the area are not used.
- Stop lines 12 m before the ring junction (Tahrir, Charles de Gaulle, Corniche) and 12 m before the Tahrir entry on the ring; the bridge stop line 4 m before node 638353681, about 26 m before the ring. The Corniche connector is upstream of signal C.
- Actions: A Tahrir green or ring green; B both, bridge only or Charles de Gaulle only (never both red); C green or red. Green 6 to 24 s; the approach that stops gets yellow 3 s then red 2 s; maxRed 72 s is enforced by the environment.
- Three pairs of ring nodes that OSM places 3 to 13 m apart are each joined into one junction, so that no ring edge is shorter than 5 m.
- At the Sad El-Aali exit, the link from the outer ring lane to exit lane 1 is removed (`connections.con.xml`); netconvert built it 0.10 m long.
- Lotfy Hassouna Street (way 285588474) is removed.
- The network is clipped at the OSM extract bounds (lat 30.0376 to 30.0424, lon 31.2164 to 31.2234).
- OSM layer elevation is not used. The tunnel shares no node with the ring, so it stays grade-separated without heights.
