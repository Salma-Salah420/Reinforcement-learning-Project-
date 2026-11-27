"""Register the directed traffic graph to the approved 1624 x 969 game art.
All control points in this file are artwork pixels. Simulation distances remain metres.
"""
import json, math
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.interpolate import CubicHermiteSpline
from shapely.geometry import Point, LineString
from shapely.ops import substring
import galaa_network as gis

root=Path(__file__).resolve().parents[1]
net=json.loads((root/'data/final/network/network.json').read_text(encoding='utf8'))
def smooth(anchors):
    p=np.array(anchors,float)
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    slopes=np.gradient(p,s,axis=0)
    spline=CubicHermiteSpline(s,p,slopes)
    return LineString(spline(np.linspace(0,s[-1],max(8,math.ceil(s[-1]/3)))))
def pack(line):
    return [[round(x,2),round(y,2)] for x,y in line.coords]
def offset(line,amount):
    return line.offset_curve(amount) if amount else line
def at(line,dist): return np.array(line.interpolate(dist).coords[0])
def cubic(a,u,b,v):
    d=np.linalg.norm(b-a)*.40
    u=u/max(np.linalg.norm(u),1e-6);v=v/max(np.linalg.norm(v),1e-6)
    return LineString([(1-t)**3*a+3*(1-t)**2*t*(a+d*u)+3*(1-t)*t*t*(b-d*v)+t**3*b for t in np.linspace(0,1,18)])
def arc(deg,r):
    t=math.radians(deg)
    return (908+math.cos(t)*r,430+math.sin(t)*r*.89)
# Mapped nodes on the island travel anti-clockwise, following right-hand traffic.
angles=[90,39,27,3,-65,-86,-140,-166,-222,-270]
ring=lambda a:arc(a,111)
road={}
def edge(way,segment,pts):
    road[f'e{way}_{segment}_0']=smooth(pts)
edge(30595171,0,[(-25,676),(120,637),(284,596),(422,559),(585,526),(680,502),(740,491),(777,487),ring(138)])
edge(24749403,0,[ring(-166),(777,418),(750,422),(686,441),(592,466),(420,498),(300,530),(168,566),(-22,619)])
edge(28856741,0,[(245,986),(362,896),(475,808),(570,738),(654,670),(717,617),(753,578),(780,539),(802,516),ring(138)])
edge(28856290,0,[ring(-140),(799,357),(756,342),(706,313),(647,275),(570,219),(447,132),(332,47),(250,-15)])
edge(34888545,0,[(894,1000),(903,813),(907,686),(903,603),(907,560),(925,539),ring(39)])
edge(50219737,0,[ring(138),(801,537),(780,588),(762,655),(745,736),(727,842),(697,988)])
edge(24749354,0,[(1640,199),(1460,249),(1290,299),(1153,339)])
edge(33804465,0,[(1153,339),(1116,351),(1079,363)])
edge(33804465,1,[(1079,363),(1040,370),(1014,361),(993,351),ring(-65)])
edge(50219749,0,[ring(27),(1028,450),(1057,413),(1083,389),(1118,369)])
edge(50219749,1,[(1118,369),(1142,362),(1164,355)])
edge(50219750,0,[(1164,355),(1280,323),(1464,274),(1640,229)])
edge(50219740,0,[(889,-14),(898,67),(908,155),(908,201),(900,239),(884,274)])
edge(50219740,1,[(884,274),(866,304),(851,323),(859,332),(881,332),ring(-86)])
# Lotfi Hassouna passes behind the north block in the registered illustration.
edge(285588474,0,[(739,-12),(770,74),(812,159),(848,219),(872,257),(884,274)])
edge(50219745,0,[ring(3),(1038,401),(1042,367),(1029,339),(1019,316)])
edge(50219745,1,[(1019,316),(1014,280),(1011,239),(1014,191),(1004,125),(994,65),(976,-16)])
edge(153834046,0,[(1205,985),(1166,849),(1133,730),(1109,645),(1091,581)])
edge(50219753,0,[(1091,581),(1074,530),(1065,486),(1067,442),(1082,403),(1099,380),(1118,369)])
for i in range(9):
    road[f'e24749394_{i}_0']=LineString([ring(a) for a in np.linspace(angles[i],angles[i+1],40)])
lanes={}
for key,l in net['lanes'].items():
    if not l['road']:continue
    edgeid=l['road'];count=net['roads'][edgeid]['count'];slot=l['slot']
    r=road[edgeid]
    if 'e24749394_' in edgeid:
        i=int(edgeid.split('_')[1])
        r=LineString([arc(a,118 if slot==0 else 90) for a in np.linspace(angles[i],angles[i+1],40)])
    elif count>1:
        # Fan in at the common junction. Pixel spacing is from the artwork's carriageway width.
        spacing=5 if edgeid.startswith('e153834046') else 8
        r=offset(r,(slot-(count-1)/2)*-spacing)
    trim=min(4.5,r.length*.13)
    lanes[key]=substring(r,trim,r.length-trim)
for key,l in net['lanes'].items():
    if l['road']:continue
    left,right=key.split('>');a,b=lanes[left],lanes[right]
    lanes[key]=cubic(at(a,a.length),at(a,a.length)-at(a,max(0,a.length-4)),at(b,0),at(b,min(4,b.length))-at(b,0))

# Through-tunnel ways stay in their own connected corridor. Only the ramps are visible in plan view.
def local(pt):return [(pt[0]-1000)/4,(pt[1]-572)/4]
extra={};split={}
def extra_lane(key,real,screen,visible=True):
    extra[key]={'points':pack(real),'road':key,'slot':0,'hidden':not visible};lanes[key]=screen
def osm(w):return LineString([local(p) for p in gis.coords(w)])
def end_section(w,length,start=False):
    l=osm(w);return substring(l,0,length) if start else substring(l,max(0,l.length-length),l.length)
tube={
 'tunnel-south':[(724041960,end_section(724041960,46),[(924,-14),(936,77),(944,157),(946,199)]),(153834066,osm(153834066),[(946,199),(897,402),(846,567)]),(153834059,end_section(153834059,72,True),[(846,567),(823,646),(799,737),(776,830),(750,985)])],
 'tunnel-north':[(50219743,end_section(50219743,72),[(789,985),(809,865),(834,737),(852,648),(869,569)]),(153834054,osm(153834054),[(869,569),(928,400),(975,199)]),(724041961,end_section(724041961,46,True),[(975,199),(967,148),(954,66),(945,-14)])]}
variants={}
for name,sections in tube.items():
    variants[name]=[]
    for ix,(w,real,pts) in enumerate(sections):
        key=f'plate-{w}';extra_lane(key,real,smooth(pts),ix!=1);variants[name].append(key)
# Split both surface approaches at the actual OSM junctions to share following/merge occupancy.
turn=osm(153834018)
def split_surface(key,point,screenPoint):
    real=LineString(net['lanes'][key]['points']);r=lanes[key]
    d=real.project(point);f=r.project(Point(screenPoint))
    ids=[key+'@0',key+'@1']
    for i,k in enumerate(ids):
        extra_lane(k,substring(real,*[(0,d),(d,real.length)][i]),substring(r,*[(0,f),(f,r.length)][i]))
        extra[k]['road']=net['lanes'][key]['road']
    split[key]=ids
    return ids
up=split_surface('e50219740_0_0:0',Point(turn.coords[0]),(908,190))
down=split_surface('e50219745_1_0:0',Point(turn.coords[-1]),(1014,190))
ut='plate-153834018'
extra_lane(ut,turn,smooth([lanes[up[0]].coords[-1],(915,209),(931,225),(955,233),(978,230),(997,216),lanes[down[-1]].coords[0]]))
variants['turn']=[up[0],ut,down[1]]

# Road-only visibility stencil: the edited plate is oblique, so high facades and trees hide the carriageways.
rgb=np.asarray(Image.open(root/'assets/aerial-v5.png').convert('RGB')).astype('int16')
gray=rgb.mean(2);asphalt=(rgb.max(2)-rgb.min(2)<24)&(gray>22)&(gray<121)
asphalt=ndimage.binary_opening(asphalt,iterations=1)
asphalt=ndimage.binary_closing(asphalt,iterations=3)
labels,n=ndimage.label(asphalt);sizes=np.bincount(labels.ravel());sizes[0]=0
keep=set()
for geom in lanes.values():
    for d in np.arange(0,geom.length,2):
        x,y=np.rint(at(geom,d)).astype(int)
        if 0<=x<1624 and 0<=y<969:
            label=labels[y,x]
            if sizes[label]>270:keep.add(label)
mask=ndimage.binary_closing(np.isin(labels,list(keep)),iterations=2)
# Roof faces that overlap roads in this particular perspective always render in front of traffic.
from PIL import ImageDraw
stencil=Image.fromarray(np.uint8(mask)*255)
brush=ImageDraw.Draw(stencil)
for outline in [
 [(431,544),(457,443),(593,455),(633,624),(476,759)],
 [(901,542),(1013,537),(1048,571),(1102,770),(921,803),(876,621)],
 [(772,776),(906,799),(974,968),(730,968)],
]:
    brush.polygon(outline,fill=0)
stencil.save(root/'assets/plate-mask.png',optimize=True)
packed={k:pack(v.simplify(.13)) for k,v in lanes.items()}
(root/'data/final/network/plate.json').write_text(json.dumps(dict(lanes=packed,extra=extra,split=split,bypass=variants),separators=(',',':')))

