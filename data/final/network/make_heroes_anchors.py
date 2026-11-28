"""Draft heroes.rou.xml and map_anchors.csv from galaa.net.xml, then check them (routes valid, anchors on/near their edges).
Usage: python make_heroes_anchors.py [net]          -> write both files, run the checks
       python make_heroes_anchors.py --check [net]  -> checks only"""
import os, sys, csv, json, math, re, subprocess, shutil, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding="utf-8")
SUMO_HOME = os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO")
sys.path.append(os.path.join(SUMO_HOME, "tools"))
import sumolib
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
OSM = os.environ.get("GALAA_OSM") or os.path.join(HERE, "..", "..", "raw", "galaa-cartography.osm")
def way(eid): return re.sub(r'#\d+$', '', eid.split("_")[0])
HEROES = [("galal", "30595171", "50219749", "Galal: Tahrir inbound -> Gala Bridge outbound (team plan p.5)"),
          ("samiha", "24749354", "24749403", "Samiha: Gala Bridge inbound -> Tahrir outbound toward Dokki (team plan p.5)")]

def first_last(net, w_from, w_to):
    src = next(e for e in net.getEdges() if way(e.getID()) == w_from and not e.getIncoming())
    dst = next(e for e in net.getEdges() if way(e.getID()) == w_to and not e.getOutgoing())
    path, _ = net.getShortestPath(src, dst)
    return [e.getID() for e in path]

def write_heroes(net, path):
    with open(path, "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<!-- heroes.rou.xml for galaa.net.xml (member 2 -> member 3). Routes are explicit edge lists from the net.\n'
                '     depart="0" is a PLACEHOLDER for both heroes until member 3 fixes the demand and the heroes\' scheduled start times.\n'
                '     config.yaml heroRoutes (g: W->b, s: E->d) names the same origin/destination pairs but no depart time. -->\n<routes>\n'
                '    <vType id="hero_car" vClass="passenger"/>\n')
        for vid, a, b, note in HEROES:
            f.write(f'    <!-- {note} -->\n    <vehicle id="{vid}" type="hero_car" depart="0" departLane="best" departSpeed="max">\n'
                    f'        <route edges="{" ".join(first_last(net, a, b))}"/>\n    </vehicle>\n')
        f.write("</routes>\n")

def anchors(net):
    ring = [e for e in net.getEdges() if way(e.getID()) == "24749394"]
    poly = Polygon([p for e in ring for p in e.getLanes()[0].getShape()])
    rows = [("ring_centre", "مركز ميدان الجلاء", "Gala Square ring centre", poly.centroid.coords[0], " ".join(e.getID() for e in ring), "centroid of the outer ring lane")]
    sig = {"W": ("التحرير (داخل)", "Tahrir"), "R": ("الصينية قبل مدخل التحرير", "Ring before the Tahrir entry"), "N": ("كورنيش النيل (داخل)", "Corniche El-Nil inbound"),
           "E": ("كوبري الجلاء (داخل)", "Gala Bridge inbound"), "C": ("شارل ديجول (داخل)", "Charles de Gaulle inbound")}
    CTRL = {"W": "A", "R": "A", "E": "B", "C": "B", "N": "C"}
    for c, (ar, en) in sig.items():
        n = net.getNode(f"sig_{c}"); ap = n.getIncoming()[0].getID()
        rows.append((f"stop_{c}", f"خط وقوف {ar}", f"{en} stop line", n.getCoord(), ap, f"signal node sig_{c} (controller {CTRL[c]}), end of {ap}"))
    # tunnel portals: ends of the OSM tunnel=yes ways, averaged over the two tubes
    osm = ET.parse(OSM).getroot()
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in osm.findall("node")}
    tubes = {w.get("id"): [n.get("ref") for n in w.findall("nd")] for w in osm.findall("way") if w.get("id") in ("153834054", "153834066")}
    ends = [net.convertLonLat2XY(*nodes[nd[i]]) for nd in tubes.values() for i in (0, -1)]
    ends.sort(key=lambda p: p[1])
    south = tuple(sum(c) / 2 for c in zip(*ends[:2])); north = tuple(sum(c) / 2 for c in zip(*ends[2:]))
    rows.append(("tunnel_north", "مدخل نفق العجوزة الشمالي", "Al-Agouza tunnel north portal", north, "50219743 724041960", "mid-point of the two tubes' northern tunnel=yes ends (OSM 153834054/153834066)"))
    rows.append(("tunnel_south", "مدخل نفق العجوزة الجنوبي", "Al-Agouza tunnel south portal", south, "50219743 724041960", "mid-point of the two tubes' southern tunnel=yes ends"))
    cn = next(e for e in net.getEdges() if way(e.getID()) == "153834018")
    mid = LineString(cn.getShape()).interpolate(0.5, normalized=True).coords[0]
    rows.append(("corniche_connector", "منتصف وصلة كورنيش النيل", "Corniche El-Nil in->out connector midpoint", mid, cn.getID(), "midpoint of OSM way 153834018 (unsignalled, upstream of signal C)"))
    mm = net.getNode("6788354420"); me = next(e for e in net.getEdges() if way(e.getID()) == "28856741" and e.getToNode() is mm)
    rows.append(("mesaha_merge", "دخول المساحة على الصينية", "El-Mesaha entry onto the ring (unsignalled, merges with Tahrir)", mm.getCoord(), me.getID(), "junction 6788354420 (OSM node); El-Mesaha 1 lane, no signal"))
    m = net.getNode("7924984494")
    rows.append(("elnil_merge", "اندماج شارع النيل في الكوبري", "El-Nil St merge onto Gala Bridge outbound", m.getCoord(), "153834046#0", "junction 7924984494 (OSM node)"))
    return rows

def write_anchors(net, path):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f); w.writerow(["anchor_id", "name_ar", "name_en", "sumo_x", "sumo_y", "lon", "lat", "ui_x", "ui_y", "notes"])
        for aid, ar, en, (x, y), edge, note in anchors(net):
            lon, lat = net.convertXY2LonLat(x, y)
            w.writerow([aid, ar, en, f"{x:.2f}", f"{y:.2f}", f"{lon:.7f}", f"{lat:.7f}", "", "", f"edge {edge}; {note}; ui_x/ui_y to be filled by member 1"])

def check(net_path):
    net = sumolib.net.readNet(net_path); ok = True
    rou = ET.parse(os.path.join(HERE, "heroes.rou.xml")).getroot()
    for v in rou.findall("vehicle"):
        edges = v.find("route").get("edges").split()
        conn = all(net.getEdge(b) in net.getEdge(a).getOutgoing() for a, b in zip(edges, edges[1:]))
        want = next(h for h in HEROES if h[0] == v.get("id"))
        ends = way(edges[0]) == want[1] and way(edges[-1]) == want[2] and not net.getEdge(edges[0]).getIncoming() and not net.getEdge(edges[-1]).getOutgoing()
        print(f"{'PASS' if conn and ends else 'FAIL'} route {v.get('id')}: connected={conn}, starts/ends at network boundary on the right streets={ends}, {len(edges)} edges")
        ok &= conn and ends
    for r in csv.DictReader(open(os.path.join(HERE, "map_anchors.csv"), encoding="utf-8")):
        p = Point(float(r["sumo_x"]), float(r["sumo_y"]))
        eids = r["notes"].split(";")[0].replace("edge ", "").split()
        d = min(LineString(net.getEdge(e).getShape()).distance(p) for e in eids if e in [x.getID() for x in net.getEdges()]) if eids else None
        lon, lat = net.convertXY2LonLat(p.x, p.y)
        back = math.dist((lon, lat), (float(r["lon"]), float(r["lat"]))) < 1e-6
        if r["anchor_id"] == "ring_centre":
            ring = [e for e in net.getEdges() if way(e.getID()) == "24749394"]
            inside = Polygon([q for e in ring for q in e.getLanes()[0].getShape()]).contains(p)
            good = inside and back; detail = f"inside the ring={inside}, {d:.1f} m from ring centre-line"
        else:
            good = d is not None and d <= 6 and back; detail = f"{d:.2f} m from edge {eids}"
        print(f"{'PASS' if good else 'FAIL'} anchor {r['anchor_id']}: {detail}; lon/lat round-trip={back}")
        ok &= good
    # acceptance test (team plan p.5): empty network, both heroes complete
    sumo = shutil.which("sumo") or os.path.join(SUMO_HOME, "bin", "sumo")
    trip = os.path.join(HERE, "heroes_tripinfo.xml")
    r = subprocess.run([sumo, "-n", net_path, "-r", os.path.join(HERE, "heroes.rou.xml"), "--tripinfo-output", trip, "--no-step-log", "--end", "600"], capture_output=True, text=True)
    done = {t.get("id"): t for t in ET.parse(trip).getroot().findall("tripinfo")} if r.returncode == 0 else {}
    for vid, *_ in HEROES:
        t = done.get(vid)
        print(f"{'PASS' if t is not None else 'FAIL'} empty-network trip {vid}: " + (f"{float(t.get('routeLength')):.0f} m in {float(t.get('duration')):.0f} s, waited {float(t.get('waitingTime')):.0f} s" if t is not None else r.stderr[:200]))
        ok &= t is not None
    print("ALL PASS" if ok else "SOME CHECKS FAILED"); return ok

if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "--check": sys.exit(0 if check(a[1] if len(a) > 1 else os.path.join(HERE, "galaa.net.xml")) else 1)
    netp = a[0] if a else os.path.join(HERE, "galaa.net.xml")
    net = sumolib.net.readNet(netp)
    write_heroes(net, os.path.join(HERE, "heroes.rou.xml")); write_anchors(net, os.path.join(HERE, "map_anchors.csv"))
    sys.exit(0 if check(netp) else 1)
