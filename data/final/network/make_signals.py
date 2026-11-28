"""Generate signals.yaml from galaa.net.xml (3 control units A, B, C: lanes, allowed phases, timing limits) and check it against the net.
Usage: python make_signals.py [net] [out.yaml]      -> writes the file, then runs the check
       python make_signals.py --check [net] [yaml] -> only checks
The YAML uses one JSON flow value per line, which is valid YAML and needs no extra library to read."""
import os, sys, re, json
sys.stdout.reconfigure(encoding="utf-8")
sys.path.append(os.path.join(os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO"), "tools"))
import sumolib

ENTRY = {"W": ("30595171", "التحرير (داخل)", "Tahrir inbound"), "R": ("24749394", "ميدان الجلاء (قبل مدخل التحرير)", "Ring, before the Tahrir entry"),
         "N": ("50219740", "كورنيش النيل (داخل)", "Corniche El-Nil inbound"), "E": ("24749354", "كوبري الجلاء (داخل)", "Gala Bridge inbound"),
         "C": ("34888545", "شارل ديجول (داخل)", "Charles de Gaulle inbound")}
DESC = {"A": "Tahrir inbound + a signal on the ring just before the Tahrir entry (4 ring lanes). Exactly one of them is green. El-Mesaha (1 lane) is unsignalled and yields at the ring.",
        "B": "Gala Bridge + Charles de Gaulle. No conflict between them: both green, bridge only, or Charles de Gaulle only; never both red.",
        "C": "Corniche El-Nil inbound alone: green or red (metering into the ring). The Corniche in->out connector is upstream and unsignalled."}
TIMING = {"min_green_s": 6, "max_green_s": 24, "yellow_s": 3, "all_red_s": 2, "max_red_s": 72}  # Ali's values; max_red_s from config.yaml (maxRed)
def way(eid): return re.sub(r'#\d+$', '', eid.split("_")[0])

def from_net(path):
    net = sumolib.net.readNet(path, withPrograms=True)
    units = []
    for tl in sorted(net.getTrafficLights(), key=lambda t: t.getID()):
        (pid, prog), = tl.getPrograms().items()
        links = sorted(tl.getConnections(), key=lambda c: c[2])
        code_of = {idx: next(c for c, (w, _, _) in ENTRY.items() if way(i.getEdge().getID()) == w) for i, o, idx in links}
        sig = []
        for code in sorted(set(code_of.values()), key=lambda c: min(k for k in code_of if code_of[k] == c)):
            idxs = [k for k in sorted(code_of) if code_of[k] == code]
            lane_in = [next(i for i, o, k in links if k == x) for x in idxs]
            w, ar, en = ENTRY[code]
            sig.append({"code": code, "name_ar": ar, "name_en": en, "node": lane_in[0].getEdge().getToNode().getID(),
                        "approach_edge": lane_in[0].getEdge().getID(), "stop_edge": next(o for i, o, k in links if k == idxs[0]).getEdge().getID(),
                        "lanes": [l.getID() for l in lane_in], "link_indices": idxs})
        lk = []
        for i, o, k in links:
            d = next((x.getDirection() for x in i.getEdge().getConnections(o.getEdge()) if x.getFromLane() is i and x.getToLane() is o), "?")
            lk.append({"index": k, "entry": code_of[k], "from_lane": i.getID(), "to_lane": o.getID(), "dir": d})
        ph = prog.getPhases()
        def phase(i): return {"phase_index": i, "name": ph[i].name, "state": ph[i].state, "duration_s": ph[i].duration}
        greens = [i for i, p in enumerate(ph) if not p.name.count("_to_")]
        actions = [dict(phase(i), action=a, green=sorted({code_of[k] for k, ch in enumerate(ph[i].state) if ch in "Gg"})) for a, i in enumerate(greens)]
        # transition phases between consecutive actions in the program (the env can reuse the same clearance for any switch that stops the same entries)
        trans = []
        for a, i in enumerate(greens):
            j = greens[(a + 1) % len(greens)]
            between = list(range(i + 1, j if j > i else len(ph)))
            trans.append({"from_action": a, "to_action": (a + 1) % len(greens), "phases": [phase(x) for x in between]})
        # every ordered switch between actions: stopping entries get yellow 3 s then red 2 s; in A the starting entry waits (conflict), elsewhere it starts at once
        conflict = {"A": {("W", "R"), ("R", "W")}}.get(tl.getID(), set())
        def st(green, yellow=()): return "".join("G" if code_of[k] in green else "y" if code_of[k] in yellow else "r" for k in range(len(code_of)))
        switches = []
        for x in actions:
            for y in actions:
                if x is y: continue
                a, b = set(x["green"]), set(y["green"]); stop, start = a - b, b - a
                early = (a & b) | {c for c in start if not any((c, s_) in conflict for s_ in stop)}
                seq = [] if not stop else [{"state": st(early, stop), "duration_s": 3}, {"state": st(early), "duration_s": 2}]
                switches.append({"from_action": x["action"], "to_action": y["action"], "phases": seq + [{"state": y["state"], "duration_s": "hold"}]})
        units.append({"tls_id": tl.getID(), "program_id": pid, "description": DESC[tl.getID()], "signals": sig,
                      "observation_lanes": [l["from_lane"] for l in lk], "links": lk, "actions": actions, "transitions": trans, "switches": switches,
                      "phases": [phase(i) for i in range(len(ph))]})
    return net, {"schema_version": 2, "net_file": "data/final/network/galaa.net.xml", "built_with": "SUMO 1.28.0 (netconvert 1.28.0)",
                 "control_units": [u["tls_id"] for u in units], "timing": TIMING,
                 "no_signal": ["El-Mesaha 28856741", "ring 24749394 except controller A's ring signal sig_R", "tunnel 50219743/724041960", "El-Nil St 153834046", "CdG U-turn 523721001", "Corniche connector 153834018", "all exits"],
                 "units": units}

def dump(d, path):
    head = ("# signals.yaml for galaa.net.xml (member 2 -> members 3 and 4). Generated by make_signals.py from the net; do not edit by hand.\n"
            "# Three control units (A, B, C), one DQN agent each. Each unit lists its signals, lanes in fixed observation order, and actions.\n"
            "# Choosing the current action keeps it green ('hold' = until the next decision). A switch runs that unit's yellow (3 s) then red (2 s) for each entry that stops;\n"
            "# in A the other entry waits for that clearance, in B and C nothing waits. Green lasts min_green_s..max_green_s; no entry stays red over max_red_s.\n")
    with open(path, "w", encoding="utf-8") as f:
        f.write(head)
        for k, v in d.items():
            if k == "units":
                f.write("units:\n" + "".join(f"  - {json.dumps(u, ensure_ascii=False)}\n" for u in v))
            else:
                f.write(f"{k}: {json.dumps(v, ensure_ascii=False)}\n")

def load(path):
    d, key = {}, None
    for line in open(path, encoding="utf-8"):
        if not line.strip() or line.startswith("#"): continue
        if line.startswith("  - "): d[key].append(json.loads(line[4:])); continue
        k, _, v = line.partition(":"); key = k.strip(); v = v.strip(); d[key] = json.loads(v) if v else []
    return d

def check(net_path, yaml_path):
    net, want = from_net(net_path); got = load(yaml_path)
    errs = [k for k in want if want[k] != got.get(k)] + [k for k in got if k not in want]
    lanes = {l.getID() for e in net.getEdges() for l in e.getLanes()}
    for u in got.get("units", []):
        errs += [f"lane {l} not in net" for s in u["signals"] for l in s["lanes"] if l not in lanes]
        errs += [f"{u['tls_id']}: {s['node']} not controlled by it" for s in u["signals"] if net.getNode(s["node"]).getType() != "traffic_light"]
        states = {p["state"] for p in u["phases"]}
        errs += [f"{u['tls_id']} switch state {q['state']} not a phase in the net" for sw in u["switches"] for q in sw["phases"] if q["state"] not in states]
        for t in u["transitions"]:
            ds = [p["duration_s"] for p in t["phases"]]
            if ds not in ([], [3, 2]): errs.append(f"{u['tls_id']} transition {t['from_action']}->{t['to_action']} timing {ds}")
    want_green = {"A": [["W"], ["R"]], "B": [["C", "E"], ["E"], ["C"]], "C": [["N"], []]}
    for u in got.get("units", []):
        if [a["green"] for a in u["actions"]] != want_green[u["tls_id"]]: errs.append(f"{u['tls_id']} actions {[a['green'] for a in u['actions']]}")
    print("signals.yaml matches the net" if not errs else "MISMATCH: " + "; ".join(map(str, errs)))
    return not errs

if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "--check": sys.exit(0 if check(a[1], a[2]) else 1)
    net_path = a[0] if a else "galaa.net.xml"; out = a[1] if len(a) > 1 else "signals.yaml"
    dump(from_net(net_path)[1], out); sys.exit(0 if check(net_path, out) else 1)
