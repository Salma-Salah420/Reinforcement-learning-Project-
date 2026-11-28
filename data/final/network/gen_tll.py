"""Write galaa.tll.xml from the link indices netconvert assigned in B.net.xml (Ali's 2-phase rule, 24/3/2 s, min 6 / max 24)."""
import os
SUMO_TOOLS = os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools")
import sys, re
sys.stdout.reconfigure(encoding="utf-8"); sys.path.append(r"C:\Program Files (x86)\SUMO\tools")
import sumolib
net = sumolib.net.readNet("B.net.xml", withPrograms=True)
tl = net.getTLS("galaa_entries")
ENTRY = {"30595171": "W", "28856741": "M", "50219740": "N", "24749354": "E", "34888545": "C"}
LABEL = {"W": "Tahrir", "M": "El-Mesaha", "N": "Corniche El-Nil inbound", "E": "Gala Bridge inbound", "C": "Charles de Gaulle inbound"}
code = {}
for i_lane, o_lane, idx in tl.getConnections():
    code[idx] = ENTRY[re.sub(r'#\d+$', '', i_lane.getEdge().getID())]
n = len(code)
def st(green, yellow=()):
    return "".join("G" if code[i] in green else "y" if code[i] in yellow else "r" for i in range(n))
ALL3 = {"E", "N", "C"}
phases = [
    (24, True, st(ALL3 | {"W"}), "P1_tahrir"),
    (3, False, st(ALL3, {"W"}), "P1_to_P2_yellow_tahrir"),
    (2, False, st(ALL3), "P1_to_P2_allred_tahrir"),
    (24, True, st(ALL3 | {"M"}), "P2_mesaha"),
    (3, False, st(ALL3, {"M"}), "P2_to_P1_yellow_mesaha"),
    (2, False, st(ALL3), "P2_to_P1_allred_mesaha"),
]
groups = {}
for i in range(n): groups.setdefault(code[i], []).append(i)
legend = " | ".join(f"{min(v)}-{max(v)} {LABEL[c]} ({c}, sig_{c})" for c, v in sorted(groups.items(), key=lambda kv: kv[1][0]))
with open("galaa.tll.xml", "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n')
    f.write(f"<!-- One joint signal for the 5 Galaa entries (docs/network_decisions.md).\n     linkIndex: {legend}\n"
            "     P1 = Tahrir green, Mesaha red; P2 = Mesaha green, Tahrir red; bridge, Corniche, CdG green in both.\n"
            "     Green 24 s (minDur 6 / maxDur 24 for the agent); yellow 3 s and all-red 2 s only for the entry that stops. -->\n<tlLogics>\n")
    f.write('    <tlLogic id="galaa_entries" type="static" programID="rl_2phase" offset="0">\n')
    for d, g, s, name in phases:
        extra = ' minDur="6" maxDur="24"' if g else ""
        f.write(f'        <phase duration="{d}"{extra} state="{s}" name="{name}"/>\n')
    f.write("    </tlLogic>\n</tlLogics>\n")
print("linkIndex:", legend)
for d, g, s, name in phases: print(f"  {name:24} {d:2}s {s}")
