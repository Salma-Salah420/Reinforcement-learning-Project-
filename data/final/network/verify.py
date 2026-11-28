"""Check the approved conditions directly in the built network (sumolib only). Table: condition | how checked | PASS/FAIL | detail.
Design: docs/network_design (3 controllers A: Tahrir+Mesaha, B: bridge+Charles de Gaulle, C: Corniche; Corniche in->out connector)."""
import os, sys, re, math, shutil, subprocess, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding="utf-8")
SUMO_TOOLS = os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools"); sys.path.append(SUMO_TOOLS)
import sumolib
HERE = os.path.dirname(os.path.abspath(__file__))
NET = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "galaa.net.xml")
OSM = os.environ.get("GALAA_OSM") or os.path.join(HERE, "..", "..", "raw", "galaa-cartography.osm")
net = sumolib.net.readNet(NET, withPrograms=True, withInternal=False)
def way(e): return re.sub(r'#\d+$', '', e.getID().split("_")[0])
E = net.getEdges(); byway = {}
for e in E: byway.setdefault(way(e), []).append(e)
rows = []
def row(n, cond, how, ok, detail=""): rows.append((n, cond, how, bool(ok), detail))

SIGNAL = {"W": "30595171", "R": "24749394", "N": "50219740", "E": "24749354", "C": "34888545"}  # R = ring signal before the Tahrir entry
ENTRY = {"W": "30595171", "M": "28856741", "N": "50219740", "E": "24749354", "C": "34888545"}  # roads entering the ring (Mesaha unsignalled)
CTRL = {"A": {"W", "R"}, "B": {"E", "C"}, "C": {"N"}}
MESAHA = "28856741"
EXIT = {"Tahrir out": "24749403", "Bridge out": "50219749", "Corniche out": "50219745", "CdG out": "50219737", "Sad El-Aali out": "28856290"}
RING, ELNIL, UTURN, LOTFY, CONN = "24749394", "153834046", "523721001", "285588474", "153834018"
TUNNEL = ["50219743", "724041960"]
ring_edges = byway.get(RING, []); ring_nodes = {x for e in ring_edges for x in (e.getFromNode(), e.getToNode())}
tls = {t.getID(): t for t in net.getTrafficLights()}
tl_nodes = [n for n in net.getNodes() if n.getType().startswith("traffic_light")]
def has_tl(e): return any(c.getTLSID() for out in e.getOutgoing().values() for c in out)
def signalled(edges): return [e.getID() for e in edges if has_tl(e) or e.getToNode().getType().startswith("traffic_light")]
ctrl_of, idx = {}, {}
for tid, t in tls.items():
    for i, o, k in t.getConnections():
        c = next(c for c, w in SIGNAL.items() if way(i.getEdge()) == w)
        ctrl_of[c] = tid; idx.setdefault(c, []).append(k)
sig = {c: next(n for n in tl_nodes if any(way(e) == w for e in n.getIncoming())) for c, w in SIGNAL.items()}

# 1 controllers
got = {tid: {c for c, t in ctrl_of.items() if t == tid} for tid in tls}
row(1, "5 signals in exactly 3 controllers A (Tahrir + ring), B (bridge + CdG), C (Corniche)", "tl ids and the entry of every controlled link",
    got == CTRL and len(tl_nodes) == 5, f"{ {k: sorted(v) for k, v in got.items()} }; nodes={sorted(n.getID() for n in tl_nodes)}")
# 2 no signal elsewhere
ring_sig = [e.getID() for e in ring_edges if e.getToNode() is sig["R"]]
bad = {"ring": [x for x in signalled(ring_edges) if x not in ring_sig] + [n.getID() for n in ring_nodes if n.getType().startswith("traffic_light") and n is not sig["R"]],
       "Mesaha": signalled(byway.get(MESAHA, [])),
       "tunnel": signalled([e for w in TUNNEL for e in byway.get(w, [])]), "El-Nil": signalled(byway.get(ELNIL, [])),
       "CdG U-turn": signalled(byway.get(UTURN, [])), "Corniche connector": signalled(byway.get(CONN, [])),
       "exits": signalled([e for w in EXIT.values() for e in byway.get(w, [])])}
row(2, "No signal on Mesaha, ring (except A's one ring signal), tunnel, El-Nil, CdG U-turn, Corniche connector, exits", "edges with a tl link or ending at a tl node", not any(bad.values()), str({k: v for k, v in bad.items() if v}) or "none")
# 3 phases per controller
def G(s, c): return all(s[i] in "Gg" for i in idx[c])
def R(s, c): return all(s[i] == "r" for i in idx[c])
detail, ok3 = [], True
for tid, t in sorted(tls.items()):
    ph = list(t.getPrograms().values())[0].getPhases()
    greens = [p for p in ph if "y" not in p.state and p.duration == 24]
    seq = [p.state for p in ph]
    yellow_ok = all(not (a[i] in "Gg" and b[i] == "r") for a, b in zip(seq, seq[1:] + seq[:1]) for i in range(len(a)))
    times = sorted({p.duration for p in ph})
    if tid == "A":
        ok = len(greens) == 2 and not any(G(p.state, "W") and G(p.state, "R") for p in ph) \
             and any(G(p.state, "W") and R(p.state, "R") for p in greens) and any(G(p.state, "R") and R(p.state, "W") for p in greens)
        # the starting approach turns green only after the stopping one is fully red
        ok &= all(not (any(b[i] in "Gg" and a[i] == "r" for i in idx[x]) and any(a[j] in "Gy" for j in idx[y])) for a, b in zip(seq, seq[1:] + seq[:1]) for x, y in (("W", "R"), ("R", "W")))
    elif tid == "B":
        sets = {(G(p.state, "E"), G(p.state, "C")) for p in greens}
        ok = sets == {(True, True), (True, False), (False, True)} and not any(R(p.state, "E") and R(p.state, "C") for p in ph)
    else:
        ok = {G(p.state, "N") for p in greens} == {True, False} and all(R(p.state, "N") for p in greens if not G(p.state, "N"))
    ok &= yellow_ok and times == [2, 3, 24]
    ok3 &= ok; detail.append(f"{tid}: " + " ".join(f"{p.duration}s:{p.state}" for p in ph))
row(3, "Phases: A = Tahrir xor ring; B = both / bridge only / CdG only, never both red; C = green / red; Y 3 s + red 2 s on the entry that stops; green 24",
    "phase states per link index of each entry", ok3, " || ".join(detail))
tll = ET.parse(os.path.join(HERE, "galaa.tll.xml")).getroot()
md = {(x.get("minDur"), x.get("maxDur")) for x in tll.iter("phase") if x.get("minDur")}
row(4, "Agent green limits min 6 / max 24 written in galaa.tll.xml", "minDur/maxDur on green phases", md == {("6", "24")}, f"{md} (static net keeps durations only; maxRed 72 s from config.yaml is for the environment)")
# 5 bridge stop line
cross = net.getNode("638353681"); d, n = 0.0, sig["E"]
while n is not cross and len(n.getOutgoing()) == 1 and n not in ring_nodes:
    d += n.getOutgoing()[0].getLength(); n = n.getOutgoing()[0].getToNode()
row(5, "Bridge-in stop line before the crossing with Corniche-out (638353681)", "walk downstream from sig_E", n is cross, f"{d:.1f} m to the crossing; {min(math.dist(sig['E'].getCoord(), r.getCoord()) for r in ring_nodes):.1f} m to the ring")
# 6 connector
conn = byway.get(CONN, [])
c_ok = len(conn) == 1 and any(way(i) == ENTRY["N"] for i in conn[0].getFromNode().getIncoming()) and any(way(o) == EXIT["Corniche out"] for o in conn[0].getToNode().getOutgoing()) \
       and not any(way(o) == ENTRY["N"] for o in conn[0].getToNode().getOutgoing())
up_of_C = False
if conn:
    d, n = 0.0, conn[0].getFromNode()
    while n is not sig["N"] and len(n.getOutgoing()) >= 1 and d < 400:
        nxt = [o for o in n.getOutgoing() if way(o) == ENTRY["N"]]
        if not nxt: break
        d += nxt[0].getLength(); n = nxt[0].getToNode()
    up_of_C = n is sig["N"]
row(6, "Corniche connector exists, one-way inbound -> outbound, upstream of signal C, no signal", "connector's from/to neighbours; walk Corniche-in from the connector to sig_N",
    c_ok and up_of_C and not bad["Corniche connector"],
    f"{conn[0].getID()} {conn[0].getLength():.1f} m, {conn[0].getLaneNumber()} lanes, {conn[0].getSpeed()*3.6:.0f} km/h; diverge -> sig_N {d:.1f} m; sig_N -> ring centre {min(math.dist(sig['N'].getCoord(), r.getCoord()) for r in ring_nodes):.1f} m" if conn else "missing")
# 7 stop lines
rin = sig["R"].getIncoming()[0]; rout = sig["R"].getOutgoing()[0]
up_exits = [o.getID() for o in rin.getFromNode().getOutgoing() if way(o) != RING]
row(7, "Stop lines: W, C, N just before the ring; ring signal R on the ring right before the Tahrir entry, after the Tahrir-out / Sad El-Aali exits",
    "distances from sig nodes; ring signal edge neighbours",
    all(5 <= min(math.dist(sig[c].getCoord(), r.getCoord()) for r in ring_nodes if r is not sig["R"]) <= 20 for c in "WCN")
    and rout.getToNode() is net.getNode("6788354420") and any(way(o) == "24749403" for o in rin.getFromNode().getOutgoing()),
    ", ".join(f"{c} {min(math.dist(sig[c].getCoord(), r.getCoord()) for r in ring_nodes if r is not sig['R']):.1f} m" for c in "WCN")
    + f"; R: {rout.getLength():.1f} m (lane length) before the Tahrir/Mesaha merge 6788354420, {rin.getLength():.1f} m after the exits {up_exits}; controls {rin.getLaneNumber()} ring lanes")
# 8 ring
rb = net.getRoundabouts(); cyc = []; start = ring_edges[0]; e = start
for _ in range(len(ring_edges) + 1):
    cyc.append(e); nxt = [o for o in e.getToNode().getOutgoing() if way(o) == RING]
    if not nxt or nxt[0] is start: break
    e = nxt[0]
pts = [p for e in cyc for p in e.getShape()]
area = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])) / 2
row(8, "Ring: only A's ring signal, marked roundabout, one-way counter-clockwise, no edge < 5 m", "roundabout element; loop signed area",
    not bad["ring"] and len(rb) == 1 and set(rb[0].getEdges()) == {e.getID() for e in ring_edges} and len(cyc) == len(ring_edges) and area > 0 and min(e.getLength() for e in ring_edges) >= 5,
    f"signed area {area:.0f} m² ({'CCW' if area > 0 else 'CW'}); edges {sorted(round(e.getLength(), 1) for e in ring_edges)}")
# 9 El-Nil
el = byway[ELNIL][0]
reach = [k for k, w in EXIT.items() if any(net.getShortestPath(el, x)[0] for x in byway[w] if not x.getOutgoing())]
row(9, "El-Nil never enters the ring; only reaches Bridge-out", "shortest paths", not any(net.getShortestPath(el, r)[0] for r in ring_edges) and reach == ["Bridge out"], f"reaches {reach}")
# 10 U-turn
ut = byway.get(UTURN, [None])[0]
row(10, "CdG U-turn inbound -> outbound, no signal", "from/to neighbours", ut is not None and any(way(i) == ENTRY["C"] for i in ut.getFromNode().getIncoming()) and any(way(o) == EXIT["CdG out"] for o in ut.getToNode().getOutgoing()) and not bad["CdG U-turn"],
    f"{ut.getID()} {ut.getLength():.1f} m" if ut else "missing")
# 11 tunnel
tun = [e for w in TUNNEL for e in byway.get(w, [])]
appr = {x for w in list(ENTRY.values()) + list(EXIT.values()) for e in byway.get(w, []) for x in (e.getFromNode(), e.getToNode())} | ring_nodes
shared = [(e.getID(), n.getID()) for e in tun for n in (e.getFromNode(), e.getToNode()) if n in appr]
row(11, "Tunnel exists, grade-separated, no signal", "tunnel end nodes vs ring/approach nodes", len(tun) == 2 and not shared and not bad["tunnel"], f"{[(e.getID(), round(e.getLength())) for e in tun]}; shared={shared or 'none'}")
row(12, "Lotfy Hassouna (285588474) absent", "edge ids by OSM way", LOTFY not in byway)
def want_lanes(e): return 1 if way(e) == MESAHA else 4 if way(e) == RING else 3
b13 = {e.getID(): e.getLaneNumber() for e in E if e.getLaneNumber() != want_lanes(e)}
row(13, "Lanes: ring 4, Mesaha 1, every other edge 3", "lane count per edge", not b13, str(b13) if b13 else f"all {len(E)} edges as expected")
sinks = {way(e) for e in E if not e.getOutgoing()}
row(14, "Exits: Tahrir, Bridge, Corniche, CdG, Sad El-Aali out", "edges with no successors", set(EXIT.values()) <= sinks, f"sinks={sorted(sinks)}")
reach15 = {c: [k for k, x in EXIT.items() if any(net.getShortestPath(next(e for e in byway[w] if not e.getIncoming()), d)[0] for d in byway[x] if not d.getOutgoing())] for c, w in ENTRY.items()}
turn = [(f.getID(), t.getID()) for f in E for t, cs in f.getOutgoing().items() for c in cs if c.getDirection() == "t" and way(f) not in (UTURN, CONN)]
row(15, "Each signalled entry reaches every exit; no U-turns except CdG U-turn and Corniche connector", "shortest paths; dir='t' connections",
    all(len(v) == 5 for v in reach15.values()) and not turn, f"{ {c: len(v) for c, v in reach15.items()} }; turnarounds={turn or 'none'}")
# 16 directions vs OSM
osm = ET.parse(OSM).getroot()
nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in osm.findall("node")}
oways = {w.get("id"): [n.get("ref") for n in w.findall("nd")] for w in osm.findall("way")}
def osm_dir_ok(e, ids):
    a, b = e.getShape()[0], e.getShape()[-1]; v = (b[0] - a[0], b[1] - a[1]); mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); best = None
    for wid in ids:
        p = [net.convertLonLat2XY(*nodes[i]) for i in oways[wid]]
        for (x1, y1), (x2, y2) in zip(p, p[1:]):
            dd = math.dist(mid, ((x1 + x2) / 2, (y1 + y2) / 2))
            if best is None or dd < best[0]: best = (dd, (x2 - x1, y2 - y1))
    return v[0] * best[1][0] + v[1] * best[1][1] > 0
groups = {"24749354": ["24749354", "33804465"], "33804465": ["33804465"], "50219749": ["50219749", "50219750"],
          "50219743": ["50219743", "153834054", "724041961"], "724041960": ["724041960", "153834066", "153834059"], CONN: [CONN]}
r16 = {e.getID(): osm_dir_ok(e, groups[way(e)]) for w in groups for e in byway.get(w, [])}
row(16, "Bridge, tunnel and connector edges follow the OSM oneway direction", "edge vector · nearest OSM segment > 0", all(r16.values()), str(r16))
NAMES = {"30595171": "التحرير (داخل)", "24749403": "التحرير (خارج)", "28856741": "المساحة (داخل)", "50219740": "كورنيش النيل (داخل)",
         "50219745": "كورنيش النيل (خارج)", "24749354": "كوبري الجلاء (داخل)", "33804465": "كوبري الجلاء (داخل)", "50219749": "كوبري الجلاء (خارج)",
         "34888545": "شارل ديجول (داخل)", "50219737": "شارل ديجول (خارج)", "523721001": "لفة شارل ديجول", "24749394": "ميدان الجلاء",
         "28856290": "السد العالي (خارج)", "153834046": "شارع النيل (داخل)", "50219743": "نفق العجوزة", "724041960": "نفق العجوزة",
         CONN: "وصلة كورنيش النيل (داخل → خارج)"}
b17 = {e.getID(): e.getName() for e in E if e.getName() != NAMES.get(way(e))}
row(17, "Edge names match the drawing labels", "name table", not b17, str(b17) if b17 else "all match")
sumo = shutil.which("sumo") or os.path.join(os.path.dirname(SUMO_TOOLS), "bin", "sumo")
r = subprocess.run([sumo, "-n", NET, "--begin", "0", "--end", "1", "--no-step-log"], capture_output=True, text=True)
row(18, "sumo loads the network", "sumo -n ... --end 1", r.returncode == 0, (r.stderr or "").strip()[:150] or "exit 0")
print("| # | condition | how checked | result | detail |\n|---|---|---|---|---|")
for n, c, h, ok, d in rows: print(f"| {n} | {c} | {h} | {'PASS' if ok else 'FAIL'} | {d} |")
print(f"\n{sum(r[3] for r in rows)}/{len(rows)} PASS")
