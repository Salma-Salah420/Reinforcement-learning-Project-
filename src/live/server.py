"""Serve a browser-rendered map and read-only traffic snapshots from headless SUMO."""
import argparse
import json
import threading
import time
import traceback
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from src.live.insights import decisions, reports
from src.agents.controllers import make_policy
from src.env.traffic_env import GalaaEnv
import traci.constants as tc

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SCENARIO = ROOT / "scenarios/galaa/03-Multi-Agent-RL"
ROUTE = ROOT / "data/splits/test/offset_900/medium.rou.xml"
LIGHTS = {"bridge": 0, "tahrir": 4, "mesaha": 8, "degaulle": 9}
VEHICLE_FIELDS = (tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_LENGTH, tc.VAR_WIDTH, tc.VAR_TYPE, tc.VAR_LANE_ID)


def points(element):
    return [[float(n) for n in p.split(",")[:2]] for p in element.get("shape","").split()]


def map_data():
    net = ET.parse(SCENARIO/"Circle.net.xml")
    lanes = []
    signals = []
    for edge in net.findall("edge"):
        name = edge.get("id")
        if edge.get("function") == "internal": continue
        for lane in edge.findall("lane"):
            lanes.append(dict(id=lane.get("id"),shape=points(lane),width=float(lane.get("width",3.2)),
                              index=int(lane.get("index")),count=len(edge.findall("lane")),tunnel=name.endswith("_covered")))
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
            shape = points(lane)
            tip, near = (shape[0], shape[1]) if incoming else (shape[-1], shape[-2])
            extensions.append(dict(tip=tip, near=near, width=float(lane.get("width",3.2))))
    by_id = {lane["id"]: lane for lane in lanes}
    for link in net.findall("connection"):
        if link.get("tl") != "Galaa": continue
        lane=by_id[link.get("from")+"_"+link.get("fromLane")]
        signals.append([int(link.get("linkIndex")),lane["shape"][-2:]])
    scenery = []
    for poly in ET.parse(SCENARIO/"Scenery.add.xml").findall("poly"):
        scenery.append(dict(id=poly.get("id"),shape=points(poly),layer=float(poly.get("layer")),
                            color="rgb("+poly.get("color")+")"))
    junctions = [points(j) for j in net.findall("junction") if j.get("type")!="internal"
                 and not j.get("id").startswith("portal_") and points(j)]
    bounds = [float(v) for v in net.find("location").get("convBoundary").split(",")]
    return dict(bounds=bounds,extensions=extensions,lanes=lanes,junctions=junctions,polygons=sorted(scenery,key=lambda s:s["layer"]),signals=signals)


class Simulation:
    def __init__(self):
        self.lock=threading.Lock()
        self.paused=False
        self.speed=1
        self.state={"loading":True}
        self.last_view=time.monotonic()
        self.stop=threading.Event()

    def run(self):
        try:
            policy=make_policy(str(ROOT/"models/dqn/main/best"))
            while not self.stop.is_set(): self.episode(policy)
        except InterruptedError: pass
        except Exception as exc:
            traceback.print_exc()
            with self.lock: self.state={"error":str(exc)}

    def episode(self,policy):
        env=GalaaEnv(gui=False)
        try:
            obs=env.reset(seed=13,sumo_args=["--route-files",str(ROUTE)])
            scheduled=len(ET.parse(ROUTE).findall("vehicle"))
            arrived=0
            step = 0
            last_decisions = {}
            def decision_step(observations):
                nonlocal step, last_decisions
                before = env.time
                actions, masks = policy.act(observations)
                next_obs, rewards, _, _, info = env.step(actions)
                step += 1
                last_decisions = decisions(policy, observations, masks, actions, info, rewards, before, step)
                return next_obs, info

            while env.time<150:
                obs,info=decision_step(obs)
                arrived+=len(info["arrived_vehicles"])
            conn=env.conn
            for vehicle in conn.vehicle.getIDList(): conn.vehicle.subscribe(vehicle,VEHICLE_FIELDS)
            advance=conn.simulationStep
            def tick():
                nonlocal arrived
                while not self.stop.is_set():
                    with self.lock:
                        wait=self.paused or time.monotonic()-self.last_view>25
                        speed=self.speed
                    if not wait: break
                    self.stop.wait(.08)
                if self.stop.is_set(): raise InterruptedError()
                start=time.monotonic()
                advance()
                for vehicle in conn.simulation.getDepartedIDList():
                    conn.vehicle.subscribe(vehicle,VEHICLE_FIELDS)
                arrived+=len(conn.simulation.getArrivedIDList())
                cars=[]
                for key,v in conn.vehicle.getAllSubscriptionResults().items():
                    x,y=v[tc.VAR_POSITION]
                    cars.append([key,round(x,3),round(y,3),round(v[tc.VAR_ANGLE],2),v[tc.VAR_LENGTH],
                                 v[tc.VAR_WIDTH],v[tc.VAR_TYPE],v[tc.VAR_LANE_ID].startswith(("tun_north_covered_", "tun_south_covered_", ":portal_"))])
                lights=conn.trafficlight.getRedYellowGreenState("Galaa")
                state=dict(time=round(conn.simulation.getTime(),1),active=len(cars),arrived=arrived,cars=cars,
                           scheduled=scheduled, decisions=last_decisions, lightString=lights,lights={a:lights[i] for a,i in LIGHTS.items()})
                with self.lock:self.state=state
                self.stop.wait(max(0,.1/speed-(time.monotonic()-start)))
            conn.simulationStep=tick
            while not env.done:
                obs,_=decision_step(obs)
        finally:env.close()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*_): pass

    def do_GET(self):
        path=urlsplit(self.path).path
        if path in ("/", "/city.css", "/city.json", "/lalezar.ttf", "/map.js", "/district.js", "/scene3d.js", "/insights.js", "/three.min.js"):
            file=HERE/("index.html" if path=="/" else path[1:])
            data=file.read_bytes()
            kind = {"/":"text/html", "/city.css":"text/css", "/city.json":"application/json",
                    "/lalezar.ttf":"font/ttf"}.get(path,"text/javascript")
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
                state=dict(sim.state,paused=sim.paused,speed=sim.speed)
            data=json.dumps(state,separators=(",",":")).encode()
            kind="application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type",kind+"; charset=utf-8")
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
            elif path in ("/speed/1","/speed/2","/speed/4"):sim.speed=int(path[-1])
            else:self.send_error(404);return
        self.send_response(204)
        self.end_headers()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8808)
    server=ThreadingHTTPServer(("127.0.0.1",parser.parse_args().port),Handler)
    server.geometry=json.dumps(map_data(),separators=(",",":")).encode()
    server.reports=json.dumps(reports(),separators=(",",":")).encode()
    server.sim=Simulation()
    threading.Thread(target=server.sim.run,daemon=True).start()
    try:server.serve_forever()
    finally:
        server.sim.stop.set()
        server.server_close()

if __name__=="__main__":main()
