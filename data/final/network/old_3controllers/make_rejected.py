"""Write data/rejected/network_rejected.csv: OSM records and netconvert items left out of galaa.net.xml, each with a reject_reason.
Usage: python make_rejected.py [stage-A netconvert log]   (run_all.sh passes A_log.txt)"""
import os, re, sys, csv, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
OSM = os.environ.get("GALAA_OSM") or os.path.join(HERE, "..", "..", "raw", "galaa-cartography.osm")
OUT = os.path.join(HERE, "..", "..", "rejected", "network_rejected.csv")
DATE = "2026-11-28"
MINOR = {"footway", "steps", "path", "pedestrian", "platform", "crossing", "elevator", "corridor", "cycleway"}

osm = ET.parse(OSM).getroot()
tags = lambda e: {t.get("k"): t.get("v") for t in e.findall("tag")}
ways = {w.get("id"): ([n.get("ref") for n in w.findall("nd")], tags(w)) for w in osm.findall("way")}
keep = {re.sub(r"#\d+$", "", l.strip().lstrip("-")) for l in open(os.path.join(HERE, "keep.txt"), encoding="utf-8") if l.strip()}
net_nodes = {n for w in keep if w in ways for n in ways[w][0]}
rows = []
def add(rid, name, typ, reason, by): rows.append(["OSM galaa-cartography.osm" if not rid.startswith("netconvert") else "netconvert 1.28.0", rid, name, typ, reason, by, DATE])

nm = lambda t: t.get("name:ar") or t.get("name") or ""
add("way/285588474", nm(ways["285588474"][1]), "way", "Removed from the design (docs/network_decisions.md)", "Ali (approved design)")
for wid, (nd, t) in sorted(ways.items(), key=lambda kv: int(kv[0])):
    h = t.get("highway")
    if not h or h in MINOR or wid in keep or wid == "285588474" or not (set(nd) & net_nodes): continue
    if t.get("access") == "private":
        add(f"way/{wid}", nm(t), f"way highway={h}", "access=private; not part of the public road network", "member 2 (OSM tag)")
    else:
        add(f"way/{wid}", nm(t), f"way highway={h}", "Touches the approved network but is not in the approved design (docs/network_design.jpeg)", "Ali (approved design)")
nodes = {n.get("id"): tags(n) for n in osm.findall("node")}
for nid in ("14333928477", "6788354466", "14333928495", "14333928476"):
    add(f"node/{nid}", nodes.get(nid, {}).get("highway", ""), "node highway=traffic_signals",
        "OSM signal tag not used; signals are the 3 approved controllers A/B/C (netconvert --tls.unset)", "Ali (approved design)")
add("netconvert/connection 24749394#5_0->28856290#0_1", "Ring -> Sad El-Aali exit lane 1", "lane connection",
    "Built 0.10 m long by netconvert (warning); removed in connections.con.xml, ring lane 0 still exits to lanes 0 and 2", "member 2")
if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
    seen = set()
    for line in open(sys.argv[1], encoding="utf-8", errors="replace"):
        m = re.search(r"pt stop '(\d+)'(?: \((.*)\)\. Thus)?", line)
        if m and m.group(1) not in seen:
            seen.add(m.group(1)); add(f"netconvert/ptstop {m.group(1)}", m.group(2) or "", "public transport stop", "Dropped by netconvert: its edge is not in the kept network", "netconvert")
        m = re.search(r"Discarding unusable type '([^']+)' \(first occurrence for edge '(\d+)'\)", line)
        if m: add(f"netconvert/way {m.group(2)}", m.group(1), "way type", "Dropped by netconvert: type not usable for road traffic", "netconvert")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f); w.writerow(["source", "record_id", "name", "type", "reject_reason", "decided_by", "date"]); w.writerows(rows)
print(f"rejected records: {len(rows)} -> {os.path.normpath(OUT)}")
