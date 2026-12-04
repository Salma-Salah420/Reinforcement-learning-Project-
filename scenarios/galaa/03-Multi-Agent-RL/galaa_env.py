"""Four local signal agents for the Galaa SUMO scenario. Python 3.9+."""
from pathlib import Path
import os
import shutil
import sys
import uuid
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(p) for p in sorted((HERE / "vendor").glob("*.whl"))]
import traci
import traci.constants as tc

JUNCTIONS = {"bridge": "j11", "tahrir": "j208", "mesaha": "j234", "degaulle": "j298"}
INTERVAL = 3
MIN_GREEN = 9
HORIZON = 3600

def binary(gui):
    name = "sumo-gui" if gui else "sumo"
    if os.name == "nt":
        name += ".exe"
    candidates = []
    if os.environ.get("SUMO_HOME"):
        candidates.append(Path(os.environ["SUMO_HOME"]) / "bin" / name)
    if shutil.which(name):
        candidates.append(Path(shutil.which(name)))
    for key in ("ProgramFiles", "ProgramFiles(x86)"):
        if os.environ.get(key):
            candidates.append(Path(os.environ[key]) / "SUMO" / "bin" / name)
    candidates.append(Path.home() / ".sumo128/Lib/site-packages/sumo/bin" / name)
    for path in candidates:
        if path.is_file():
            return str(path)
    raise FileNotFoundError("Install SUMO 1.28.0 or set SUMO_HOME to the SUMO installation folder.")

class GalaaEnv:
    """One joint action every three simulated seconds. Each agent chooses phase 0 or 1."""

    def __init__(self, gui=False):
        self.gui = gui
        self.conn = None
        net = ET.parse(HERE / "Circle.net.xml")
        self.patterns = [p.attrib["state"] for p in net.findall("tlLogic/phase")]
        self.links = {agent: [] for agent in JUNCTIONS}
        self.detectors = {agent: [set(), set()] for agent in JUNCTIONS}
        edges = {e.get("id"): e for e in net.findall("edge")}
        owners = {node: agent for agent, node in JUNCTIONS.items()}
        for link in net.findall("connection"):
            if link.get("tl") != "Galaa":
                continue
            edge = link.attrib["from"]
            agent = owners[edges[edge].attrib["to"]]
            index = int(link.attrib["linkIndex"])
            self.links[agent].append(index)
            group = 0 if self.patterns[0][index].lower() == "g" else 1
            self.detectors[agent][group].add(edge + "_" + link.attrib["fromLane"])
        # The external ring link beside the bridge is only 0.20 m long.
        # Include its upstream through lanes. Keep the Nile-to-bridge lane separate.
        self.detectors["bridge"][1].update(("ring_bridge_pocket_1", "ring_bridge_pocket_2", ":j351_2_0", ":j351_4_0"))
        # Ring traffic retains priority at the permissive Mesaha entry.
        self.detectors["mesaha"][1].update(("ring_208_0", "ring_208_1"))

    def close(self):
        if self.conn is not None:
            self.conn.close()
            self.conn = None

    def reset(self, seed=23423, sumo_args=()):
        self.close()
        label = uuid.uuid4().hex
        cmd = [binary(self.gui), "-c", str(HERE / "Circle.sumocfg"), "--seed", str(seed), *sumo_args]
        if self.gui:
            cmd.extend(["--start", "--quit-on-end"])
        traci.start(cmd, label=label, doSwitch=False)
        self.conn = traci.getConnection(label)
        self.phase = dict.fromkeys(JUNCTIONS, 0)
        self.green_since = dict.fromkeys(JUNCTIONS, 0)
        self.time = 0
        self.done = False
        self.conn.trafficlight.setRedYellowGreenState("Galaa", self.patterns[0])
        for groups in self.detectors.values():
            for lane in set.union(*groups):
                self.conn.lane.subscribe(lane, (tc.LAST_STEP_VEHICLE_HALTING_NUMBER,))
        return self.observe()

    def observe(self):
        readings = self.conn.lane.getAllSubscriptionResults()
        observations = {}
        for agent, groups in self.detectors.items():
            queues = [sum(readings[lane][tc.LAST_STEP_VEHICLE_HALTING_NUMBER] for lane in group) for group in groups]
            age = self.time - self.green_since[agent]
            observations[agent] = dict(queue_0=queues[0], queue_1=queues[1], phase=self.phase[agent],
                                       green_seconds=age, can_switch=(age >= MIN_GREEN))
        return observations

    def signal_state(self, switching):
        lights = list(self.patterns[0])
        for agent, indices in self.links.items():
            program = self.patterns[1] if agent in switching else self.patterns[2 * self.phase[agent]]
            for i in indices:
                lights[i] = program[i]
        return "".join(lights)

    def step(self, actions):
        if self.conn is None or self.done:
            raise RuntimeError("Call reset() before starting a new episode.")
        if actions.keys() != JUNCTIONS.keys() or any(a not in (0, 1) for a in actions.values()):
            raise ValueError("Supply one phase (0 or 1) for each of bridge, tahrir, mesaha, degaulle.")
        switching = {a for a in JUNCTIONS if actions[a] != self.phase[a] and self.time-self.green_since[a] >= MIN_GREEN}
        if switching:
            self.conn.trafficlight.setRedYellowGreenState("Galaa", self.signal_state(switching))
        self.time += INTERVAL
        self.conn.simulationStep(float(self.time))
        for agent in switching:
            self.phase[agent] = actions[agent]
            self.green_since[agent] = self.time
        if switching:
            self.conn.trafficlight.setRedYellowGreenState("Galaa", self.signal_state(set()))
        obs = self.observe()
        reward = {agent: -(s["queue_0"] + s["queue_1"]) for agent, s in obs.items()}
        remaining = self.conn.simulation.getMinExpectedNumber()
        terminated = remaining == 0
        truncated = self.time >= HORIZON and not terminated
        self.done = terminated or truncated
        return obs, reward, terminated, truncated, {"time": self.time, "remaining": remaining}
