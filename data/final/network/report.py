"""Counts, approach/exit lengths and the picture, all read from galaa_draft.net.xml."""
import os
SUMO_TOOLS = os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools")
import sys, re, collections
sys.stdout.reconfigure(encoding="utf-8"); sys.path.append(r"C:\Program Files (x86)\SUMO\tools")
import sumolib
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib import rcParams
rcParams["font.family"] = ["Tahoma", "Arial", "DejaVu Sans"]
net = sumolib.net.readNet(os.path.join(os.path.dirname(os.path.abspath(__file__)), "galaa.net.xml"), withPrograms=True)
def way(e): return re.sub(r'#\d+$', '', e.getID().split("_")[0])
E = net.getEdges(); J = net.getNodes()
print("edges", len(E), "junctions", len(J), dict(collections.Counter(j.getType() for j in J)),
      "connections", sum(len(c) for e in E for c in e.getOutgoing().values()),
      "tls", [t.getID() for t in net.getTrafficLights()], "roundabouts", len(net.getRoundabouts()))
ring = {e for e in E if way(e) == "24749394"}
ring_nodes = {x for e in ring for x in (e.getFromNode(), e.getToNode())}
def run(e):  # follow single-successor chain until ring/merge, summing length
    total, parts = 0.0, []
    while True:
        total += e.getLength(); parts.append(e.getID())
        n = e.getToNode()
        if n in ring_nodes or len(n.getOutgoing()) != 1: return total, parts, n
        e = n.getOutgoing()[0]
print("\nENTRIES (boundary -> ring / merge):")
for lab, w in [("Tahrir in (W)", "30595171"), ("Mesaha (M)", "28856741"), ("Corniche in (N)", "50219740"), ("Bridge in (E)", "24749354"), ("CdG in (C)", "34888545"), ("El-Nil St", "153834046")]:
    s = next(e for e in E if way(e) == w and not e.getIncoming())
    tot, parts, n = run(s)
    if w == "34888545":  # continues past the U-turn diverge
        e2 = next(o for o in n.getOutgoing() if way(o) == "34888545"); t2, p2, n = run(e2); tot += t2; parts += p2
    if w == "24749354":
        e2 = next(o for o in n.getOutgoing() if way(o) == "33804465"); t2, p2, n = run(e2); tot += t2; parts += p2
    sig = [p for p in parts if p.endswith("_stop")]
    up = sum(net.getEdge(p).getLength() for p in parts[:parts.index(sig[0])]) if sig else None
    print(f"  {lab:18} {tot:6.1f} m to {n.getID()}" + (f"  (boundary -> stop line {up:.1f} m)" if up else "") + f"  {parts}")
print("EXITS (ring -> boundary):")
for lab, w in [("Tahrir out", "24749403"), ("Bridge out", "50219749"), ("Corniche out", "50219745"), ("CdG out", "50219737"), ("Sad El-Aali out", "28856290")]:
    es = [e for e in E if way(e) == w]; print(f"  {lab:18} {sum(e.getLength() for e in es):6.1f} m  {[e.getID() for e in es]}")
for lab, w in [("Tunnel NB", "50219743"), ("Tunnel SB", "724041960"), ("CdG U-turn", "523721001")]:
    e = next(e for e in E if way(e) == w); print(f"  {lab:18} {e.getLength():6.1f} m")

fig, ax = plt.subplots(figsize=(13, 11), dpi=130)
for e in E:
    col = "#c03030" if e in ring else "#7a7aa0" if way(e) in ("50219743", "724041960") else "#e08a00" if way(e) == "153834018" else "#333"
    for l in e.getLanes():
        xs, ys = zip(*l.getShape()); ax.plot(xs, ys, color=col, lw=.8, ls="--" if col == "#7a7aa0" else "-")
    sh = e.getShape(); a, b = sh[len(sh)//2 - 1] if len(sh) > 1 else sh[0], sh[len(sh)//2]
    if e.getLength() > 40 or e in ring:
        ax.annotate("", xy=b, xytext=a, arrowprops=dict(arrowstyle="->", color=col, lw=1.2))
labelled = set()
for e in sorted(E, key=lambda e: -e.getLength()):
    if e.getName() in labelled or e.getLength() < 15: continue
    labelled.add(e.getName()); x, y = e.getShape()[len(e.getShape())//2]
    ax.text(x, y, e.getName(), fontsize=9, ha="center", va="center", bbox=dict(fc="white", ec="#999", lw=.5, alpha=.85))
CTRL_OF = {n: t.getID() for t in net.getTrafficLights() for i, o, k in t.getConnections() for n in [i.getEdge().getToNode()]}
CCOL = {"A": "#d62728", "B": "#1f77b4", "C": "#2ca02c"}
for j in J:
    if j.getType() == "traffic_light":
        c = CTRL_OF.get(j, "?")
        ax.plot(*j.getCoord(), "o", color=CCOL.get(c, "red"), ms=13, mec="white", zorder=5)
        ax.annotate(f"{c}  ({j.getID()})", j.getCoord(), xytext=(8, 6), textcoords="offset points", fontsize=10, fontweight="bold", color=CCOL.get(c, "red"), zorder=6)
        continue
        ax.plot(*j.getCoord(), "o", color="red", ms=10, mec="white", zorder=5)
        ax.annotate(j.getID(), j.getCoord(), xytext=(6, -12), textcoords="offset points", fontsize=8, color="red")
ax.set_aspect("equal"); ax.set_xlabel("x east (m)"); ax.set_ylabel("y north (m)")
ax.set_title("galaa.net.xml  |  north up  |  3 lanes everywhere  |  5 signals in 3 controllers A (red) / B (blue) / C (green)  |  red = ring, dashed = tunnel")
fig.tight_layout(); out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "network_preview.png"); fig.savefig(out); print("picture:", out)
