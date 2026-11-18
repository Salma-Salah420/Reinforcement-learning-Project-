"""Generate an offline flat basemap and 3D surface masks from the saved OSM extracts."""
import json
import math
import xml.etree.ElementTree as ET
from html import escape
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, substring, unary_union

from prepare_network import BOUNDS, ROOT, coords, project

CONTEXT_BOUNDS = (-730, -700, 790, 720)
HIGHWAYS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified',
            'residential', 'living_street', 'service', 'primary_link', 'secondary_link',
            'tertiary_link', 'trunk_link', 'motorway_link', 'pedestrian'}
STUDY = box(*BOUNDS)
CONTEXT = box(*CONTEXT_BOUNDS)


def parts(geom, kind):
    if geom.is_empty:
        return []
    if geom.geom_type == kind:
        return [geom]
    return [p for p in getattr(geom, 'geoms', []) if p.geom_type == kind and not p.is_empty]


def json_polygons(geom):
    return [{'points': coords(p.exterior.coords), 'holes': [coords(h.coords) for h in p.interiors]}
            for p in parts(geom, 'Polygon') if p.area >= .025]


def svg_path(geom):
    def ring(points):
        return 'M' + ' L'.join(f'{x:.1f},{z:.1f}' for x, z in points) + 'Z'
    return ' '.join(ring(p.exterior.coords) + ''.join(ring(h.coords) for h in p.interiors)
                    for p in parts(geom, 'Polygon'))


def svg_lines(geom):
    return ' '.join('M' + ' L'.join(f'{x:.1f},{z:.1f}' for x, z in line.coords)
                    for line in parts(geom, 'LineString'))


def generate_context():
    root = ET.parse(ROOT/'source/galaa-context.osm').getroot()
    nodes = {n.get('id'): project(float(n.get('lon')), float(n.get('lat'))) for n in root.findall('node')}
    ways = {}
    for way in root.findall('way'):
        refs = [n.get('ref') for n in way.findall('nd')]
        if len(refs) < 2 or not all(n in nodes for n in refs):
            continue
        tags = {t.get('k'):t.get('v') for t in way.findall('tag')}
        ways[way.get('id')] = (refs, [nodes[ref] for ref in refs], tags)
    bank = LineString(ways['699870991'][1]).intersection(CONTEXT)
    island = Polygon(ways['42409050'][1]).buffer(0)
    river = next(p for p in polygonize(unary_union([CONTEXT.boundary, bank])) if p.contains(Point(200, 0)))
    river = river.difference(island)
    buildings, parks, streets = [], [], []
    for refs, xy, tags in ways.values():
        if tags.get('highway') in HIGHWAYS and tags.get('tunnel') != 'yes' and int(tags.get('layer',0))>=0:
            line = LineString(xy).intersection(CONTEXT).simplify(.2)
            if not line.is_empty:
                highway=tags['highway']
                width = 7.3 if highway in ('primary','trunk') else 5.2 if highway in ('secondary','tertiary','primary_link') else 3
                streets.append((width,line))
        if len(xy) >= 4 and refs[0] == refs[-1]:
            if tags.get('building') or tags.get('building:part') or tags.get('leisure') in ('park','garden','pitch') or tags.get('landuse') in ('grass','forest'):
                shape = Polygon(xy).buffer(0).intersection(CONTEXT).simplify(.22, preserve_topology=True)
                if shape.area < 2:
                    continue
                (buildings if tags.get('building') or tags.get('building:part') else parks).append(shape)
    x,z,east,south = CONTEXT_BOUNDS
    width, height = east-x,south-z
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="{round(2048*height/width)}" viewBox="{x} {z} {width} {height}">']
    svg.append(f'<path fill="#374349" d="M{x} {z}H{east}V{south}H{x}Z"/>')
    svg.append(f'<path fill="#2d5361" fill-rule="evenodd" d="{svg_path(river)}"/>')
    for group, color in [(parks,'#3c5550'),(buildings,'#536068')]:
        svg.append(f'<path fill="{color}" fill-rule="evenodd" d="{" ".join(svg_path(p) for p in group)}"/>')
    for w in (3,5.2,7.3):
        roads = ' '.join(svg_lines(geometry) for width,geometry in streets if width == w)
        line_color = '#adb4af' if w >= 7 else '#77848a'
        svg.append(f'<path d="{roads}" fill="none" stroke="{line_color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>')
    for label, lx, lz, size, color, angle in [
        ('DOKKI',-460,-50,20,'#9dabaf',0), ('AGOUZA',-330,-513,18,'#9dabaf',0),
        ('GEZIRA',475,-55,20,'#b4bfba',0), ('NILE RIVER',166,-410,17,'#8bb3bf',76),
        ('NILE RIVER',260,454,17,'#8bb3bf',76), ('AL TAHRIR STREET',-395,77,11,'#d2d3bf',-14),
        ('OPERA',436,166,14,'#adbab6',0),
    ]:
        svg.append(f'<text x="{lx}" y="{lz}" text-anchor="middle" font-family="Arial,sans-serif" font-size="{size}" fill="{color}" letter-spacing="2.6" transform="rotate({angle} {lx} {lz})">{escape(label)}</text>')
    svg.append('</svg>')
    target = ROOT/'public/basemap'
    target.mkdir(parents=True,exist_ok=True)
    (target/'galaa-context.svg').write_text(''.join(svg),encoding='utf-8')
    print(f'Flat context: {len(streets)} roads, {len(buildings)} building footprints, {len(parks)} green areas.')


def generate_surfaces():
    data = json.loads((ROOT/'src/data/network.json').read_text(encoding='utf-8'))
    water = unary_union([Polygon(w['points']).buffer(0) for w in data['waters']])
    roads = [r for r in data['roads'] if r['layer']>=0 and r['tags'].get('cutting')!='yes']
    centerlines = [LineString(r['points']) for r in roads]
    buffers = [line.buffer(r['width']/2, cap_style=2, join_style=1) for line,r in zip(centerlines,roads)]
    asphalt = unary_union(buffers).intersection(STUDY)
    trenches = unary_union([LineString(r['points']).buffer(r['width']/2+.25,cap_style=2,join_style=2)
                            for r in data['roads'] if r['tags'].get('cutting')=='yes'])
    # Road crossings between separate ways receive a clean shared sheet of pavement.
    painted = []
    for i,(r,line) in enumerate(zip(roads,centerlines)):
        if r['tags']['highway'] not in ('primary','primary_link','secondary','tertiary') or line.length < 13:
            continue
        ring = r['tags'].get('junction')=='roundabout'
        split_zones = []
        for j, other in enumerate(buffers):
            if j == i or r['id'] == roads[j]['id'] or not buffers[i].intersects(other):
                continue
            overlap = buffers[i].intersection(other)
            if overlap.area > .55:
                split_zones.append(overlap.buffer(2.5))
        clear = unary_union(split_zones)
        lanes = r['lanes']
        for offset in [-r['width']/2+.27,r['width']/2-.27]:
            strokes = line.offset_curve(offset, join_style=1)
            usable = strokes.difference(clear).intersection(asphalt.buffer(-.08))
            painted.extend(seg.buffer(.059, cap_style=2) for seg in parts(usable,'LineString') if seg.length>.8)
        for k in range(1,lanes):
            off=-r['width']/2+r['width']/lanes*k
            strokes=line.offset_curve(off, join_style=1)
            for stroke in parts(strokes,'LineString'):
                for d in range(1 if ring else 3, math.ceil(stroke.length),8):
                    segment=substring(stroke,d,min(d+2.8,stroke.length))
                    if segment.geom_type!='LineString':
                        continue
                    usable=segment.difference(clear).intersection(asphalt.buffer(-.12))
                    painted.extend(seg.buffer(.071,cap_style=2) for seg in parts(usable,'LineString') if seg.length>.6)
    shoulder = unary_union([line.buffer(r['width']/2+1.95, cap_style=2, join_style=1)
                     for line,r in zip(centerlines,roads) if r['tags']['highway'] in ('primary','secondary','tertiary')])
    footprints = unary_union([Polygon(b['points'], b['holes']).buffer(0) for b in data['buildings']])
    parks = unary_union([Polygon(p['points']).buffer(0) for p in data['parks']])
    footways = unary_union([LineString(p['points']).buffer(.85,cap_style=2,join_style=1) for p in data['paths']])
    paving = shoulder.union(footways).difference(asphalt.buffer(.055)).difference(trenches).difference(water).difference(footprints).difference(parks).intersection(STUDY)
    shorewalk = water.buffer(4.4,join_style=1).difference(water).difference(asphalt.buffer(.25)).difference(footprints).intersection(STUDY)
    median_shapes=[]
    for outline in parts(asphalt,'Polygon'):
        for interior in outline.interiors:
            island=Polygon(interior)
            if 15 < island.area < 355 and island.centroid.distance(Point(0,0))<105 and not island.intersects(parks):
                median_shapes.append(island.buffer(-.55,join_style=1))
    banks, fences = [], []
    for w in parts(water,'Polygon'):
        # Only shore segments inside the study boundary need walls.
        for edge in parts(w.boundary.difference(STUDY.boundary.buffer(.08)), 'LineString'):
            if edge.length > 3:
                banks.append(coords(edge.coords))
                fences.extend(coords(s.coords) for s in parts(edge.difference(asphalt.buffer(.95)), 'LineString')
                              if s.length > 4)

    result = {
        'contextBounds': CONTEXT_BOUNDS,
        'land': json_polygons(STUDY.difference(water).difference(trenches)),
        'asphalt': json_polygons(asphalt),
        'markings': json_polygons(unary_union(painted)),
        'paving': json_polygons(paving),
        'banks': banks,
        'fences': fences,
        'shorewalk': json_polygons(shorewalk),
        'medians': json_polygons(unary_union(median_shapes)),
    }
    (ROOT/'src/data/world.json').write_text(json.dumps(result,separators=(',',':')),encoding='utf-8')
    print(f"3D core: {len(result['asphalt'])} asphalt surfaces, {len(result['markings'])} markings, {len(banks)} riverbank paths.")


if __name__ == '__main__':
    generate_context()
    generate_surfaces()
