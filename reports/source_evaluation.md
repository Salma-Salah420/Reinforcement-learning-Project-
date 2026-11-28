# Geographic evidence

OpenStreetMap supplies directed road links, intersections and building outlines. Overture fills gaps in the footprint layer. The registered aerial view guides the drawing and helps identify overhanging facades. The bank facade has a photo-based reference. Other facade details, untagged heights, lane widths and signal phases are model assumptions. [Sources and snapshot hashes](../data/raw/MANIFEST.csv).

# SUMO network (`data/final/network/galaa.net.xml`)

Built only from `data/raw/galaa-cartography.osm` and the approved design in `docs/network_decisions.md` and `docs/network_design.png`, with SUMO/netconvert 1.28.0. `data/final/network/run_all.sh` rebuilds it, and `verify.py` checks every approved rule against the built net (`verify_report.md`: 15/15 pass).

From OSM: the road geometry, one-way directions, the roundabout, the Charles de Gaulle U-turn (way 523721001), the Al-Agouza tunnel and the crossing of bridge-in with Corniche-out (node 638353681).

Team rules and model assumptions:
- 3 lanes on every edge, including the ring, the U-turn, Mesaha and the tunnel. OSM tags 3 lanes only on Tahrir in, Tahrir out and El-Nil Street.
- Speeds: 50 km/h on approaches, exits, bridge and tunnel; 30 km/h on the ring and the U-turn. OSM has no speed tags here.
- One joint signal `galaa_entries` on the 5 entries (Tahrir, Mesaha, Corniche in, bridge in, Charles de Gaulle in). The 4 OSM signal tags inside the area are not used.
- Stop lines 12 m before the ring junction; the bridge stop line 4 m before node 638353681, about 26 m before the ring.
- 2 phases: Tahrir green / Mesaha red, then Mesaha green / Tahrir red; bridge, Corniche and Charles de Gaulle green in both. Green 24 s (agent limits 6 to 24 s), yellow 3 s and all-red 2 s for the entry that stops.
- Three pairs of ring nodes that OSM places 3 to 13 m apart are each joined into one junction, so that no ring edge is shorter than 5 m.
- Lotfy Hassouna Street (way 285588474) is removed.
- The network is clipped at the OSM extract bounds (lat 30.0376 to 30.0424, lon 31.2164 to 31.2234).
- OSM layer elevation is not used. The tunnel shares no node with the ring, so it stays grade-separated without heights.
