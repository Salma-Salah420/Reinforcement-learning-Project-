"""Write galaa.tll.xml: one static program per controller (A, B, C) from the link indices netconvert assigned in B.net.xml.
Actions (green sets) per controller and the transition rule: an entry that stops gets yellow 3 s then red 2 s;
an entry that starts waits for that clearance only when it conflicts with the stopping entry (controller A), otherwise it starts at once.
Green 24 s in the default cycle (agent limits min 6 / max 24); maxRed 72 s is enforced by the environment (config.yaml)."""
import os, sys, re
sys.stdout.reconfigure(encoding="utf-8")
sys.path.append(os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools"))
import sumolib

ENTRY = {"30595171": "W", "24749394": "R", "50219740": "N", "24749354": "E", "34888545": "C"}
LABEL = {"W": "Tahrir", "R": "Ring before the Tahrir entry", "N": "Corniche El-Nil inbound", "E": "Gala Bridge inbound", "C": "Charles de Gaulle inbound"}
# controller: (program id, conflicting pairs, default cycle of actions as (name, set of green entries))
PLAN = {
    "A": ("rl_A", {("W", "R")}, [("P_tahrir", {"W"}), ("P_ring", {"R"})]),
    "B": ("rl_B", set(), [("P_both", {"E", "C"}), ("P_bridge", {"E"}), ("P_cdg", {"C"})]),
    "C": ("rl_C", set(), [("P_green", {"N"}), ("P_red", set())]),
}
YELLOW, CLEAR, GREEN, MIN_G, MAX_G = 3, 2, 24, 6, 24

def transition(a, b, conflicts):
    """Phases between green set a and green set b."""
    stop, start = a - b, b - a
    if not stop: return []
    wait = {s for s in start if any((s, x) in conflicts or (x, s) in conflicts for x in stop)}
    early = (a & b) | (start - wait)
    return [("Y", YELLOW, early, stop), ("R", CLEAR, early, set())]

def main(net_file="B.net.xml", out="galaa.tll.xml"):
    net = sumolib.net.readNet(net_file, withPrograms=True)
    xml, report = [], []
    for tl in sorted(net.getTrafficLights(), key=lambda t: t.getID()):
        pid, conflicts, actions = PLAN[tl.getID()]
        code = {idx: ENTRY[re.sub(r'#\d+$', '', i.getEdge().getID())] for i, o, idx in tl.getConnections()}
        n = len(code)
        def st(green, yellow=()):
            return "".join("G" if code[i] in green else "y" if code[i] in yellow else "r" for i in range(n))
        phases = []
        for k, (name, g) in enumerate(actions):
            phases.append((GREEN, True, st(g), name))
            nxt_name, nxt = actions[(k + 1) % len(actions)]
            for kind, d, green, yellow in transition(g, nxt, conflicts):
                phases.append((d, False, st(green, yellow), f"{name}_to_{nxt_name}_{'yellow' if kind == 'Y' else 'clear'}"))
        groups = {}
        for i in range(n): groups.setdefault(code[i], []).append(i)
        legend = " | ".join(f"{min(v)}-{max(v)} {LABEL[c]} ({c}, sig_{c})" for c, v in sorted(groups.items(), key=lambda kv: kv[1][0]))
        mm = f' minDur="{MIN_G}" maxDur="{MAX_G}"'
        xml.append(f'    <!-- controller {tl.getID()}: linkIndex {legend} -->\n    <tlLogic id="{tl.getID()}" type="static" programID="{pid}" offset="0">\n' +
                   "".join(f'        <phase duration="{d}"{mm if g else ""} state="{s}" name="{nm}"/>\n' for d, g, s, nm in phases) +
                   "    </tlLogic>\n")
        report.append(f"controller {tl.getID()} ({pid}) linkIndex: {legend}\n" + "".join(f"  {nm:32} {d:2}s {s}\n" for d, g, s, nm in phases))
    with open(out, "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<!-- Three controllers from docs/network_design (A: Tahrir + ring before the Tahrir entry, B: bridge+Charles de Gaulle, C: Corniche), one DQN agent each.\n'
                f'     An entry that stops gets yellow {YELLOW} s then red {CLEAR} s; a conflicting entry (A only) starts after that. Green {GREEN} s here; agent limits min {MIN_G} / max {MAX_G} s; maxRed 72 s in the environment. -->\n<tlLogics>\n'
                + "".join(xml) + "</tlLogics>\n")
    print("".join(report), end="")

if __name__ == "__main__":
    main(*sys.argv[1:])
