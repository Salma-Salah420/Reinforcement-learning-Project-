"""Clip, split and annotate the stage-A plain XML (A.nod.xml / A.edg.xml) into B.nod.xml / B.edg.xml for galaa.net.xml."""
import os
SUMO_TOOLS = os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools")
import sys, re, json, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding="utf-8")
sys.path.append(r"C:\Program Files (x86)\SUMO\tools")
import sumolib
from shapely.geometry import LineString, Point, box
from shapely.ops import substring

netA = sumolib.net.readNet("A.net.xml")
# Clip to the <bounds> of the OSM extract itself (data/raw/galaa-cartography.osm); no GUI frame.
from shapely.geometry import Polygon
OSM = os.environ.get("GALAA_OSM") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "raw", "galaa-cartography.osm")
bounds = next(el for ev, el in ET.iterparse(OSM, events=("start",)) if el.tag == "bounds")
S_, W_, N_, E_ = (float(bounds.get(k)) for k in ("minlat", "minlon", "maxlat", "maxlon"))
FRAME = Polygon([netA.convertLonLat2XY(lo, la) for lo, la in ((W_, S_), (E_, S_), (E_, N_), (W_, N_))])
bx = FRAME.bounds
print(f"frame = OSM <bounds> lon {W_}..{E_} lat {S_}..{N_}  -> {bx[2]-bx[0]:.0f} x {bx[3]-bx[1]:.0f} m")

nt = ET.parse("A.nod.xml"); nroot = nt.getroot()
et = ET.parse("A.edg.xml"); eroot = et.getroot()
nodes = {n.get("id"): n for n in nroot.findall("node")}
edges = {e.get("id"): e for e in eroot.findall("edge")}
for r in eroot.findall("roundabout"): eroot.remove(r)   # re-guessed by netconvert
def xy(nid): n = nodes[nid]; return (float(n.get("x")), float(n.get("y")))
def geom(e):
    s = e.get("shape")
    pts = [tuple(map(float, p.split(",")[:2])) for p in s.split()] if s else []
    if not pts or Point(pts[0]).distance(Point(xy(e.get("from")))) > .01: pts = [xy(e.get("from"))] + pts
    if Point(pts[-1]).distance(Point(xy(e.get("to")))) > .01: pts = pts + [xy(e.get("to"))]
    return pts
def setgeom(e, pts): e.set("shape", " ".join(f"{x:.2f},{y:.2f}" for x, y in pts))
way = lambda eid: re.sub(r'#\d+$', '', eid.split("_")[0])

# 1) merge chains through simple pass-through nodes (old OSM signal/stop nodes, El-Nil join)
def incoming(n): return [e for e in edges.values() if e.get("to") == n]
def outgoing(n): return [e for e in edges.values() if e.get("from") == n]
for nid in list(nodes):
    i, o = incoming(nid), outgoing(nid)
    if len(i) == 1 and len(o) == 1 and way(i[0].get("id")) != "24749394":
        a, b = i[0], o[0]
        setgeom(a, geom(a) + geom(b)[1:]); a.set("to", b.get("to"))
        eroot.remove(b); del edges[b.get("id")]; nroot.remove(nodes[nid]); del nodes[nid]
        print("merged", b.get("id"), "into", a.get("id"), "through", nid)

# 2) clip to frame
newid = 0
for eid, e in list(edges.items()):
    line = LineString(geom(e)); inside = line.intersection(FRAME)
    if inside.is_empty:
        eroot.remove(e); del edges[eid]; continue
    if inside.equals(line) or line.within(FRAME): continue
    parts = [inside] if inside.geom_type == "LineString" else list(inside.geoms)
    part = max(parts, key=lambda g: g.length)
    pts = list(part.coords)
    if line.project(Point(pts[0])) > line.project(Point(pts[-1])): pts.reverse()
    for end, attr in ((pts[0], "from"), (pts[-1], "to")):
        if Point(end).distance(Point(xy(e.get(attr)))) > .5:
            newid += 1; nid = f"edge_{eid.split('#')[0]}_{attr}"
            n = ET.SubElement(nroot, "node", id=nid, x=f"{end[0]:.2f}", y=f"{end[1]:.2f}", type="dead_end")
            nodes[nid] = n; e.set(attr, nid)
    setgeom(e, pts)
# drop nodes no longer used
used = {e.get(a) for e in edges.values() for a in ("from", "to")}
for nid in list(nodes):
    if nid not in used: nroot.remove(nodes[nid]); del nodes[nid]

# 3) signals: split each entry edge to create a stop-line node
# Controllers from docs/network_design (A, B, C): one tl id per controller, one DQN agent each.
CONTROLLER = {"W": "A", "R": "A", "E": "B", "C": "B", "N": "C"}  # R = ring signal before the Tahrir entry; Mesaha has no signal
ENTRIES = [  # code, OSM way, node the entry ends at, metres before that node, label
    ("W", "30595171", "6788354420", 12, "Tahrir"),
    ("R", "24749394", "6788354420", 12, "Ring before the Tahrir entry"),
    ("N", "50219740", "387185077", 12, "Corniche El-Nil inbound"),
    ("C", "34888545", "638353677", 12, "Charles de Gaulle inbound"),
    ("E", "24749354", "638353681", 4, "Gala Bridge inbound"),  # 4 m before the Corniche-out crossing = ~26 m before the ring
]
gate_edges = {}
for code, w, to, back, label in ENTRIES:
    e = next(x for x in edges.values() if x.get("to") == to and way(x.get("id")) == w)
    line = LineString(geom(e)); L = line.length
    if L <= back + 1: sys.exit(f"entry {code} edge {e.get('id')} too short ({L:.1f} m)")
    up = list(substring(line, 0, L - back).coords); dn = list(substring(line, L - back, L).coords)
    nid = f"sig_{code}"
    ET.SubElement(nroot, "node", id=nid, x=f"{up[-1][0]:.2f}", y=f"{up[-1][1]:.2f}", type="traffic_light", tl=CONTROLLER[code])
    nodes[nid] = nroot[-1]
    e2 = ET.SubElement(eroot, "edge", dict(e.attrib)); e2.set("id", f"{e.get('id')}_stop"); e2.set("from", nid)
    for p in e.findall("param"): e2.append(p)
    setgeom(e2, dn); edges[e2.get("id")] = e2
    e.set("to", nid); setgeom(e, up)
    gate_edges[code] = (e.get("id"), label, round(L - back, 1), back)
    print(f"signal {code} ({label}) controller {CONTROLLER[code]}: node {nid}, upstream edge {e.get('id')} {L-back:.1f} m, stop->junction {back} m")

# 4) lanes, speeds, names (team assumptions)
NAMES = {"30595171": "التحرير (داخل)", "24749403": "التحرير (خارج)", "28856741": "المساحة (داخل)",
         "50219740": "كورنيش النيل (داخل)", "50219745": "كورنيش النيل (خارج)",
         "24749354": "كوبري الجلاء (داخل)", "33804465": "كوبري الجلاء (داخل)",
         "50219749": "كوبري الجلاء (خارج)", "50219750": "كوبري الجلاء (خارج)",
         "34888545": "شارل ديجول (داخل)", "50219737": "شارل ديجول (خارج)", "523721001": "لفة شارل ديجول",
         "24749394": "ميدان الجلاء", "28856290": "السد العالي (خارج)",
         "153834046": "شارع النيل (داخل)", "50219753": "شارع النيل (داخل)",
         "50219743": "نفق العجوزة", "724041960": "نفق العجوزة",
         "153834018": "وصلة كورنيش النيل (داخل → خارج)"}
for e in edges.values():
    w = way(e.get("id"))
    e.set("numLanes", "1" if w == "28856741" else "4" if w == "24749394" else "3")  # Mesaha 1 lane, ring 4 lanes, rest 3
    e.set("speed", "8.33" if w in ("24749394", "523721001", "153834018") else "13.89")  # ring, CdG U-turn, Corniche connector: 30 km/h
    e.set("name", NAMES.get(w, e.get("name", "")))
    for l in e.findall("lane"): e.remove(l)
for n in nodes.values():
    if n.get("type") == "traffic_light" and n.get("tl") not in CONTROLLER.values(): n.set("type", "priority")
ET.indent(nt); ET.indent(et)
nt.write("B.nod.xml", encoding="UTF-8", xml_declaration=True)
et.write("B.edg.xml", encoding="UTF-8", xml_declaration=True)
json.dump(gate_edges, open("gates.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("edges", len(edges), "nodes", len(nodes))
