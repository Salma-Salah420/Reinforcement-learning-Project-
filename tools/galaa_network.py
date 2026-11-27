"""Compile the visible, directed OSM network and its illustrated map from the same coordinates."""
from collections import Counter, defaultdict
from heapq import heappush, heappop
from pathlib import Path
import json, math, random, xml.etree.ElementTree as ET
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union

root=ET.parse((Path(__file__).resolve().parents[1]/'data/raw/galaa-cartography.osm')).getroot()
def tags(e): return {t.get('k'):t.get('v') for t in e.findall('tag')}
nodes={n.get('id'):(round(1000+(float(n.get('lon'))-31.21968)*96300*4,2), round(572-(float(n.get('lat'))-30.04)*111200*4,2)) for n in root.findall('node')}
ways={int(w.get('id')):([n.get('ref') for n in w.findall('nd')],tags(w)) for w in root.findall('way')}
frame=box(306,196,1714,969)
def polys(g): return [] if g.is_empty else [g] if g.geom_type=='Polygon' else [p for p in getattr(g,'geoms',[]) if p.geom_type=='Polygon']
def lines(g): return [] if g.is_empty else [g] if g.geom_type=='LineString' else [p for p in getattr(g,'geoms',[]) if p.geom_type=='LineString']
def path(pts): return 'M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in pts)
def coords(w):return [nodes[n] for n in ways[w][0]]
def ptkey(p):return tuple(round(i,1) for i in p)
# Each letter identifies a portal at the visible simulation boundary.
entryWays={'W':30595171,'E':24749354,'M':28856741,'C':34888545,'L':285588474,'N':50219740,'R':153834046}
exitWays={'b':50219750,'d':24749403,'n':50219745,'a':28856290,'c':50219737}
network=set(entryWays.values())|set(exitWays.values())|{24749394,33804465,50219749,50219753}
counts=Counter(n for w in network for n in set(ways[w][0]))
segments={}; links=defaultdict(list); byway=defaultdict(list)
for w in sorted(network):
 ids,t=ways[w]; assert t.get('access')!='private' and t.get('oneway')=='yes'
 cuts=[0]+[i for i in range(1,len(ids)-1) if counts[ids[i]]>1]+[len(ids)-1]
 for j,(i,k) in enumerate(zip(cuts,cuts[1:])):
  original=LineString([nodes[n] for n in ids[i:k+1]])
  for h,line in enumerate(lines(original.intersection(frame))):
   if line.length<.1:continue
   pts=list(line.coords)
   if original.project(Point(pts[0]))>original.project(Point(pts[-1])):pts.reverse()
   # A road may just touch the boundary; retain segment only if nonzero length.
   key=f'e{w}_{j}_{h}';start,end=ptkey(pts[0]),ptkey(pts[-1])
   segments[key]=(start,end,line.length,path(pts),w);byway[w].append(key);links[start].append(key)
def route(first,last):
 start=segments[first][1];goal=segments[last][0]
 q=[(0,start,[])];seen=set()
 while q:
  dist,v,p=heappop(q)
  if v==goal:return [first,*p,last]
  if v in seen:continue
  seen.add(v)
  for e in links[v]:
   if e==last:continue
   _,b,l,_,_=segments[e];heappush(q,(dist+l,b,p+[e]))
 return None
entries={e:byway[w][0] for e,w in entryWays.items()}
exits={e:byway[w][-1] for e,w in exitWays.items()}
choices={'W':'bnac','M':'bdna','C':'bdna','E':'dac','L':'bdac','N':'bdac','R':'b'}
routes={e:{x:route(first,exits[x]) for x in choices[e]} for e,first in entries.items()}
assert all(p for d in routes.values() for p in d.values()),routes
assert ways[28856741][0][-1] in ways[24749394][0]
# Place stop lines on the last arterial segment leading into a merge or roundabout.
gateStops={}
for e,w in entryWays.items():
 key=entries[e]
 if e=='E': key=byway[33804465][0]
 if e=='R': key=byway[50219753][-1]
 gateStops[e]=[key,round(max(3,segments[key][2]-23),1)]
world={'edges':{k:v[3] for k,v in segments.items()},'routes':routes,'gates':gateStops,
       'widths':{k:(17 if v[4] in [28856741,285588474] else 27 if v[4]==24749394 else 22) for k,v in segments.items()}}
rng=random.Random(3028); sticks=[]; pieces=[]
def el(s):pieces.append(s)
def poly(pts,fill,stroke='none',width=1):
 el(f'<path d="{path(pts)} Z" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round"/>')
def line(pts,color,width=1,dash=''):
 el(f'<path d="{path(pts)}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="{dash or "none"}"/>')
def dot(x,y,r,c,outline='none'):
 el(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{c}" stroke="{outline}" stroke-width="1.5"/>')
el('<defs><pattern id="paving" width="18" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(-13)"><rect width="18" height="15" fill="#efc895"/><path d="M0 0H18 M0 15V0 M9 0V7.5 M0 7.5H18" fill="none" stroke="#cd9e71" stroke-width=".6"/></pattern></defs><rect x="300" y="190" width="1420" height="790" fill="url(#paving)"/>')
for i in range(550):
 x=rng.uniform(305,1715);y=rng.uniform(196,970);line([(x,y),(x+5,y-1)],'#e2bd8e',1)
bank=coords(699870991)
westline=LineString(bank).intersection(box(0,110,2000,1040))
coast=max(lines(westline),key=lambda l:l.length)
pts=list(coast.coords)
if pts[0][1]<pts[-1][1]:pts.reverse()
water=Polygon(pts+[(2300,pts[-1][1]),(2300,pts[0][1])]).buffer(0).difference(Polygon(coords(42409050)).buffer(0)).intersection(frame)
for g in polys(water):poly(list(g.exterior.coords),'#6ca9a6','#536e66',3)
for i in range(560):
 x=rng.uniform(1040,1720);y=rng.uniform(190,970)
 if water.contains(Point(x,y).buffer(9)):line([(x-6,y),(x,y+1),(x+7,y-1)],rng.choice(['#81b7ae','#5c9b99','#aac6af']),1.3)
roadshapes=[]
for w,(ids,t) in ways.items():
 h=t.get('highway')
 if not h or h in ('steps','footway','path','pedestrian','platform','crossing','elevator','corridor') or t.get('area')=='yes' or t.get('tunnel')=='yes' or t.get('layer','0').startswith('-'):continue
 if len(ids)<2:continue
 for g in lines(LineString([nodes[n] for n in ids]).intersection(frame.buffer(16))):
  wd=27 if w==24749394 else 17 if w in (28856741,285588474) else 22 if w in network else 10 if h in ('service','residential') else 15
  roadshapes.append((g,wd,w))
for inset,tint in [(8,'#957857'),(5,'#f3d4a2'),(2,'#574638'),(0,'#68584c')]:
 for g,wd,w in roadshapes:line(g.coords,tint,wd+inset)
for g,wd,w in roadshapes:
 if wd>=17:line(g.coords,'#debb8f',1.6,'10 16')
buildings=[]
properties={}
def add_building(poly,metadata):
 buildings.append(poly)
 properties[poly.wkb]=metadata
for w,(ids,t) in ways.items():
 if not t.get('building') or len(ids)<4:continue
 g=Polygon([nodes[n] for n in ids]).buffer(0)
 for part in polys(g.intersection(frame.buffer(70))):
  if part.area>30:add_building(part.simplify(.8),{'name':t.get('name:ar') or t.get('name'),'height':t.get('height'),'levels':t.get('building:levels'),'source':'OSM','id':w})
# Overture also maps roofs missed by the local OSM extract. Avoid drawing a second
# building over an OSM outline or making a new building out of a clipped sliver.
for record in json.loads((Path(__file__).resolve().parents[1]/'data/raw/overture-midan-buildings.json').read_text()):
 points=[(1000+(lon-31.21968)*96300*4,572-(lat-30.04)*111200*4) for lon,lat in record['exterior']]
 for part in polys(Polygon(points).buffer(0).intersection(frame.buffer(70))):
  if part.area<45 or any(part.intersection(b).area>min(part.area,b.area)*.20 for b in buildings):continue
  add_building(part.simplify(.8),dict(record,source='Overture',name=None))
ink='#674a35'
for b in sorted(buildings,key=lambda g:g.centroid.y):
 info=properties[b.wkb]
 try:height_m=float(info.get('height') or float(info.get('levels'))*3)
 except (ValueError,TypeError):height_m=min(32,max(6,math.sqrt(b.area)*.27))
 pts=list(b.exterior.coords);z=min(26,max(9,height_m*.84))
 surface=len(world.get('buildings',[]))%3
 poly([(x+3,y+4) for x,y in pts],'#bb986f')
 poly(pts,'#c89061',ink,1.8)
 roof=[(x-z*.32,y-z) for x,y in pts]
 for j in range(len(pts)-1):
  poly([pts[j],pts[j+1],roof[j+1],roof[j]],'#dca46b' if j%2 else '#bd885e',ink,.85)
  x,y=pts[j];a,b2=pts[j+1]
  if math.hypot(a-x,b2-y)>5:
   repeats=max(1,round(math.hypot(a-x,b2-y)/(z*1.6)))
   for seg in range(repeats):
    dx=(a-x)/repeats;dy=(b2-y)/repeats
    el(f'<use href="#wall{surface}" width="1" height="1" transform="matrix({dx:.3f} {dy:.3f} {z*.32:.2f} {z:.2f} {x-z*.32+seg*dx:.2f} {y-z+seg*dy:.2f})"/>')
 poly(roof,rng.choice(['#f6d69e','#eed0a2','#eabf8f','#f4dba9']),ink,1.7)
 for q in polys(b.buffer(-3.4)):
  line([(x-z*.32,y-z) for x,y in q.exterior.coords],'#bd976a',1.15)
 if b.area>450:
  q=b.representative_point();x,y=q.x,q.y-z
  poly([(x-5,y-3),(x+4,y-3),(x+4,y+3),(x-5,y+3)],'#cba478','#937052')
  dot(x+7,y+3,2.6,'#b48f68','#98744f')
  if b.area>1800:
   el(f'<g transform="translate({x:.1f} {y:.1f})"><path d="M-11 5l-2 5h8l-3-5" fill="#be8c58" stroke="#644832"/><ellipse cx="-9" cy="2" rx="6" ry="3" transform="rotate(-32 -9 2)" fill="#e4d8b6" stroke="#674e37"/><path d="M-9 2l-2-5" stroke="#634b36"/></g>')
 world.setdefault('buildings',[]).append([[(round(x,1),round(y,1)) for x,y in pts[:-1]],round(height_m*4),surface,info.get('name'),info.get('source')])
island=Polygon(coords(1552441632)).buffer(0);poly(island.exterior.coords,'#93a365','#674f38',2)
for g in polys(island.buffer(-5)):line(g.exterior.coords,'#d9be85',3)
def tree(x,y,r):
 dot(x+2,y+3,r,'#ad915d')
 crown=[(x+r*(.88+.13*math.cos(7*a))*math.cos(a),y+r*(.88+.13*math.cos(7*a))*math.sin(a)) for a in [j*math.pi/21 for j in range(42)]]
 poly(crown,'#85984f','#555f37',1.25)
 dot(x-r*.25,y-r*.23,r*.48,'#acaf5a');dot(x+r*.26,y-r*.2,r*.25,'#acaf5a')
 el(f'<use href="#crown" x="{x-r*1.5:.1f}" y="{y-r*2:.1f}" width="{r*3:.1f}" height="{r*3:.1f}"/>')
 world.setdefault('trees',[]).append([round(x,1),round(y,1),round(r,1)])
for x,y,r in [(1005,554,21),(966,587,14),(1001,608,10),(1024,601,7)]:
 dot(x,y,r,'#d8b98c','#79624c');dot(x,y,r*.73,'#aab8a0','#a38a64');dot(x-1,y-2,r*.25,'#ecce96','#ae926b')
roads=unary_union([g.buffer(wd/2+6) for g,wd,_ in roadshapes])
occupied=unary_union(buildings+[water,roads,island])
for _ in range(900):
 x=rng.uniform(310,1710);y=rng.uniform(200,965);r=rng.uniform(3.3,7.6)
 if not occupied.intersects(Point(x,y).buffer(r+1)):tree(x,y,r)
world['island']=list(island.exterior.coords)
world['water']=[list(g.exterior.coords) for g in polys(water)]
def compile_world():return json.dumps(world,separators=(',',':')),''.join(pieces)

