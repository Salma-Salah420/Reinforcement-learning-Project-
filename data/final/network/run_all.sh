#!/bin/sh
# Rebuild galaa.net.xml from data/raw/galaa-cartography.osm only (SUMO 1.28.0, netconvert 1.28.0).
# Stage A: OSM -> plain XML of the approved ways (keep.txt), OSM signal tags unset.
# build.py: clip to the OSM <bounds>, split the 5 entries for stop lines, 3 lanes, speeds, names from docs/network_design.png.
# Stage B: plain XML -> net; gen_tll.py writes the 2-phase program from the real link indices; final net + verify.py.
set -e
HERE=$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd))
export GALAA_OSM="$HERE/../../raw/galaa-cartography.osm"
: "${SUMO_HOME:=C:\Program Files (x86)\SUMO}"; export SUMO_HOME
command -v netconvert >/dev/null 2>&1 || PATH="$(cygpath -u "$SUMO_HOME" 2>/dev/null || echo "$SUMO_HOME")/bin:$PATH"
PY=${PYTHON:-python}
WORK=$(mktemp -d)
cd "$WORK"
netconvert --osm-files "$GALAA_OSM" --keep-edges.input-file "$HERE/keep.txt" \
  --tls.unset 14333928477,6788354466,14333928495,14333928476 \
  --geometry.remove --roundabouts.guess --no-turnarounds --output.street-names --output.original-names \
  --plain-output-prefix A -o A.net.xml 2> A_log.txt
"$PY" "$HERE/build.py"
OPTS="--roundabouts.guess --no-turnarounds --default.junctions.radius 4 --junctions.minimal-shape --output.street-names"
netconvert -n "B.nod.xml,$HERE/joins.nod.xml" -e B.edg.xml $OPTS -o B.net.xml 2> B_log.txt
"$PY" "$HERE/gen_tll.py"
cp galaa.tll.xml "$HERE/galaa.tll.xml"
netconvert -n "B.nod.xml,$HERE/joins.nod.xml" -e B.edg.xml --tllogic-files "$HERE/galaa.tll.xml" $OPTS -o "$HERE/galaa.net.xml" 2> final_log.txt
echo "netconvert warnings (final):"; cat final_log.txt
cd "$HERE"; rm -rf "$WORK"
"$PY" "$HERE/verify.py" > "$HERE/verify_report.md"
tail -1 "$HERE/verify_report.md"
