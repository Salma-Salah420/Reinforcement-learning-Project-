"""Read SUMO safety outputs and partition the scheduled demand without losing unfinished trips."""
import json
import xml.etree.ElementTree as ET
from pathlib import Path

from src.env.traffic_env import SCENARIO_DIR


def measurement_args(folder):
    return ["--statistic-output", str(folder / "statistics.xml"),
            "--collision-output", str(folder / "collisions.xml")]


def measurements(folder, route_file, tripinfo, cutoff):
    root = ET.parse(folder / "statistics.xml")
    events = [dict(r.attrib) for r in ET.parse(folder / "collisions.xml").findall("collision")]
    safety = root.find("safety")
    metrics = {key: int(safety.attrib[key]) for key in ("collisions","emergencyStops","emergencyBraking")}
    metrics.update(teleports=int(root.find("teleports").get("total")),
                   collision_events=json.dumps(events, separators=(",", ":")))
    links = {(c.get("from"), c.get("to")) for c in ET.parse(SCENARIO_DIR / "Circle.net.xml").findall("connection")
             if c.get("tl") == "Galaa"}
    routes = ET.parse(route_file)
    controlled = {}
    for route in routes.findall("route"):
        edges = route.get("edges").split()
        controlled[route.get("id")] = bool(links.intersection(zip(edges, edges[1:])))
    trips = {t.get("id"): t for t in ET.parse(tripinfo).findall("tripinfo")}
    vehicles = routes.findall("vehicle")
    for name, flag in (("direct", True), ("bypass", False)):
        selected = [v for v in vehicles if controlled[v.get("route")] == flag]
        arrived, waiting = 0, 0.
        for v in selected:
            t = trips.get(v.get("id"))
            if t is None:
                waiting += max(0., cutoff - float(v.get("depart")))
            else:
                waiting += float(t.get("waitingTime")) + float(t.get("departDelay"))
                arrived += int(not t.get("vaporized") and float(t.get("arrival")) >= 0)
        metrics[name+"_scheduled"] = len(selected)
        metrics[name+"_arrived"] = arrived
        metrics[name+"_mean_wait"] = waiting / len(selected) if selected else None
    return metrics
