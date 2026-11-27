"""Complete the visual district independently of traffic/controller experiments."""
import math
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union

def enrich(data, gis, local, corridor):
    limit=box(-320,-245,315,240)
    tower_ids={98248194,773665824}
    def footprint(w):
        return Polygon([local(q) for q in gis.coords(w)]).buffer(0).intersection(limit)
    towers=[footprint(w) for w in tower_ids]
    podium=footprint(97833850)
    present=[Polygon(b['foot']).buffer(0) for b in data['buildings']]
    data['buildings']=[b for b,shape in zip(data['buildings'],present) if not (shape.area and podium.intersection(shape).area/shape.area>.65)]
    present=[Polygon(b['foot']).buffer(0) for b in data['buildings']]
    def add(p,h,name,style,tag,oid,levels=None):
        for part in gis.polys(p):
            if part.area<10:continue
            ring=list(part.exterior.coords[:-1])
            display=[list(v.exterior.coords[:-1]) for v in gis.polys(part.difference(corridor)) if v.area>3]
            data['buildings'].append(dict(foot=ring,display=display,height=h,style=style,name=name,source='OSM',feature=tag,way=oid,levels=levels,overlapM2=round(part.intersection(corridor).area,2)))
            present.append(part)
    add(podium,13.6,'Sheraton Cairo','hotel','podium',97833850,4)
    for w in sorted(tower_ids):
        add(footprint(w),25*3.15,'Sheraton Cairo','hotel','tower',w,25)
    # Extend actual footprints into the street-camera backdrop. More distant buildings need only a simple facade.
    for w,(ids,t) in gis.ways.items():
        if not t.get('building') or len(ids)<4:continue
        p=footprint(w)
        if p.is_empty or p.area<18 or any(p.intersection(b).area>min(b.area,p.area)*.28 for b in present):continue
        try:h=float(t.get('height') or float(t.get('building:levels'))*3.15)
        except (ValueError,TypeError):h=min(31,max(6,math.sqrt(p.area)*.99))
        add(p,h,t.get('name:ar') or t.get('name'),w%4,'context',w,t.get('building:levels'))
    # A continuous deck spans both recorded bridge carriageways instead of exposing water between them.
    bridge=[LineString(r['points']).buffer(4.9,cap_style=2) for r in data['roads'].values() if r['way'] in {24749354,50219750}]
    data['bridgeDeck']=list(unary_union(bridge).convex_hull.exterior.coords[:-1])
    # Evidence for a broad paved junction from the registered aerial. Buffer widths are visual estimates.
    wide={24749394:13.4,24749354:7.5,50219750:7.5,33804465:8.4,50219749:8.4,28856290:6.7,50219745:6.8,50219740:6.8,28856741:6.3,50219737:7,34888545:8.7}
    surfaces=unary_union([LineString(r['points']).buffer(max(r['width']*r['count']+.65,wide.get(r['way'],0))/2,cap_style=2) for r in data['roads'].values()])
    island=Polygon(data['islandDisplay'])
    clear=[]
    for b in data['buildings']:
        clear.extend(Polygon(x).buffer(0) for x in b['display'])
    limits=unary_union(clear+[island]).buffer(.18)
    paved=surfaces.buffer(1.7).buffer(-1.7).difference(limits)
    data['roadSurface']=[dict(shell=list(p.exterior.coords[:-1]),holes=[list(h.coords[:-1]) for h in p.interiors]) for p in gis.polys(paved)]
    blocked=unary_union(clear+[paved,island]).buffer(1.6)
    data['trees']=[t for t in data['trees'] if not blocked.intersects(Point(*t[:2]))]
    for s in data['sites']:
        # Snap observation positions out to the edge of the broadened visual road.
        p=Point(s['p'])
        if paved.buffer(.6).contains(p):
            from shapely.ops import nearest_points
            edge=nearest_points(p,paved.buffer(1.1).boundary)[1]
            if not limits.buffer(.25).intersects(edge):s['p']=[edge.x,edge.y]
    for b in data['buildings']:
        pts=(b['display'] or [b['foot']])[0]
        p=Polygon(pts).buffer(0)
        core=p.buffer(-2.4)
        if not core.is_empty and p.area>90:
            center=core.representative_point()
            b['roofPoint']=[center.x,center.y]
            b['roofSpan']=min(4.8,max(1.5,p.boundary.distance(center)*.6))
    # Perimeter outlines are for diffuse ground contact, not extra buildings.
    data['landmarks']={'hotelNorth':98248194,'hotelSouth':773665824,'hotelPodium':97833850}

