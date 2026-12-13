"""Serve a browser-rendered map and read-only traffic snapshots from headless SUMO."""
import argparse
from collections import deque
import hashlib
import math
import json
import tempfile
import threading
import time
import traceback
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from src.rl.relief import RingRelief
from src.rl.episode import trip_metrics
from src.rl.splits import load_manifest, sha256
from src.live.insights import decisions, reports
from src.live.world_geometry import surfaces
from src.agents.controllers import make_policy
from src.env.traffic_env import GalaaEnv
import traci.constants as tc
from shapely.geometry import LineString, Point
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SCENARIO = ROOT / "scenarios/galaa/03-Multi-Agent-RL"
EXPERIMENTS = {1: 900, 2: 910}
DEMANDS = ("light", "medium", "heavy")


def schedule_for(level, experiment):
    offset = EXPERIMENTS[experiment]
    row, = (r for r in load_manifest("test")
            if r["scenario"] == level and r["seed_offset"] == offset)
    route_file = ROOT / row["file"]
    if sha256(route_file) != row["sha256"]:
        raise ValueError(f"Route checksum mismatch for {level}, experiment {experiment}")
    return route_file, row["sumo_seed"]


MAX_SPEED = 200
STEP_SECONDS = .1
SNAPSHOT_SECONDS = .05
MODEL_FILES = {
    "cars": ("cars/cars.fbx", "4b57aeeff20ca86d1d656d982a1339ee507271dbff4c403b7a638822188fb085"),
    "city": ("city/city.fbx", "08dea887a6e78b7bb5d4f7ed6ed9c96e083617ef4b5d70ba653201cf61e05d68"),
    "atlas": ("textures/color_1024x1024.jpg", "c58a98b5e7184c748152365e4029a795831489cdfdfc575a7bb7ba2165e942f4"),
}
JUNCTION_NODES = {"bridge": "j11", "tahrir": "j208", "mesaha": "j234", "degaulle": "j298"}
VEHICLE_FIELDS = (tc.VAR_POSITION3D, tc.VAR_ANGLE, tc.VAR_LENGTH, tc.VAR_WIDTH, tc.VAR_TYPE, tc.VAR_LANE_ID)


# Arabic names for the street each signalised approach comes from.
APPROACH_NAMES = {
    "bridge_in": "كوبري الجلاء", "ring_351": "الحلقة قبل الكوبري",
    "tahrir_in_near": "شارع التحرير", "ring_175": "الحلقة قبل التحرير",
    "mesaha_in": "شارع المساحة",
    "degaulle_in_near": "شارع شارل ديجول", "ring_246": "الحلقة قبل شارل ديجول",
}
TUNNEL_PREFIXES = ("tun_north_covered_", "tun_south_covered_", ":portal_")


def points(element, attribute="shape"):
    """Return SUMO shape points as [x, y, z]; 2D shapes get z = 0."""
    result = []
    for p in element.get(attribute, "").split():
        values = [float(n) for n in p.split(",")]
        result.append(values[:3] if len(values) > 2 else values + [0.0])
    return result


def flat(shape):
    return [p[:2] for p in shape]


def _unit(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy) or 1.0
    return dx / n, dy / n


def approaches(net, lanes_by_id, junction_owner, clear_of=()):
    """Group signal links by the physical approach (incoming edge and stop line).

    One pole per approach on the right-hand curb, facing oncoming traffic. A head is
    added per distinct movement direction only when the approach has more than one.
    """
    groups = {}
    for link in net.findall("connection"):
        if link.get("tl") != "Galaa":
            continue
        edge = link.get("from")
        g = groups.setdefault(edge, dict(edge=edge, links=[], lanes=set(), dirs={}))
        index = int(link.get("linkIndex"))
        g["links"].append(index)
        g["lanes"].add(int(link.get("fromLane")))
        g["dirs"].setdefault(link.get("dir"), []).append(index)
    edges = {e.get("id"): e for e in net.findall("edge")}
    result = []
    for edge, g in groups.items():
        lanes = sorted(g["lanes"])
        right = lanes_by_id[f"{edge}_{lanes[0]}"]
        left = lanes_by_id[f"{edge}_{lanes[-1]}"]
        a, b = right["shape"][-2], right["shape"][-1]
        ux, uy = _unit(a, b)
        rx, ry = uy, -ux                      # right-hand normal of the travel direction
        # Prefer a spot a little past the stop line (visible to a stopped driver); step back
        # and outward until the pole is clear of every lane, internal turns and exits included.
        pole, side = None, "right"
        for ahead in (3.0, 2.2, 1.4, .6, 0, -1, -2, -3, -4.5, -6):
            for off in (right["width"] / 2 + 1.1, right["width"] / 2 + 1.7, right["width"] / 2 + 2.4):
                cand = (b[0] + rx * off + ux * ahead, b[1] + ry * off + uy * ahead)
                if all(l.distance(Point(cand)) > 2.3 for l in clear_of):
                    pole = list(cand); break
            if pole: break
        if pole is None:                      # right curb is taken by an exit: island side instead
            side = "left"
            lb0 = left["shape"][-1]
            off = left["width"] / 2 + 1.1
            pole = [lb0[0] - rx * off + ux * .6, lb0[1] - ry * off + uy * .6]
        lb = left["shape"][-1]
        loff = left["width"] / 2
        stop = [[b[0] + rx * right["width"] / 2, b[1] + ry * right["width"] / 2],
                [lb[0] - rx * loff, lb[1] - ry * loff]]
        heads = [dict(dir=d, links=sorted(ix)) for d, ix in sorted(g["dirs"].items())]
        if len(heads) > 1 and len({tuple(h["links"]) for h in heads}) == 1:
            heads = heads[:1]
        result.append(dict(id=edge, name=APPROACH_NAMES.get(edge, edge),
                           agent=junction_owner.get(edges[edge].get("to")),
                           pole=[round(v, 2) for v in pole], side=side, heading=round(math.degrees(math.atan2(ux, uy)), 1),
                           stop=stop, links=sorted(g["links"]), heads=heads))
    return sorted(result, key=lambda r: r["links"][0])


def tunnel_data(net):
    """Open trenches (ramps), covered tubes and portal frames, all with SUMO z."""
    trenches, portals = [], []
    for edge in net.findall("edge"):
        name = edge.get("id")
        if not name.startswith("tun_") or name.endswith("_covered"):
            continue
        polys = [LineString(flat(points(l))).buffer(float(l.get("width", 3.2)) / 2 + .35, cap_style=2, join_style=2)
                 for l in edge.findall("lane")]
        shape = unary_union(polys).simplify(.05)
        trenches.append(dict(edge=name, ring=[[round(x, 2), round(y, 2)] for x, y in shape.exterior.coords]))
    for junction in net.findall("junction"):
        jid = junction.get("id")
        if jid.startswith("portal_"):
            portals.append(dict(id=jid, x=float(junction.get("x")), y=float(junction.get("y")),
                                z=float(junction.get("z", 0))))
    return dict(trenches=trenches, portals=portals)


def map_data():
    net = ET.parse(SCENARIO/"Circle.net.xml")
    lanes = []
    internal = []
    for edge in net.findall("edge"):
        name = edge.get("id")
        if edge.get("function") == "internal":
            for lane in edge.findall("lane"):
                internal.append(dict(id=lane.get("id"), shape=points(lane), width=float(lane.get("width", 3.2)),
                                     tunnel=name.startswith(":portal_")))
            continue
        for lane in edge.findall("lane"):
            lanes.append(dict(id=lane.get("id"), edge=name, shape=points(lane), width=float(lane.get("width", 3.2)),
                              index=int(lane.get("index")), count=len(edge.findall("lane")),
                              tunnel=name.endswith("_covered"),
                              ramp=name.startswith("tun_") and not name.endswith("_covered")))
    surface_edges = [e for e in net.findall("edge") if e.get("function") != "internal"]
    starts = {e.get("from") for e in surface_edges}
    ends = {e.get("to") for e in surface_edges}
    extensions = []
    for edge in surface_edges:
        incoming = edge.get("from") not in ends
        outgoing = edge.get("to") not in starts
        if not (incoming or outgoing):
            continue
        for lane in edge.findall("lane"):
            shape = flat(points(lane))
            tip, near = (shape[0], shape[1]) if incoming else (shape[-1], shape[-2])
            extensions.append(dict(tip=tip, near=near, width=float(lane.get("width", 3.2))))
    by_id = {lane["id"]: lane for lane in lanes}
    owner = {node: agent for agent, node in JUNCTION_NODES.items()}
    lane_lines = [LineString(flat(l["shape"])) for l in lanes + internal if len(l["shape"]) > 1 and not l["tunnel"]]
    scenery = []
    for poly in ET.parse(SCENARIO/"Scenery.add.xml").findall("poly"):
        scenery.append(dict(id=poly.get("id"), shape=flat(points(poly)), layer=float(poly.get("layer")),
                            color="rgb("+poly.get("color")+")"))
    junctions = [flat(points(j)) for j in net.findall("junction") if j.get("type") != "internal"
                 and not j.get("id").startswith("portal_") and points(j)]
    bounds = [float(v) for v in net.find("location").get("convBoundary").split(",")]
    return dict(bounds=bounds, extensions=extensions, lanes=lanes, internal=internal, junctions=junctions,
                polygons=sorted(scenery, key=lambda s: s["layer"]),
                approaches=approaches(net, by_id, owner, lane_lines), tunnel=tunnel_data(net),
                phases=[p.get("state") for p in net.findall("tlLogic/phase")])


class ScenarioChanged(Exception):
    pass


class Simulation:
    def __init__(self):
        self.lock=threading.Lock()
        self.paused=False
        self.speed=1
        self.scenario="medium"
        self.experiment=1
        self.results={}
        self.controller="dqn"
        self.run_id=0
        self.state={"loading":True}
        self.last_view=time.monotonic()
        self.stop=threading.Event()

    def run(self):
        try:
            models = {a:make_policy(str(ROOT/f"models/{a}/main/best")) for a in ("dqn", "sarsa")}
            while not self.stop.is_set():
                with self.lock:
                    self.run_id += 1
                    scenario, run_id, control = self.scenario, self.run_id, self.controller
                    experiment = self.experiment
                    self.state = {"loading": True}
                try:
                    self.episode(models[control.split("_")[0]], scenario, run_id, control, experiment)
                except ScenarioChanged:
                    continue
        except InterruptedError: pass
        except Exception as exc:
            traceback.print_exc()
            with self.lock: self.state={"error":str(exc)}

    def episode(self, policy, scenario, run_id, control, experiment):
        route_file, seed = schedule_for(scenario, experiment)
        with tempfile.TemporaryDirectory(prefix="galaa-live-") as folder:
            self.drive(policy, scenario, run_id, control, experiment, route_file, seed, Path(folder)/"trips.xml")

    def drive(self, policy, scenario, run_id, control, experiment, route_file, seed, tripfile):
        env=GalaaEnv(gui=False)
        try:
            obs=env.reset(seed=seed,sumo_args=["--route-files",str(route_file),
                "--tripinfo-output",str(tripfile),"--tripinfo-output.write-unfinished","true"])
            from bisect import bisect_right
            schedule = sorted(float(v.get("depart")) for v in ET.parse(route_file).findall("vehicle"))
            scheduled = len(schedule)
            rule = RingRelief() if control.endswith("_relief") else None
            progress_time = 0
            departed = 0
            arrived=0
            step = 0
            last_decisions = {}
            history = {agent: deque(maxlen=30) for agent in obs}
            def decision_step(observations):
                nonlocal step, last_decisions
                with self.lock:
                    if self.run_id != run_id:
                        raise ScenarioChanged()
                before = env.time
                requested, masks = policy.act(observations)
                actions, intervention = rule.apply(observations, requested, masks) if rule else (requested, None)
                next_obs, rewards, _, _, info = env.step(actions)
                step += 1
                last_decisions = decisions(policy, observations, masks, requested, info, rewards, before, step)
                for agent, record in last_decisions.items():
                    record["ring_override"] = requested[agent] != actions[agent]
                    record["ring"] = intervention
                    history[agent].append([env.time, record["reward"]])
                    record["reward_history"] = list(history[agent])
                return next_obs, info

            while env.time<150:
                obs,info=decision_step(obs)
                arrived+=len(info["arrived_vehicles"])
                departed+=len(info["departed_vehicles"])
                if info["arrived_vehicles"]:
                    progress_time=env.time
            conn=env.conn
            trips={}
            def track(vehicle):
                conn.vehicle.subscribe(vehicle,VEHICLE_FIELDS)
                route=conn.vehicle.getRoute(vehicle)
                trips[vehicle]=("N" if any(e.startswith("tun_north") for e in route) else
                                "S" if any(e.startswith("tun_south") for e in route) else "")
            for vehicle in conn.vehicle.getIDList(): track(vehicle)
            advance=conn.simulationStep
            def publish():
                cars = []
                for key, v in conn.vehicle.getAllSubscriptionResults().items():
                    x, y, z = v[tc.VAR_POSITION3D]
                    cars.append([key, round(x, 3), round(y, 3), round(v[tc.VAR_ANGLE], 2), v[tc.VAR_LENGTH],
                                 v[tc.VAR_WIDTH], v[tc.VAR_TYPE], v[tc.VAR_LANE_ID].startswith(TUNNEL_PREFIXES),
                                 round(z, 3), trips.get(key, ""), v[tc.VAR_LANE_ID]])
                lights = conn.trafficlight.getRedYellowGreenState("Galaa")
                state = dict(time=round(conn.simulation.getTime(), 1), active=len(cars), arrived=arrived,
                             cars=cars, scheduled=scheduled, decisions=last_decisions, lightString=lights,
                             controller=control, overrides=rule.count if rule else 0,
                             outside=max(0, bisect_right(schedule, conn.simulation.getTime())-departed),
                             pending=scheduled-departed, unfinished=departed-arrived,
                             sinceArrival=round(conn.simulation.getTime()-progress_time),
                             finished=env.done, truncated=env.done and arrived < scheduled)
                with self.lock:
                    if self.run_id != run_id:
                        raise ScenarioChanged()
                    self.state = state

            publish()
            next_snapshot = time.monotonic() + SNAPSHOT_SECONDS

            def tick():
                nonlocal arrived, next_snapshot, progress_time, departed
                while not self.stop.is_set():
                    with self.lock:
                        if self.run_id != run_id:
                            raise ScenarioChanged()
                        wait = self.paused or time.monotonic() - self.last_view > 25
                        speed = self.speed
                    if not wait:
                        break
                    self.stop.wait(.025)
                if self.stop.is_set():
                    raise InterruptedError()
                start = time.monotonic()
                advance()
                newly_departed = conn.simulation.getDepartedIDList()
                departed += len(newly_departed)
                for vehicle in newly_departed:
                    track(vehicle)
                done = conn.simulation.getArrivedIDList()
                arrived += len(done)
                if done:
                    progress_time=conn.simulation.getTime()
                for vehicle in done:
                    trips.pop(vehicle, None)
                if start >= next_snapshot or speed == 1:
                    publish()
                    next_snapshot = start + SNAPSHOT_SECONDS
                remaining = STEP_SECONDS / speed - (time.monotonic() - start)
                if remaining > 0:
                    self.stop.wait(remaining)
            conn.simulationStep=tick
            while not env.done:
                obs,_=decision_step(obs)
            # The last car can arrive between two browser snapshots at high speed.
            publish()
            env.close()
            measured = trip_metrics(route_file, tripfile, cutoff=env.time)
            with self.lock:
                if self.run_id != run_id:
                    raise ScenarioChanged()
                self.results[scenario,control,experiment] = {
                    "arrived": measured["arrived"], "scheduled": measured["scheduled"],
                    "wait": round(measured["mean_waiting_time_s"], 2),
                    "end": env.time, "runId": run_id
                }
            until = time.monotonic() + 6
            while not self.stop.wait(.1):
                with self.lock:
                    if self.run_id != run_id or (not self.paused and time.monotonic() >= until):
                        break
        finally:env.close()


class DashboardServer(ThreadingHTTPServer):
    # The 3D scene imports multiple ES modules and textures at once.
    request_queue_size = 64


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 30
    def log_message(self,*_): pass

    def do_GET(self):
        path=urlsplit(self.path).path
        if path == "/":
            data = (HERE / "cartoon.html").read_bytes()
            kind = "text/html"
        elif path == "/world" or path.startswith("/world/"):
            # The 3D world page (src/live/world/): roads from SUMO, models from the downloaded pack.
            world=(HERE/"world").resolve()
            file=(world/"index.html") if path in ("/world", "/world/") else (HERE/path.lstrip("/")).resolve()
            types={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",
                   ".fbx":"application/octet-stream",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",
                   ".tga":"image/x-tga",".txt":"text/plain"}
            if (file!=world/"index.html" and world not in file.parents) or file.suffix.lower() not in types or not file.is_file():
                self.send_error(404); return
            data=file.read_bytes(); kind=types[file.suffix.lower()]
        elif path=="/world-geometry":
            data=self.server.world
            kind="application/json"
        elif path in ("/classic", "/cartoon.css", "/panel.js", "/visuals.js", "/city.css", "/city.json", "/lalezar.ttf", "/map.js", "/district.js", "/scene3d.js", "/insights.js", "/three.min.js"):
            file=HERE/("index.html" if path=="/classic" else path[1:])
            data=file.read_bytes()
            kind = {"/classic":"text/html", "/cartoon.css":"text/css", "/city.css":"text/css", "/city.json":"application/json",
                    "/lalezar.ttf":"font/ttf"}.get(path,"text/javascript")
        elif path.startswith("/assets/"):
            file=(HERE/path.lstrip("/")).resolve()
            types={".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".json":"application/json",".ttf":"font/ttf"}
            if (HERE/"assets").resolve() not in file.parents or file.suffix not in types or not file.is_file():
                self.send_error(404); return
            data=file.read_bytes(); kind=types[file.suffix]
        elif path=="/reports":
            data=self.server.reports
            kind="application/json"
        elif path=="/geometry":
            data=self.server.geometry
            kind="application/json"
        elif path=="/state":
            sim=self.server.sim
            with sim.lock:
                sim.last_view=time.monotonic()
                state=dict(sim.state, paused=sim.paused, speed=sim.speed, scenario=sim.scenario, controller=sim.controller,
                           runId=sim.run_id, experiment=sim.experiment,
                           results={idx:sim.results.get((sim.scenario,sim.controller,idx)) for idx in EXPERIMENTS})
            data=json.dumps(state,separators=(",",":")).encode()
            kind="application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type",kind if kind.startswith(("image/","application/octet")) else kind+"; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        try:self.wfile.write(data)
        except OSError:pass

    def do_POST(self):
        if self.headers.get("Origin") not in (None,"http://"+self.headers.get("Host","")):
            self.send_error(403); return
        path=urlsplit(self.path).path
        sim=self.server.sim
        with sim.lock:
            if path=="/pause":sim.paused=True
            elif path=="/play":sim.paused=False
            elif path.startswith("/speed/"):
                value = path.removeprefix("/speed/")
                if len(value) > 3 or not value.isascii() or not value.isdecimal() or not 1 <= int(value) <= MAX_SPEED:
                    self.send_error(400, "Speed must be an integer from 1 to 200")
                    return
                sim.speed = int(value)
            elif path.startswith("/controller/"):
                requested = path.removeprefix("/controller/")
                allowed = {"dqn", "sarsa", "dqn_relief", "sarsa_relief"} if sim.scenario=="heavy" else {"dqn","sarsa"}
                if requested not in allowed:
                    self.send_error(400, "Unsupported controller for this demand")
                    return
                if sim.controller != requested:
                    sim.controller = requested
                    sim.run_id += 1
                    sim.state = {"loading": True}
            elif path.startswith("/experiment/"):
                selected = path.removeprefix("/experiment/")
                if selected not in {"1","2"}:
                    self.send_error(400, "Select Experiment 1 or Experiment 2")
                    return
                if sim.experiment != int(selected):
                    sim.experiment = int(selected)
                    sim.run_id += 1
                    sim.state = {"loading": True}
            elif path.startswith("/scenario/"):
                scenario = path.removeprefix("/scenario/")
                if scenario not in DEMANDS:
                    self.send_error(400, "Scenario must be light, medium or heavy")
                    return
                if scenario != sim.scenario:
                    sim.scenario = scenario
                    if sim.controller.endswith("_relief") and scenario != "heavy":
                        sim.controller = sim.controller.split("_")[0]
                    sim.run_id += 1
                    sim.state = {"loading": True}
            else:self.send_error(404);return
        self.send_response(204)
        self.end_headers()


def model_packs(parser, original):
    models = HERE / "world" / "models"
    present = {}
    problems = []
    for kind, (relative_path, expected_sha) in MODEL_FILES.items():
        path = models / relative_path
        present[kind] = path.is_file()
        if not original:
            continue
        if not present[kind]:
            problems.append(f"missing {relative_path}")
            continue
        sha = hashlib.sha256()
        with path.open("rb") as asset:
            for chunk in iter(lambda: asset.read(1024 * 1024), b""):
                sha.update(chunk)
        if sha.hexdigest() != expected_sha:
            problems.append(f"different file at {relative_path}")
    if problems:
        parser.error("Ali preview requires its three original local assets under "
                     f"src/live/world/models/ ({'; '.join(problems)}). See Art assets and credits in README.md.")
    return present


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8808)
    parser.add_argument("--ali-assets", action="store_true",
                        help="Require the original three local art files from Ali's 3D preview.")
    args = parser.parse_args()
    packs = model_packs(parser, args.ali_assets)
    server = DashboardServer(("127.0.0.1", args.port), Handler)
    server.geometry = json.dumps(map_data(), separators=(",", ":")).encode()
    world_data = surfaces(SCENARIO / "Circle.net.xml")
    world_data["modelPacks"] = packs
    world_data["requireOriginalArt"] = args.ali_assets
    server.world = json.dumps(world_data, separators=(",", ":")).encode()
    server.reports=json.dumps(reports(),separators=(",",":")).encode()
    server.sim=Simulation()
    threading.Thread(target=server.sim.run,daemon=True).start()
    try:server.serve_forever()
    finally:
        server.sim.stop.set()
        server.server_close()

if __name__=="__main__":main()
