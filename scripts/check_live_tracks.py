"""Sample /state for N seconds; check every vehicle stays on SUMO asphalt, heading is smooth,
and vehicles only disappear on edges where routes end."""
import json, sys, time, math, urllib.request
sys.path.insert(0, '.')
from src.live import server
from shapely.geometry import Point, LineString
from shapely.strtree import STRtree
d = server.map_data()
lanes = d['lanes'] + d['internal']
geoms = [LineString([p[:2] for p in l['shape']]) for l in lanes]
widths = [l['width'] for l in lanes]
tree = STRtree(geoms)
dur = float(sys.argv[1])
seen, last, worst, jumps, vanish = {}, {}, [], [], {}
t0 = time.time(); samples = 0
while time.time() - t0 < dur:
    s = json.load(urllib.request.urlopen("http://127.0.0.1:8831/state"))
    if 'cars' not in s: time.sleep(.2); continue
    samples += 1
    now = {c[0]: c for c in s['cars']}
    for vid, c in now.items():
        # SUMO position is the front bumper; check the body centre too.
        a = math.radians(c[3]); cx, cy = c[1] - math.sin(a) * c[4] / 2, c[2] - math.cos(a) * c[4] / 2
        for (x, y, tag) in ((c[1], c[2], 'front'), (cx, cy, 'centre')):
            p = Point(x, y)
            idx = tree.query(p.buffer(6))
            dist = min((geoms[i].distance(p) - widths[i] / 2 for i in idx), default=99)
            if dist > 0.6: worst.append((round(dist, 2), vid, c[10], tag, s['time']))
        if vid in last:
            o = last[vid]; dh = abs((c[3] - o[3] + 540) % 360 - 180); step = math.hypot(c[1] - o[1], c[2] - o[2])
            if dh > 25 and step < 3: jumps.append((vid, round(dh, 1), c[10], s['time']))
        seen[vid] = c[10]
    for vid in set(last) - set(now): vanish[vid] = last[vid][10]
    last = now
    time.sleep(.1)
ends = {}
for v, lane in vanish.items(): ends[lane.rsplit('_', 1)[0]] = ends.get(lane.rsplit('_', 1)[0], 0) + 1
print('samples', samples, 'vehicles', len(seen))
print('off-asphalt (>0.6 m beyond lane edge):', len(worst), sorted(worst, reverse=True)[:8])
print('heading jumps (>25 deg in one sample while moving <3 m):', len(jumps), jumps[:8])
print('disappeared on edges:', ends)
