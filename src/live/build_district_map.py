"""Compile the Dokki map. Renderers can use the bundled JSON without network access."""
import argparse
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET

from shapely.geometry import LineString, Polygon, box
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree

HERE = Path(__file__).resolve().parent
API = "https://api.openstreetmap.org/api/0.6/"
BBOX = "31.208,30.031,31.233,30.049"


def xy(lon, lat):
    return (float(lon) - 31.2196788) * 163710, (float(lat) - 30.03999665) * 189040


def source(file, url):
    if file:
        return ET.parse(file).getroot()
    with urllib.request.urlopen(API + url, timeout=60) as response:
        return ET.fromstring(response.read())


def read_geometry(root):
    nodes = {n.get("id"): xy(n.get("lon"), n.get("lat")) for n in root.findall("node")}
    return {w.get("id"): [nodes[n.get("ref")] for n in w.findall("nd")] for w in root.findall("way")}


def rings(rel, ways):
    def areas(role):
        lines = [LineString(ways[m.get("ref")]) for m in rel.findall("member")
                 if m.get("type") == "way" and m.get("role", "") == role and m.get("ref") in ways]
        return unary_union(list(polygonize(lines)))
    return areas("outer").difference(areas("inner"))


def build(district, river):
    ways = read_geometry(district)
    west, south, east, north = BBOX.split(",")
    extent = box(*xy(west, south), *xy(east, north))
    features = []
    buildings = []
    def emit(kind, geometry, name=""):
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        clipped = geometry.intersection(extent).simplify(.22, preserve_topology=True)
        for part in getattr(clipped, "geoms", [clipped]):
            if part.is_empty or part.geom_type not in ("LineString", "Polygon"):
                continue
            if kind == "building":
                buildings.append(part)
            paths = [part.exterior, *part.interiors] if part.geom_type == "Polygon" else [part]
            coords = [[[round(x, 1), round(y, 1)] for x, y in ring.coords] for ring in paths]
            features.append([kind, [round(v, 1) for v in part.bounds], coords, name])

    rel = river.find("relation[@id='2063663']")
    water = rings(rel, read_geometry(river))
    if not water.intersects(extent):
        raise ValueError("Missing Nile shoreline")
    emit("water", water)
    for way in district.findall("way"):
        tags = {t.get("k"): t.get("v") for t in way.findall("tag")}
        pts = ways[way.get("id")]
        closed = len(pts) >= 4 and pts[0] == pts[-1]
        name = tags.get("name:ar") or tags.get("name", "")
        if tags.get("building:part") and closed:
            emit("roof", Polygon(pts), name)
        elif closed and tags.get("amenity") == "parking":
            emit("parking", Polygon(pts))
        elif closed and (tags.get("building") or (tags.get("tourism") == "hotel" and tags.get("building:levels"))):
            emit("building", Polygon(pts), name)
        elif closed and (tags.get("leisure") in ("park", "garden", "pitch") or
                         tags.get("landuse") in ("grass", "forest", "village_green") or
                         tags.get("natural") in ("wood", "grassland", "scrub")):
            emit("green", Polygon(pts))
        elif closed and tags.get("natural") == "water":
            emit("water", Polygon(pts))
        elif tags.get("highway") and len(pts) > 1 and tags.get("tunnel") != "yes":
            road = tags["highway"]
            if road in ("construction", "proposed", "abandoned"):
                continue
            kind = "major" if road.split("_")[0] in ("primary", "secondary", "trunk", "motorway") else "street"
            if road in ("footway", "path", "steps", "pedestrian", "cycleway"):
                kind = "path"
            emit(kind, LineString(pts), name)
    for rel in district.findall("relation"):
        if any(t.get("k") == "building" for t in rel.findall("tag")):
            emit("building", rings(rel, ways))
    index = STRtree(buildings)
    extras = HERE.parents[1] / "data/raw/overture-midan-buildings.json"
    for record in json.loads(extras.read_bytes()):
        footprint = Polygon([xy(*p) for p in record["exterior"]]).buffer(0)
        if footprint.is_empty or len(index.query(footprint, predicate="intersects")):
            continue
        emit("building", footprint)
    output = dict(bounds=extent.bounds, features=features)
    (HERE / "district-map.json").write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--district-xml")
    parser.add_argument("--river-xml")
    args = parser.parse_args()
    build(source(args.district_xml, "map?bbox=" + BBOX), source(args.river_xml, "relation/2063663/full"))
