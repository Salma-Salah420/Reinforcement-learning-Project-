// Road surfaces built only from the SUMO network: asphalt and junctions as SUMO has them,
// lane markings and stop lines from the lane shapes, the tunnel ramps at their SUMO depth,
// and every boundary road carried on in a straight line for EDGE.extend metres.
// Plane mapping: SUMO (x, y) -> three (x, -y); heights from SUMO z through depth().
import * as THREE from 'three';
import {EDGE, edgeFade} from './edge.js';

export const LEVEL = {ground: 0, water: -.35, asphalt: .04, mark: .055, walk: .17, island: .22};
const TUNNEL_DEPTH = 6.8, PORTAL_Z = 1.27;
export const TUNNEL_CEILING = -.85;
/** SUMO z (a few metres at most) to a render height that reads as a real underpass. */
export function depth(z) {
  const s = Math.max(0, Math.min(1, -(z || 0) / PORTAL_Z));
  return -TUNNEL_DEPTH * s * s * (3 - 2 * s);
}

const V3 = (x, y, h) => [x, h, -y];

export function offsetLine(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const sx = b[0] - a[0], sy = b[1] - a[1], n = Math.hypot(sx, sy) || 1;
    return [p[0] - sy * d / n, p[1] + sx * d / n, p[2]];
  });
}

class Tris {
  constructor() { this.pos = []; this.uv = []; }
  tri(a, b, c, uvScale) {
    this.pos.push(...a, ...b, ...c);
    for (const p of [a, b, c]) this.uv.push(p[0] / uvScale, -p[2] / uvScale);
  }
  /** Strip between two matching polylines of [x, y, h] (SUMO plane + height). */
  strip(A, B, uvScale = 8) {
    for (let i = 0; i < A.length - 1; i++) {
      const a = V3(...A[i]), b = V3(...B[i]), c = V3(...B[i + 1]), d = V3(...A[i + 1]);
      this.tri(a, c, b, uvScale); this.tri(a, d, c, uvScale); // counter-clockwise seen from above
    }
  }
  mesh(material, {shadow = true} = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = shadow;
    return m;
  }
}

/** Flat polygon(s) {outer, holes} at height h, UVs in world metres / uvScale. */
export function polygonMesh(polys, h, material, uvScale = 8) {
  const geos = [];
  for (const p of polys) {
    const shape = new THREE.Shape(p.outer.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const hole of p.holes || []) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2); // (x, y) -> (x, 0, -y)
    g.translate(0, h, 0);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / uvScale, -pos.getZ(i) / uvScale);
    geos.push(g);
  }
  const merged = mergeAll(geos);
  const mesh = new THREE.Mesh(merged, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Vertical skirt along polygon rings, from h0 to h1 (curbs, river banks). */
export function ringWalls(polys, h0, h1, material) {
  const t = new Tris();
  for (const p of polys) for (const ring of [p.outer, ...(p.holes || [])]) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[i + 1];
      t.tri(V3(ax, ay, h0), V3(bx, by, h0), V3(bx, by, h1), 2);
      t.tri(V3(ax, ay, h0), V3(bx, by, h1), V3(ax, ay, h1), 2);
    }
  }
  const m = t.mesh(material);
  m.material.side = THREE.DoubleSide;
  return m;
}

function mergeAll(geos) {
  let count = 0;
  for (const g of geos) count += (g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), nor = new Float32Array(count * 3);
  let o = 0;
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.set(g.attributes.position.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/** Extensions grouped into carriageways: lanes next to each other that point the same way. */
export function carriageways(extensions) {
  const items = extensions.map(e => {
    const dx = e.tip[0] - e.near[0], dy = e.tip[1] - e.near[1], n = Math.hypot(dx, dy) || 1;
    return {...e, dir: [dx / n, dy / n]};
  });
  const groups = [];
  for (const e of items) {
    const g = groups.find(g => g.dir[0] * e.dir[0] + g.dir[1] * e.dir[1] > .98 &&
      g.lanes.some(l => Math.hypot(l.tip[0] - e.tip[0], l.tip[1] - e.tip[1]) < e.width * 1.35));
    if (g) g.lanes.push(e); else groups.push({dir: e.dir, lanes: [e]});
  }
  for (const g of groups) {
    const [dx, dy] = g.dir, left = [-dy, dx];
    for (const l of g.lanes) l.side = l.tip[0] * left[0] + l.tip[1] * left[1];
    g.lanes.sort((a, b) => a.side - b.side); // right-most first
    g.left = left;
  }
  return groups;
}

export function buildRoads(scene, net, surf, water, textures, renderer) {
  const group = new THREE.Group(); scene.add(group);
  const tex = (img, repeat) => {
    if (!img) return null;
    const t = img.clone(); t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  const mat = (opts) => edgeFade(new THREE.MeshStandardMaterial({roughness: .92, metalness: 0, ...opts}));
  const asphaltMat = mat({color: textures.asphalt ? '#9a9a96' : '#3d4144', map: tex(textures.asphalt)});
  const walkMat = mat({color: '#c8c3b8', roughness: .95});
  const curbMat = mat({color: '#c9c4b8'});
  const grassMat = mat({color: '#6c9a45', roughness: 1});
  const markMat = edgeFade(new THREE.MeshBasicMaterial({color: '#ecebe4'}));
  const yellowMat = edgeFade(new THREE.MeshBasicMaterial({color: '#e8c04a'}));

  // ---- Surface roads and pavements from the network.
  group.add(polygonMesh(surf.asphalt, LEVEL.asphalt, asphaltMat, 7));
  group.add(polygonMesh(surf.sidewalks, LEVEL.walk, walkMat, 3));
  group.add(ringWalls(surf.sidewalks, LEVEL.asphalt, LEVEL.walk, curbMat));
  if (surf.islands.length) {
    group.add(polygonMesh(surf.islands, LEVEL.island, grassMat, 6));
    group.add(ringWalls(surf.islands, LEVEL.asphalt, LEVEL.island, curbMat));
  }

  // ---- Lane markings: dashed dividers, solid outer edge, stop lines and zebras.
  const marks = new Tris(), yellow = new Tris();
  const surface = net.lanes.filter(l => !l.tunnel && !l.ramp);
  const dash = (pts, w, on = 3, off = 4.5, store = marks) => {
    let run = 0, drawing = true;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let t = 0;
      while (t < len) {
        const left = (drawing ? on : off) - run, step = Math.min(left, len - t);
        if (drawing && step > .05) {
          const p = [a[0] + (b[0] - a[0]) * t / len, a[1] + (b[1] - a[1]) * t / len, LEVEL.mark];
          const q = [a[0] + (b[0] - a[0]) * (t + step) / len, a[1] + (b[1] - a[1]) * (t + step) / len, LEVEL.mark];
          store.strip(offsetLine([p, q], -w / 2), offsetLine([p, q], w / 2));
        }
        t += step; run += step;
        if (run >= (drawing ? on : off) - 1e-6) { run = 0; drawing = !drawing; }
      }
    }
  };
  const solid = (pts, w, store = marks) => {
    const p = pts.map(([x, y]) => [x, y, LEVEL.mark]);
    store.strip(offsetLine(p, -w / 2), offsetLine(p, w / 2));
  };
  for (const l of surface) {
    const p = l.shape.map(([x, y]) => [x, y, 0]);
    if (p.length < 2) continue;
    if (l.index < l.count - 1) dash(offsetLine(p, l.width / 2), .14);
    if (l.index === 0) solid(offsetLine(p, -l.width / 2 + .25), .14);
    if (l.index === l.count - 1 && !/ring/.test(l.edge)) solid(offsetLine(p, l.width / 2 - .2), .12, yellow);
  }
  for (const ap of net.approaches) {
    const [a, b] = ap.stop;
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    // Upstream is to the right of a->b? Use the pole side: the zebra goes away from the junction.
    const ux = -dy / n, uy = dx / n; // unit normal
    const h = ap.heading * Math.PI / 180, fwd = [Math.sin(h), Math.cos(h)];
    const back = (ux * fwd[0] + uy * fwd[1]) > 0 ? -1 : 1; // normal pointing against travel
    const line = [[a[0], a[1], LEVEL.mark], [b[0], b[1], LEVEL.mark]];
    marks.strip(offsetLine(line, -.25 * back), offsetLine(line, .25 * back));
    // Zebra crossing 1.5 m behind the stop line, 3.5 m deep.
    const stripes = Math.floor(n / .9);
    for (let i = 0; i < stripes; i++) {
      const t0 = (i * .9 + .2) / n, t1 = (i * .9 + .7) / n;
      const p0 = [a[0] + dx * t0, a[1] + dy * t0], p1 = [a[0] + dx * t1, a[1] + dy * t1];
      const o0 = 1.5 * back, o1 = 5 * back;
      const P = (p, o) => [p[0] + ux * o, p[1] + uy * o, LEVEL.mark];
      marks.strip([P(p0, o0), P(p0, o1)], [P(p1, o0), P(p1, o1)]);
    }
  }

  // ---- Boundary roads carry on past the simulation box, then fade out at the world edge.
  const ways = carriageways(net.extensions);
  const extAsphalt = new Tris(), extWalk = new Tris(), extCurb = new Tris(), extRail = new Tris();
  const L = EDGE.extend + 25;
  const keepout = [], treeLines = [];
  for (const g of ways) {
    const [dx, dy] = g.dir, [lx, ly] = g.left;
    const far = (p, off = 0) => [p[0] + dx * L + lx * off, p[1] + dy * L + ly * off];
    const near = (p, off = 0) => [p[0] + lx * off, p[1] + ly * off];
    for (const l of g.lanes) {
      const w = l.width / 2 + .05;
      const A = [near(l.tip, -w), far(l.tip, -w)].map(p => [...p, LEVEL.asphalt]);
      const B = [near(l.tip, w), far(l.tip, w)].map(p => [...p, LEVEL.asphalt]);
      extAsphalt.strip(A, B, 7);
    }
    const right = g.lanes[0], leftLane = g.lanes.at(-1);
    for (const l of g.lanes.slice(0, -1)) {
      dash([[...near(l.tip, l.width / 2), 0], [...far(l.tip, l.width / 2), 0]], .14);
    }
    solid([[...near(right.tip, -right.width / 2 + .25)], [...far(right.tip, -right.width / 2 + .25)]], .14);
    const overWater = right.tip[0] > 160; // the bridge carries on over the Nile
    const walk = overWater ? 1.6 : 3.2;
    for (const [lane, s] of [[right, -1], [leftLane, 1]]) {
      const e0 = s * (lane.width / 2), e1 = s * (lane.width / 2 + walk);
      const inner = [[...near(lane.tip, e0), LEVEL.walk], [...far(lane.tip, e0), LEVEL.walk]];
      const outer = [[...near(lane.tip, e1), LEVEL.walk], [...far(lane.tip, e1), LEVEL.walk]];
      extWalk.strip(s < 0 ? outer : inner, s < 0 ? inner : outer, 3);
      const base = inner.map(([x, y]) => [x, y, LEVEL.asphalt]);
      extCurb.strip(base, inner, 2);
      if (!overWater) treeLines.push([near(lane.tip, s * (lane.width / 2 + .9)), far(lane.tip, s * (lane.width / 2 + .9))]);
      if (overWater) { // parapet on the outer side
        const o2 = outer.map(([x, y]) => [x, y, LEVEL.walk + 1.05]);
        extRail.strip(outer, o2, 2);
      }
    }
    const a = near(right.tip, -right.width / 2 - walk), b = near(leftLane.tip, leftLane.width / 2 + walk);
    keepout.push([a, far(right.tip, -right.width / 2 - walk), far(leftLane.tip, leftLane.width / 2 + walk), b]);
  }
  group.add(extAsphalt.mesh(asphaltMat));
  group.add(extWalk.mesh(walkMat));
  const curbs = extCurb.mesh(curbMat); curbs.material = curbMat; group.add(curbs);
  const railMat = mat({color: '#b8b3a7', side: THREE.DoubleSide});
  group.add(extRail.mesh(railMat));

  // Bridge parapets on the network's own bridge lanes.
  const rail = new Tris();
  const bridgeEdges = {};
  for (const l of net.lanes.filter(l => /^bridge_/.test(l.edge))) (bridgeEdges[l.edge] ||= []).push(l);
  for (const lanes of Object.values(bridgeEdges)) {
    lanes.sort((a, b) => a.index - b.index);
    const right = lanes[0].shape.map(([x, y]) => [x, y, 0]);
    const o = offsetLine(right, -lanes[0].width / 2 - 1.6);
    const span = o.filter(([x]) => x > 46);
    if (span.length > 1) rail.strip(span.map(([x, y]) => [x, y, LEVEL.walk]), span.map(([x, y]) => [x, y, LEVEL.walk + 1.05]), 2);
  }
  group.add(rail.mesh(railMat));

  group.add(marks.mesh(markMat, {shadow: false}));
  group.add(yellow.mesh(yellowMat, {shadow: false}));

  // ---- Tunnel ramps and tubes (from SUMO lane z).
  buildTunnel(group, net, asphaltMat, mat);

  // ---- Ground, open over the tunnel ramps; the Nile from the district map.
  const [x0, y0, x1, y1] = net.bounds, pad = EDGE.extend + 40;
  const ground = {outer: [[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x0 - pad, y1 + pad]],
    holes: net.tunnel.trenches.map(t => t.ring)};
  const groundMat = mat({color: '#a9a497', roughness: 1});
  group.add(polygonMesh([ground], LEVEL.ground, groundMat, 5));
  if (water?.length) {
    const waterMat = edgeFade(new THREE.MeshStandardMaterial({color: '#2f6f7a', roughness: .18, metalness: .1,
      map: tex(textures.water), transparent: false}));
    const rivers = water.map(ring => ({outer: ring, holes: []}));
    group.add(polygonMesh(rivers, .02, waterMat, 40));
  }
  return {group, keepout, ways, treeLines};
}

function buildTunnel(group, net, asphaltMat, mat) {
  const lanes = net.lanes.filter(l => l.ramp || l.tunnel);
  const P = l => l.shape.map(([x, y, z]) => [x, y, depth(z)]);
  const road = new Tris(), walls = new Tris(), tube = new Tris(), roof = new Tris(), lights = [];
  for (const l of lanes) {
    const p = P(l);
    road.strip(offsetLine(p, -l.width / 2 - .05).map(q => [q[0], q[1], q[2] + .03]),
               offsetLine(p, l.width / 2 + .05).map(q => [q[0], q[1], q[2] + .03]));
  }
  const byEdge = {};
  for (const l of lanes) (byEdge[l.edge] ||= []).push(l);
  for (const ls of Object.values(byEdge)) {
    ls.sort((a, b) => a.index - b.index);
    const R = offsetLine(P(ls[0]), -ls[0].width / 2 - .35), Lf = offsetLine(P(ls.at(-1)), ls.at(-1).width / 2 + .35);
    if (ls[0].ramp) {
      for (const side of [R, Lf]) walls.strip(side, side.map(([x, y]) => [x, y, .9]), 2);
    } else {
      tube.strip(R, R.map(([x, y]) => [x, y, TUNNEL_CEILING]), 2);
      tube.strip(Lf.map(([x, y]) => [x, y, TUNNEL_CEILING]), Lf, 2);
      roof.strip(R.map(([x, y]) => [x, y, TUNNEL_CEILING]), Lf.map(([x, y]) => [x, y, TUNNEL_CEILING]), 2);
    }
  }
  group.add(road.mesh(asphaltMat));
  const wallMat = mat({color: '#bdb7aa', side: THREE.DoubleSide});
  group.add(walls.mesh(wallMat));
  group.add(tube.mesh(mat({color: '#8f8c84', side: THREE.DoubleSide})));
  group.add(roof.mesh(mat({color: '#4d5150', side: THREE.DoubleSide})));
}
