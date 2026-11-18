"""Convert the preserved OSM XML to a local metric scene; no network calls."""
import json, math, pathlib, xml.etree.ElementTree as ET
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import unary_union, polygonize

ROOT = pathlib.Path(__file__).resolve().parents[1]
ORIGIN = (31.21968, 30.039998)
R = 6378137
BOUNDS = (-185, -180, 220, 190)

def project(lon, lat):
    return ((lon-ORIGIN[0])*math.pi/180*R*math.cos(math.radians(ORIGIN[1])), -(lat-ORIGIN[1])*math.pi/180*R)

def coords(sequence):
    return [[round(x,3),round(y,3)] for x,y in sequence]

def prepare():
    root=ET.parse(ROOT/'source/galaa.osm').getroot()
    nodes={n.get('id'):project(float(n.get('lon')),float(n.get('lat'))) for n in root.findall('node')}
    roads=[]; buildings=[]; parks=[]; paths=[]; signals=[]
    clip=box(*BOUNDS)
    for w in root.findall('way'):
        tags={t.get('k'):t.get('v') for t in w.findall('tag')}
        refs=[n.get('ref') for n in w.findall('nd')]
        if len(refs)<2 or not all(n in nodes for n in refs): continue
        points=[nodes[n] for n in refs]
        base={'id':w.get('id'),'name':tags.get('name:en',tags.get('name','')),'arabic':tags.get('name:ar',''),'tags':tags}
        if tags.get('highway'):
            line=LineString(points).intersection(clip)
            if line.is_empty: continue
            pieces=[line] if line.geom_type=='LineString' else list(line.geoms)
            for i,piece in enumerate(pieces):
                if piece.geom_type!='LineString' or piece.length<0.5: continue
                lane_tag=tags.get('lanes')
                lanes=int(lane_tag) if lane_tag and lane_tag.isdigit() else (2 if tags['highway'] in ['primary','primary_link'] else 1)
                width=lanes*3.3 if tags.get('oneway')=='yes' else max(lanes*3.3,6)
                item={**base,'segment':i,'points':coords(piece.coords),'nodeIds':refs,'sourcePoints':coords(points),'lanes':lanes,'lanesVerified':bool(lane_tag),'width':width,'oneway':tags.get('oneway','no'),'layer':int(tags.get('layer','0')),'length':round(piece.length,2)}
                (paths if tags['highway'] in ['footway','steps','path','pedestrian','cycleway'] else roads).append(item)
        if len(points)>=4 and refs[0]==refs[-1]:
            poly=Polygon(points)
            if not poly.is_valid: poly=poly.buffer(0)
            poly=poly.intersection(clip)
            if poly.is_empty: continue
            polys=[poly] if poly.geom_type=='Polygon' else list(poly.geoms)
            for p in polys:
                if p.geom_type!='Polygon' or p.area<3: continue
                item={**base,'points':coords(p.exterior.coords),'holes':[coords(r.coords) for r in p.interiors],'roofPoint':coords([p.representative_point().coords[0]])[0]}
                if tags.get('building') or tags.get('building:part'):
                    try: height=float(tags.get('height',str(float(tags.get('building:levels','0'))*3.2)))
                    except ValueError: height=0
                    item.update(height=height or (13+int(w.get('id'))%6*3.2),heightVerified=bool(height))
                    buildings.append(item)
                elif tags.get('landuse') in ['grass','forest'] or tags.get('leisure') in ['garden','park']:
                    parks.append(item)
    for n in root.findall('node'):
        tags={t.get('k'):t.get('v') for t in n.findall('tag')}
        if tags.get('highway') in ['traffic_signals','crossing'] and clip.contains(__import__('shapely').geometry.Point(nodes[n.get('id')])):
            signals.append({'id':n.get('id'),'point':coords([nodes[n.get('id')]])[0],'tags':tags})
    ways={w.get('id'):w for w in root.findall('way')}
    for relation in root.findall('relation'):
        tags={t.get('k'):t.get('v') for t in relation.findall('tag')}
        if not tags.get('building'): continue
        outer=[]; inner=[]
        for member in relation.findall('member'):
            way=ways.get(member.get('ref'))
            if way is None: continue
            ps=[nodes[n.get('ref')] for n in way.findall('nd')]
            if len(ps)<4: continue
            (inner if member.get('role')=='inner' else outer).append(Polygon(ps).buffer(0))
        if not outer: continue
        shape=unary_union(outer).difference(unary_union(inner)).intersection(clip)
        if shape.is_empty: continue
        for p in ([shape] if shape.geom_type=='Polygon' else shape.geoms):
            if p.geom_type!='Polygon': continue
            buildings.append({'id':'relation/'+relation.get('id'),'name':tags.get('name:en',''),'tags':tags,'points':coords(p.exterior.coords),'holes':[coords(r.coords) for r in p.interiors],'roofPoint':coords([p.representative_point().coords[0]])[0],'height':22,'heightVerified':False})
    # The riverbank is an outer member of OSM river multipolygon 2063663.
    # Close it at the display boundary only, then subtract the mapped Gezira island.
    bank=root.find("way[@id='699870991']")
    bank_line=LineString([nodes[n.get('ref')] for n in bank.findall('nd')]).intersection(clip)
    areas=list(polygonize(unary_union([clip.boundary,bank_line])))
    river=next(p for p in areas if p.contains(Point(200,0)))
    island=root.find("way[@id='42409050']")
    island_poly=Polygon([nodes[n.get('ref')] for n in island.findall('nd')])
    river=river.difference(island_poly.buffer(0))
    waters=[{'id':'2063663','points':coords(p.exterior.coords)} for p in ([river] if river.geom_type=='Polygon' else river.geoms)]
    mapped_trees=[coords([nodes[n.get('id')]])[0] for n in root.findall('node') if any(t.get('k')=='natural' and t.get('v')=='tree' for t in n.findall('tag')) and clip.contains(Point(nodes[n.get('id')]))]
    result={'origin':{'longitude':ORIGIN[0],'latitude':ORIGIN[1]},'bounds':BOUNDS,'projection':'Local equirectangular, R=6378137m; x east, z south; y elevation','source':'https://www.openstreetmap.org/api/0.6/map?bbox=31.2165,30.0377,31.2225,30.0422','retrieved':'2026-11-16','roads':roads,'buildings':buildings,'parks':parks,'paths':paths,'mappedFeatures':signals,'waters':waters,'trees':mapped_trees}
    (ROOT/'src/data').mkdir(parents=True,exist_ok=True)
    (ROOT/'src/data/network.json').write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
    print(json.dumps({k:len(result[k]) for k in ['roads','buildings','parks','paths','mappedFeatures']}))
    return result

if __name__=='__main__': prepare()
