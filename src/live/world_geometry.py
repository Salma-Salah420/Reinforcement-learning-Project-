"""Surfaces for the 3D world page, derived from the SUMO network only.

The network stays the single source of truth: asphalt is the union of the surface
lanes and junction shapes exactly as SUMO has them, sidewalks are a curb band
around that asphalt, and the roundabout's middle becomes the central garden.
Tunnel tubes are left out (they are drawn under ground from their own lanes).
"""
import xml.etree.ElementTree as ET

from shapely.geometry import LineString, Polygon, MultiPolygon, Point
from shapely.ops import unary_union

SIDEWALK = 3.2     # metres of pavement beyond the outer lane edge
SIMPLIFY = 0.08    # metres; keeps the JSON small without moving any curb visibly


def _points(element, attribute="shape"):
    return [tuple(float(n) for n in p.split(",")[:2]) for p in element.get(attribute, "").split()]


def _rings(geometry):
    """Polygons as {outer, holes} with rounded coordinates."""
    if geometry.is_empty:
        return []
    parts = geometry.geoms if isinstance(geometry, MultiPolygon) else [geometry]
    result = []
    for poly in parts:
        if poly.area < 1.0:
            continue
        poly = poly.simplify(SIMPLIFY)
        rnd = lambda seq: [[round(x, 2), round(y, 2)] for x, y in seq]
        result.append(dict(outer=rnd(poly.exterior.coords),
                           holes=[rnd(h.coords) for h in poly.interiors if Polygon(h).area > 1.0]))
    return result


def surfaces(net_path):
    net = ET.parse(net_path)
    roads = []
    for edge in net.findall("edge"):
        name = edge.get("id")
        # Covered tunnel tubes and open ramps sit below ground; portals are internal tunnel links.
        if name.endswith("_covered") or name.startswith("tun_") or name.startswith(":portal_"):
            continue
        for lane in edge.findall("lane"):
            shape = _points(lane)
            if len(shape) < 2:
                continue
            roads.append(LineString(shape).buffer(float(lane.get("width", 3.2)) / 2 + .05,
                                                  cap_style=2, join_style=2))
    for junction in net.findall("junction"):
        if junction.get("type") == "internal" or junction.get("id").startswith("portal_"):
            continue
        shape = _points(junction)
        if len(shape) >= 3:
            poly = Polygon(shape).buffer(0)
            if poly.area > .5:
                roads.append(poly)
    trenches = []
    for edge in net.findall("edge"):
        name = edge.get("id")
        if name.startswith("tun_") and not name.endswith("_covered"):
            for lane in edge.findall("lane"):
                trenches.append(LineString(_points(lane)).buffer(float(lane.get("width", 3.2)) / 2 + .8,
                                                                 cap_style=2, join_style=2))
    asphalt = unary_union(roads).buffer(.02).buffer(-.02)
    trench = unary_union(trenches) if trenches else Polygon()
    band = asphalt.buffer(SIDEWALK, join_style=2)
    sidewalks = band.difference(asphalt).difference(trench)
    # Holes inside the band: the one around the origin is the roundabout's garden.
    islands = []
    parts = band.geoms if isinstance(band, MultiPolygon) else [band]
    for poly in parts:
        for hole in poly.interiors:
            h = Polygon(hole)
            if h.contains(Point(0, 0)):
                islands.append(h)
    return dict(asphalt=_rings(asphalt), sidewalks=_rings(sidewalks),
                islands=_rings(unary_union(islands)) if islands else [],
                sidewalkWidth=SIDEWALK)
