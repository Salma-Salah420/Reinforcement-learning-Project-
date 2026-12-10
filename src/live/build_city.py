"""Prepare a local scenery tile from the team's Dokki map export (build_district_map.py)."""
import argparse
import json
import xml.etree.ElementTree as ET
from pathlib import Path

from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
NET = HERE.parents[1] / "scenarios/galaa/03-Multi-Agent-RL/Circle.net.xml"


def build(source):
    net = ET.parse(NET)
    streets = []
    def points(obj):
        return [tuple(map(float, point.split(",")[:2])) for point in obj.get("shape").split()]
    for edge in net.findall("edge"):
        if edge.get("id").endswith("_covered"):
            continue
        for lane in edge.findall("lane"):
            streets.append(LineString(points(lane)).buffer(float(lane.get("width", 3.2))/2 + 1.5))
    streets += [Polygon(points(j)).buffer(1) for j in net.findall("junction") if len(points(j)) >= 3]
    reserved = unary_union(streets + [Point(0,0).buffer(38)])
    extent = box(-465,-385,465,385)
    tile = {"buildings": [], "water": [], "green": [], "streets": []}
    def coords(seq):
        return [[round(x, 1), round(y, 1)] for x, y in seq]
    for kind, bounds, rings, name in json.loads(source.read_text(encoding="utf8"))["features"]:
        if not extent.intersects(box(*bounds)):
            continue
        if kind in ("major", "street", "path"):
            geom = LineString(rings[0]).intersection(extent).difference(reserved)
            for part in getattr(geom, "geoms", [geom]):
                if part.geom_type == "LineString" and part.length > 5:
                    tile["streets"].append([kind, coords(part.coords)])
            continue
        if kind not in ("building", "water", "green"):
            continue
        geom = Polygon(rings[0], rings[1:]).buffer(0).intersection(extent)
        if kind != "water":
            geom = geom.difference(reserved)
        for part in getattr(geom, "geoms", [geom]):
            if part.geom_type != "Polygon" or part.area < 16:
                continue
            shape = coords(part.exterior.coords)
            if kind == "building":
                center = part.representative_point()
                tile["buildings"].append([shape, round(center.x,1), round(center.y,1), round(part.area)])
            else:
                tile[kind].append(shape)
    (HERE/"city.json").write_text(json.dumps(tile,separators=(",",":")),encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source",type=Path)
    build(parser.parse_args().source)
