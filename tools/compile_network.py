"""Export directed lane polylines in metres, junction connectors and phase conflict graph."""
import json, math
from pathlib import Path
from itertools import combinations
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union
import galaa_network as gis

ROOT=Path(__file__).resolve().parents[1]
def local(p): return [round((p[0]-1000)/4,3),round((p[1]-572)/4,3)]
def extract(line):return [local(p) for p in line.coords]
def center(edge):
    coords=gis.world['edges'][edge][1:].split(' L')
    return LineString([tuple(map(float,s.split())) for s in coords])
roads={};lanes={};connectors={}; gate_areas={}
for edge in gis.segments:
    way=gis.segments[edge][4];tags=gis.ways[way][1];line=center(edge)
    count=int(tags.get('lanes','1').split(';')[0]);width=3.1
    if edge.startswith('e24749394_') and 'lanes' not in tags:count=2
    roads[edge]=dict(way=way,name=tags.get('name:ar') or tags.get('name',''),points=extract(line),count=count,width=width,reported='lanes' in tags)
    for ix in range(count):
        shift=(ix-(count-1)/2)*width*4
        # Offset each travel lane to the right in screen (south-positive) coordinates.
        raw=line.offset_curve(-shift) if shift else line
        if raw.geom_type!='LineString' or raw.length<.01:raw=line
        if Point(raw.coords[-1]).distance(Point(line.coords[0])) < Point(raw.coords[0]).distance(Point(line.coords[0])):raw=LineString(list(raw.coords)[::-1])
        trim=min(4.8,raw.length*.18)
        lane=substring(raw,trim,raw.length-trim)
        lanes[f'{edge}:{ix}']=dict(points=extract(lane),road=edge,slot=ix)
routebook={}
for origin, exits in gis.routes.items():
    routebook[origin]={}
    shapes=[]
    for dest, path in exits.items():
        variants=[]
        for side in [0,.5,1]:
            ids=[]
            for j,edge in enumerate(path):
                slot=round((roads[edge]['count']-1)*side)
                laneid=f'{edge}:{slot}'
                if ids:
                    prev=ids[-1];cid=prev+'>'+laneid
                    a=lanes[prev]['points'][-1];b=lanes[laneid]['points'][0];v=roads[path[j-1]]['points'][-1]
                    curve=[]
                    for t in [0,.25,.5,.75,1]:curve.append([round((1-t)**2*a[k]+2*t*(1-t)*v[k]+t*t*b[k],4) for k in [0,1]])
                    connectors[cid]=dict(points=curve,road=None,slot=None);ids.append(cid)
                ids.append(laneid)
            if ids not in variants:variants.append(ids)
            gate=gis.gateStops[origin][0]; idx=path.index(gate)*2
            remaining=LineString([p for l in ids[idx:] for p in (lanes|connectors)[l]['points']])
            gate_len=LineString(lanes[ids[idx]]['points']).length
            shapes.append(substring(remaining,max(0,gate_len-7),min(remaining.length,gate_len+16)).buffer(1.6))
        routebook[origin][dest]=variants
    gate_areas[origin]=unary_union(shapes)
conflicts={k:sorted(j for j in gate_areas if j!=k and gate_areas[k].intersects(gate_areas[j])) for k in gate_areas}
compatible=[set(p) for k in range(1,len(conflicts)+1) for p in combinations(conflicts,k) if all(b not in conflicts[a] for a,b in combinations(p,2))]
phases=[sorted(p) for p in compatible if not any(p<q for q in compatible)]
data=dict(roads=roads,lanes=lanes|connectors,routes=routebook,gateRoad={k:v[0] for k,v in gis.gateStops.items()},conflicts=conflicts,phases=phases,
 buildings=[dict(foot=[local(p) for p in b[0]],height=b[1]/4,style=b[2],name=b[3],source=b[4]) for b in gis.world['buildings']],
 island=[local(p) for p in gis.world['island']],water=[[local(p) for p in poly] for poly in gis.world['water']],
 trees=[[*local(p),p[2]/4] for p in gis.world['trees']],context=[dict(points=extract(g),width=wd/4,way=w) for g,wd,w in gis.roadshapes if w not in gis.network])
# Merge and crossing reservations within each graph junction.
zones={key:LineString(value['points']).buffer(1.05,cap_style=2) for key,value in connectors.items()}
mutex={key:[] for key in zones}
for a,b in combinations(zones,2):
    if zones[a].intersects(zones[b]):
        mutex[a].append(b);mutex[b].append(a)
data['mutex']=mutex
# Clip display footprints that intersect a simulated travel corridor. Retain raw outlines and areas for audit.
corridor=unary_union([LineString(v['points']).buffer(1.35) for v in data['lanes'].values()])
for b in data['buildings']:
    raw=Polygon(b['foot']).buffer(0)
    b['overlapM2']=round(raw.intersection(corridor).area,2)
    b['display']=[[list(q) for q in p.exterior.coords[:-1]] for p in gis.polys(raw.difference(corridor)) if p.area>3]
raw=Polygon(data['island']).buffer(0)
data['islandOverlapM2']=round(raw.intersection(corridor).area,2)
data['islandDisplay']=[list(q) for q in max(gis.polys(raw.difference(corridor)),key=lambda p:p.area).exterior.coords[:-1]]
# Fixed observation points on the verge. Only accept locations away from traffic, building footprints and water.
obstacles=unary_union([Polygon(b['foot']).buffer(0) for b in data['buildings']]+[Polygon(v).buffer(0) for v in data['water']]+[raw])
sites=[]
for key in ['W','M','E']:
    road=roads[data['gateRoad'][key]]
    line=LineString(road['points'])
    for f in [.67,.48,.3,.83]:
        q=line.interpolate(f,normalized=True); t=line.interpolate(min(line.length,line.length*f+.2))
        dx,dy=t.x-q.x,t.y-q.y; mag=math.hypot(dx,dy) or 1
        for sign in [1,-1]:
            d=(road['count']*road['width']/2+1.5)*sign
            pos=Point(q.x-d*dy/mag,q.y+d*dx/mag)
            if not obstacles.buffer(.4).intersects(pos) and corridor.distance(pos)>1.0:
                sites.append(dict(gate=key,p=[pos.x,pos.y],target=[q.x+dx/mag*8,q.y+dy/mag*8]));break
        else:continue
        break
data['sites']=sites
from scenery import enrich
enrich(data,gis,local,corridor)
(ROOT/'data/final/network/network.json').write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False),encoding='utf8')
print('lanes and connectors',len(data['lanes']),'phases',phases,conflicts)

