"""Check Ali's conditions directly in the built network (sumolib only). Prints a table: condition | how checked | PASS/FAIL | detail."""
import os
SUMO_TOOLS = os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools")
import sys, re, math, subprocess, itertools, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding="utf-8"); sys.path.append(r"C:\Program Files (x86)\SUMO\tools")
import sumolib
HERE = os.path.dirname(os.path.abspath(__file__))
NET = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "galaa.net.xml")
OSM = os.environ.get("GALAA_OSM") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "raw", "galaa-cartography.osm")
net = sumolib.net.readNet(NET, withPrograms=True, withInternal=False)
def way(e): return re.sub(r'#\d+$', '', e.getID().split("_")[0])
E = net.getEdges(); byway = {}
for e in E: byway.setdefault(way(e), []).append(e)
rows = []
def row(n, cond, how, ok, detail=""): rows.append((n, cond, how, ok, detail))

ENTRY = {"W": "30595171", "M": "28856741", "N": "50219740", "E": "24749354", "C": "34888545"}
EXIT = {"Tahrir out": "24749403", "Bridge out": "50219749", "Corniche out": "50219745", "CdG out": "50219737", "Sad El-Aali out": "28856290"}
RING, ELNIL, UTURN, LOTFY = "24749394", "153834046", "523721001", "285588474"
TUNNEL = ["50219743", "724041960"]
ring_edges = byway.get(RING, [])
ring_nodes = {x for e in ring_edges for x in (e.getFromNode(), e.getToNode())}
tls = net.getTrafficLights(); tl = tls[0] if tls else None
ctrl = {}
for i_lane, o_lane, idx in (tl.getConnections() if tl else []): ctrl.setdefault(i_lane.getEdge(), set()).add(idx)
tl_nodes = [n for n in net.getNodes() if n.getType().startswith("traffic_light")]
def has_tl(e): return any(c.getTLSID() for out in e.getOutgoing().values() for c in out)
def signalled(edges): return [e.getID() for e in edges if has_tl(e) or e.getToNode().getType().startswith("traffic_light")]

# 1
cw = sorted(way(e) for e in ctrl)
row(1, "Exactly 5 signalled entries in ONE traffic light", "TLS list; incoming edges of its links mapped to OSM way",
    len(tls) == 1 and sorted(cw) == sorted(ENTRY.values()) and len(tl_nodes) == 5,
    f"tl ids={[t.getID() for t in tls]}; controlled ways={cw}; tl nodes={[n.getID() for n in tl_nodes]}")
# 2
bad = {"ring": signalled(ring_edges), "tunnel": signalled([e for w in TUNNEL for e in byway.get(w, [])]),
       "El-Nil": signalled(byway.get(ELNIL, [])), "U-turn": signalled(byway.get(UTURN, [])),
       "exits": signalled([e for w in EXIT.values() for e in byway.get(w, [])])}
bad["ring nodes"] = [n.getID() for n in ring_nodes if n.getType().startswith("traffic_light")]
row(2, "No signal on ring, tunnel, El-Nil, U-turn, exits", "edges with a tl link or ending at a tl node", not any(bad.values()), str({k: v for k, v in bad.items() if v}) or "none")
# 3
prog = list(tl.getPrograms().values())[0]; ph = prog.getPhases()
idx = {c: sorted(i for e, s in ctrl.items() if way(e) == w for i in s) for c, w in ENTRY.items()}
def G(s, c): return all(s[i] in "Gg" for i in idx[c])
def R(s, c): return all(s[i] == "r" for i in idx[c])
gp = [p for p in ph if "y" not in p.state and (G(p.state, "W") or G(p.state, "M"))]
p1 = [p for p in gp if G(p.state, "W") and R(p.state, "M") and all(G(p.state, c) for c in "ENC")]
p2 = [p for p in gp if G(p.state, "M") and R(p.state, "W") and all(G(p.state, c) for c in "ENC")]
never = not any(G(p.state, "W") and G(p.state, "M") for p in ph)
seq = [(p.state, p.duration) for p in ph]; trans_ok = True
for k, (s, d) in enumerate(seq):
    if s in (p1[0].state if p1 else "", p2[0].state if p2 else ""):
        stop = "W" if p1 and s == p1[0].state else "M"
        y, a = seq[(k + 1) % len(seq)], seq[(k + 2) % len(seq)]
        trans_ok &= all(y[0][i] == "y" for i in idx[stop]) and y[1] == 3 and R(a[0], stop) and a[1] == 2 and all(G(y[0], c) and G(a[0], c) for c in "ENC")
dur_ok = all(p.duration == 24 for p in gp)
tll = ET.parse(os.path.join(HERE, "galaa.tll.xml")).getroot(); md = {(x.get("minDur"), x.get("maxDur")) for x in tll.iter("phase") if x.get("minDur")}
row(3, "2 green phases; P1/P2 as agreed; W,M never together; Y 3 s + AR 2 s; green 24 (6/24)", "phase states read per link index of each entry",
    len(gp) == 2 and len(p1) == 1 and len(p2) == 1 and never and trans_ok and dur_ok and md == {("6", "24")},
    " | ".join(f"{p.duration}s {p.state}" for p in ph) + f"; min/max in tll={md} (static net drops them)")
# 4
sigE = next(n for n in tl_nodes if any(way(e) == ENTRY["E"] for e in n.getIncoming()))
cross = net.getNode("638353681"); d, n = 0.0, sigE
while n is not cross and len(n.getOutgoing()) == 1 and n not in ring_nodes:
    d += n.getOutgoing()[0].getLength(); n = n.getOutgoing()[0].getToNode()
row(4, "Bridge-in stop line before the crossing with Corniche-out (638353681)", "walk downstream from sig_E", n is cross,
    f"sig_E -> 638353681 = {d:.1f} m; straight line to nearest ring junction = {min(math.dist(sigE.getCoord(), r.getCoord()) for r in ring_nodes):.1f} m")
# 5
rb = net.getRoundabouts(); cyc = []
start = ring_edges[0]; e = start
for _ in range(len(ring_edges) + 1):
    cyc.append(e); nxt = [o for o in e.getToNode().getOutgoing() if way(o) == RING]
    if not nxt or nxt[0] is start: break
    e = nxt[0]
pts = [p for e in cyc for p in e.getShape()]
area = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])) / 2
closed = len(cyc) == len(ring_edges) and cyc[-1].getToNode() is start.getFromNode()
row(5, "Ring: no signals, marked roundabout, one-way counter-clockwise", "roundabout element; follow ring edges; signed area of the loop (x east, y north)",
    not bad["ring"] and not bad["ring nodes"] and len(rb) == 1 and set(rb[0].getEdges()) == {e.getID() for e in ring_edges} and closed and area > 0,
    f"edges={len(ring_edges)} closed loop={closed} signed area={area:.0f} m² ({'CCW' if area > 0 else 'CW'}); ring edge lengths={sorted(round(e.getLength(), 1) for e in ring_edges)}")
# 6
el = byway[ELNIL][0]
reach = [k for k, w in EXIT.items() if any(net.getShortestPath(el, x)[0] for x in byway[w] if not x.getOutgoing())]
row(6, "El-Nil never enters the ring; only reaches Bridge-out", "shortest paths from El-Nil to every ring edge and exit",
    not any(net.getShortestPath(el, r)[0] for r in ring_edges) and reach == ["Bridge out"], f"reaches {reach}; merges at {el.getToNode().getID()}")
# 7
ut = byway.get(UTURN, [None])[0]
row(7, "CdG U-turn from CdG-in to CdG-out, no signal", "U-turn edge's from/to node neighbours",
    ut is not None and any(way(i) == ENTRY["C"] for i in ut.getFromNode().getIncoming()) and any(way(o) == EXIT["CdG out"] for o in ut.getToNode().getOutgoing()) and not bad["U-turn"],
    f"{ut.getID()} {ut.getFromNode().getID()} -> {ut.getToNode().getID()}, {ut.getLength():.1f} m" if ut else "missing")
# 8
tun = [e for w in TUNNEL for e in byway.get(w, [])]
appr = {e for w in list(ENTRY.values()) + list(EXIT.values()) for e in byway.get(w, [])}
shared_ring = [e.getID() for e in tun if {e.getFromNode(), e.getToNode()} & ring_nodes]
shared_appr = [(e.getID(), n.getID()) for e in tun for n in (e.getFromNode(), e.getToNode()) if any(n in (a.getFromNode(), a.getToNode()) for a in appr)]
row(8, "Tunnel exists, grade-separated, no signal", "tunnel edges' end nodes vs ring/approach nodes",
    len(tun) == 2 and not shared_ring and not shared_appr and not bad["tunnel"],
    f"{[(e.getID(), round(e.getLength(), 1)) for e in tun]}; shared with ring={shared_ring}; shared with approaches={shared_appr}")
# 9
row(9, "Lotfy Hassouna (285588474) absent", "edge ids by OSM way", LOTFY not in byway)
# 10
b10 = {e.getID(): e.getLaneNumber() for e in E if e.getLaneNumber() != 3}
row(10, "Every edge has 3 lanes", "lane count of all edges", not b10, str(b10) if b10 else f"all {len(E)} edges = 3")
# 11
sinks = {way(e): e.getID() for e in E if not e.getOutgoing()}
missing = [k for k, w in EXIT.items() if w not in sinks]
row(11, "Exits: Tahrir, Bridge, Corniche, CdG, Sad El-Aali out", "edges with no successors", not missing,
    f"missing={missing}; all sinks={sorted(sinks)}")
# 12
reach12 = {}
for c, w in ENTRY.items():
    s = next(e for e in byway[w] if not e.getIncoming())
    reach12[c] = [k for k, x in EXIT.items() if any(net.getShortestPath(s, d)[0] for d in byway[x] if not d.getOutgoing())]
turn = [(f, t) for n in ring_nodes for f in n.getIncoming() for t, cs in f.getOutgoing().items() for c in cs if c.getDirection() == "t"]
turn_all = [(f.getID(), t.getID()) for f in E for t, cs in f.getOutgoing().items() for c in cs if c.getDirection() == "t" and way(f) != UTURN]
row(12, "Each entry reaches every exit; no U-turns except the CdG U-turn", "shortest paths; connections with dir='t'",
    all(len(v) == 5 for v in reach12.values()) and not turn and not turn_all,
    f"{ {c: len(v) for c, v in reach12.items()} }; turnaround connections={turn_all or 'none'}")
# 13
osm = ET.parse(OSM).getroot()
nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in osm.findall("node")}
oways = {w.get("id"): [n.get("ref") for n in w.findall("nd")] for w in osm.findall("way")}
def osm_dir_ok(e, osm_ids):
    a, b = e.getShape()[0], e.getShape()[-1]
    v = (b[0] - a[0], b[1] - a[1]); mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    best = None
    for wid in osm_ids:
        p = [net.convertLonLat2XY(*nodes[i]) for i in oways[wid]]
        for (x1, y1), (x2, y2) in zip(p, p[1:]):
            dd = math.dist(mid, ((x1 + x2) / 2, (y1 + y2) / 2))
            if best is None or dd < best[0]: best = (dd, (x2 - x1, y2 - y1))
    return v[0] * best[1][0] + v[1] * best[1][1] > 0
groups13 = {"24749354": ["24749354", "33804465"], "33804465": ["33804465"], "50219749": ["50219749", "50219750"],
            "50219743": ["50219743", "153834054", "724041961"], "724041960": ["724041960", "153834066", "153834059"]}
res13 = {e.getID(): osm_dir_ok(e, groups13[way(e)]) for w in groups13 for e in byway.get(w, [])}
row(13, "Bridge and tunnel edges follow the OSM oneway direction", "edge vector · nearest OSM segment vector > 0", all(res13.values()), str(res13))
# 14
NAMES = {"30595171": "التحرير (داخل)", "24749403": "التحرير (خارج)", "28856741": "المساحة (داخل)",
         "50219740": "كورنيش النيل (داخل)", "50219745": "كورنيش النيل (خارج)", "24749354": "كوبري الجلاء (داخل)",
         "33804465": "كوبري الجلاء (داخل)", "50219749": "كوبري الجلاء (خارج)", "34888545": "شارل ديجول (داخل)",
         "50219737": "شارل ديجول (خارج)", "523721001": "لفة شارل ديجول", "24749394": "ميدان الجلاء",
         "28856290": "السد العالي (خارج)", "153834046": "شارع النيل (داخل)", "50219743": "نفق العجوزة", "724041960": "نفق العجوزة"}
b14 = {e.getID(): e.getName() for e in E if e.getName() != NAMES.get(way(e))}
row(14, "Edge names match the labels in network_design.png", "edge name vs label table", not b14, str(b14) if b14 else "all match")

import shutil
SUMO_BIN = shutil.which("sumo") or os.path.join(os.path.dirname(SUMO_TOOLS), "bin", "sumo")
r = subprocess.run([SUMO_BIN, "-n", NET, "--begin", "0", "--end", "1", "--no-step-log"], capture_output=True, text=True)
row(15, "sumo loads the network", "sumo -n ... --end 1", r.returncode == 0, (r.stderr or "").strip()[:150] or "exit 0")

print("| # | condition | how checked | result | detail |\n|---|---|---|---|---|")
for n, c, h, ok, d in rows: print(f"| {n} | {c} | {h} | {'PASS' if ok else 'FAIL'} | {d} |")
print(f"\n{sum(r[3] for r in rows)}/{len(rows)} PASS")
