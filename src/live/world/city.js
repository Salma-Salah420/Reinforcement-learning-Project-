// Dense blocks of buildings from the downloaded low-poly city pack, placed on every piece of
// ground the SUMO network leaves free: first a continuous frontage facing each street, then the
// block interiors. The roads are never moved for a building; buildings only fill what is left.
import * as THREE from 'three';
import {FBXLoader} from './vendor/jsm/loaders/FBXLoader.js';
import {mergeGeometries} from './vendor/jsm/utils/BufferGeometryUtils.js';
import {EDGE, edgeFade} from './edge.js';
import {LEVEL} from './roads.js';

const CELL = 1; // metres per occupancy cell

function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296); }

export class Grid {
  constructor([x0, y0, x1, y1]) {
    this.x0 = x0; this.y0 = y0;
    this.w = Math.ceil((x1 - x0) / CELL); this.h = Math.ceil((y1 - y0) / CELL);
    this.cells = new Uint8Array(this.w * this.h); // 0 free, 1 road/keep-out, 2 building
    this.angle = new Float32Array(this.w * this.h).fill(NaN);
  }
  idx(x, y) {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((y - this.y0) / CELL);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  at(x, y) { const k = this.idx(x, y); return k < 0 ? 1 : this.cells[k]; }
  /** Even-odd scanline fill of rings (outer and holes together). */
  fillRings(rings, value = 1) {
    let minY = Infinity, maxY = -Infinity;
    for (const r of rings) for (const [, y] of r) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const j0 = Math.max(0, Math.floor((minY - this.y0) / CELL)), j1 = Math.min(this.h - 1, Math.ceil((maxY - this.y0) / CELL));
    for (let j = j0; j <= j1; j++) {
      const y = this.y0 + (j + .5) * CELL, xs = [];
      for (const r of rings) for (let k = 0; k < r.length; k++) {
        const [ax, ay] = r[k], [bx, by] = r[(k + 1) % r.length];
        if ((ay <= y) !== (by <= y)) xs.push(ax + (y - ay) * (bx - ax) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.round((xs[k] - this.x0) / CELL)), i1 = Math.min(this.w - 1, Math.round((xs[k + 1] - this.x0) / CELL) - 1);
        for (let i = i0; i <= i1; i++) this.cells[j * this.w + i] = Math.max(this.cells[j * this.w + i], value);
      }
    }
  }
  dilate(steps) {
    for (let s = 0; s < steps; s++) {
      const src = this.cells.slice();
      for (let j = 1; j < this.h - 1; j++) for (let i = 1; i < this.w - 1; i++) {
        const k = j * this.w + i;
        if (!src[k] && (src[k - 1] === 1 || src[k + 1] === 1 || src[k - this.w] === 1 || src[k + this.w] === 1)) this.cells[k] = 1;
      }
    }
  }
  /** Cells covered by a rotated rectangle (centre cx,cy, half sizes hx along u, hy along v). */
  rect(cx, cy, hx, hy, ang, fn) {
    const c = Math.cos(ang), s = Math.sin(ang), r = Math.hypot(hx, hy);
    const i0 = Math.floor((cx - r - this.x0) / CELL), i1 = Math.ceil((cx + r - this.x0) / CELL);
    const j0 = Math.floor((cy - r - this.y0) / CELL), j1 = Math.ceil((cy + r - this.y0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.x0 + (i + .5) * CELL - cx, y = this.y0 + (j + .5) * CELL - cy;
      if (Math.abs(x * c + y * s) <= hx && Math.abs(-x * s + y * c) <= hy) {
        if (fn(i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i) === false) return false;
      }
    }
    return true;
  }
  fits(cx, cy, hx, hy, ang) { return this.rect(cx, cy, hx, hy, ang, k => k >= 0 && this.cells[k] === 0); }
  mark(cx, cy, hx, hy, ang) { this.rect(cx, cy, hx, hy, ang, k => { if (k >= 0) { this.cells[k] = 2; this.angle[k] = ang; } }); }
  /** Spread frontage angles into the free interior so back rows line up with the street. */
  spreadAngles() {
    const q = [];
    for (let k = 0; k < this.cells.length; k++) if (!Number.isNaN(this.angle[k])) q.push(k);
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % this.w;
      for (const n of [k - 1, k + 1, k - this.w, k + this.w]) {
        if (n < 0 || n >= this.cells.length || (n === k - 1 && i === 0) || (n === k + 1 && i === this.w - 1)) continue;
        if (Number.isNaN(this.angle[n]) && this.cells[n] !== 1) { this.angle[n] = this.angle[k]; q.push(n); }
      }
    }
  }
}

// Buildings of the city pack that suit Dokki (mid- and high-rise blocks), with how often each
// is picked. Farms, factories, petrol stations, kiosks and detached houses are left out.
export const BUILDING_MODELS = {
  highlivingbuilding_a: 6, highlivingbuilding_b: 6, highlivingbuilding_c: 5, highlivingbuilding_d: 6,
  businesscenter: 3, hotel_b: 3, postoffice: 2, policestation: 1, musicshop: 2,
  skyscraper_a: 1, skyscraper_b: 1, skyscraper_c: 1, supermarket_a: 1, supermarket_b: 1, house_05: 1,
};

/** Pull the chosen buildings out of the city pack and normalise them to metres, base on y = 0. */
export function extractModels(root, atlas, spec = BUILDING_MODELS) {
  root.updateMatrixWorld(true);
  const protos = [];
  const box = new THREE.Box3(), size = new THREE.Vector3();
  for (const [name, weight] of Object.entries(spec)) {
    const o = root.getObjectByName(name);
    if (!o) continue;
    box.setFromObject(o); box.getSize(size);
    const unit = .01; // the city pack is in centimetres
    const parts = [];
    o.traverse(m => {
      if (!m.isMesh) return;
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      g.clearGroups();
      parts.push(g.index ? g.toNonIndexed() : g);
    });
    if (!parts.length) continue;
    const geo = parts.length > 1 ? mergeGeometries(parts, false) : parts[0];
    geo.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    geo.scale(unit, unit, unit);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({map: atlas, color: atlas ? '#ffffff' : '#d9cdb6', roughness: .8, metalness: .05});
    protos.push({name, geo, materials: [material], w: size.x * unit, d: size.z * unit, h: size.y * unit, weight});
  }
  return protos;
}

/** Simple massing boxes when the pack is not available (keeps the page usable). */
export function fallbackBuildings() {
  const mat = new THREE.MeshStandardMaterial({color: '#d9cdb6', roughness: .9});
  const sizes = [[14, 12, 24], [18, 14, 30], [10, 10, 18], [22, 16, 36], [12, 20, 27], [16, 16, 42]];
  return sizes.map(([w, d, h], i) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
    g.clearGroups(); g.addGroup(0, g.index.count, 0);
    return {name: 'box' + i, geo: g, materials: [mat], w, d, h};
  });
}

// Street trees from the same pack (4-9 m tall).
export const TREE_MODELS = {tree002: 1, tree004: 1, tree008: 1, tree009: 1, tree012: 1, tree013: 1, tree015: 1, tree017: 1, tree003: 1, tree005: 1};

export async function loadCity(url, atlas, onProgress) {
  const root = await new FBXLoader().loadAsync(url, onProgress);
  return {buildings: extractModels(root, atlas, BUILDING_MODELS), trees: extractModels(root, atlas, TREE_MODELS), root};
}

function inside(rings, x, y) {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Trees: a line along every curb, a grove on the roundabout's garden, and some in leftover yards. */
export function placeTrees(scene, net, surf, treeLines, grid, protos, {seed = 7} = {}) {
  if (!protos?.length) return null;
  const rand = rng(seed), spots = [];
  const walks = surf.sidewalks.map(p => [p.outer, ...p.holes]), roads = surf.asphalt.map(p => [p.outer, ...p.holes]);
  const inAny = (list, x, y) => list.some(r => inside(r, x, y));
  const nearSignal = (x, y) => net.approaches.some(a => Math.hypot(a.pole[0] - x, a.pole[1] - y) < 9 ||
    Math.hypot((a.stop[0][0] + a.stop[1][0]) / 2 - x, (a.stop[0][1] + a.stop[1][1]) / 2 - y) < 10);
  const far = (x, y) => spots.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > 6);
  const segs = [];
  for (const l of [...net.lanes, ...net.internal]) for (let i = 0; i < l.shape.length - 1; i++) segs.push([l.shape[i], l.shape[i + 1], l.width / 2 + 1.1]);
  const clearOfLanes = (x, y) => segs.every(([a, b, w]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L));
    return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) > w;
  });
  // 1) Curb lines of the network's pavements.
  for (const rings of walks) for (const r of rings) for (let i = 0; i < r.length - 1; i++) {
    const [ax, ay] = r[i], [bx, by] = r[i + 1], len = Math.hypot(bx - ax, by - ay);
    if (len < 4) continue;
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    for (let t = 3; t < len - 2; t += 11) {
      for (const s of [1, -1]) {
        const nx = -uy * s, ny = ux * s, px = ax + ux * t, py = ay + uy * t;
        const x = px + nx * .9, y = py + ny * .9;
        if (inAny(walks, x, y) && inAny(roads, px - nx * .6, py - ny * .6) && !nearSignal(x, y) && far(x, y) && clearOfLanes(x, y)) spots.push([x, y, .17]);
      }
    }
  }
  // 2) The carried-on roads.
  for (const [[ax, ay], [bx, by]] of treeLines) {
    const len = Math.hypot(bx - ax, by - ay);
    for (let t = 6; t < len; t += 12) spots.push([ax + (bx - ax) * t / len, ay + (by - ay) * t / len, .17]);
  }
  // 3) Garden in the middle of the roundabout.
  for (const p of surf.islands) {
    const rings = [p.outer, ...p.holes];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of p.outer) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    for (let n = 0; n < 400 && spots.length < 4000; n++) {
      const x = minX + rand() * (maxX - minX), y = minY + rand() * (maxY - minY);
      if (inside(rings, x, y) && Math.hypot(x, y) > 6 && far(x, y)) spots.push([x, y, .22]);
    }
  }
  // 4) Yards between buildings.
  if (grid) for (let n = 0; n < 6000; n++) {
    const k = Math.floor(rand() * grid.cells.length);
    if (grid.cells[k] !== 0) continue;
    const x = grid.x0 + (k % grid.w + .5), y = grid.y0 + (Math.floor(k / grid.w) + .5);
    if (grid.fits(x, y, 2, 2, 0) && far(x, y)) { spots.push([x, y, 0]); grid.mark(x, y, 2, 2, 0); }
  }
  const group = new THREE.Group(); scene.add(group);
  const by = protos.map(() => []);
  for (const s of spots) by[Math.floor(rand() * protos.length)].push(s);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), v = new THREE.Vector3();
  protos.forEach((proto, i) => {
    if (!by[i].length) return;
    const mesh = new THREE.InstancedMesh(proto.geo, edgeFade(proto.materials[0]), by[i].length);
    by[i].forEach(([x, y, h], j) => {
      e.set(0, rand() * Math.PI * 2, 0); q.setFromEuler(e);
      const k = .8 + rand() * .45; v.set(k, k, k);
      mesh.setMatrixAt(j, m4.compose(p.set(x, h, -y), q, v));
    });
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  });
  group.userData.count = spots.length;
  return group;
}

export function placeBuildings(scene, net, surf, keepout, water, protos, {seed = 20261210} = {}) {
  const [x0, y0, x1, y1] = net.bounds, pad = EDGE.extend;
  const grid = new Grid([x0 - pad, y0 - pad, x1 + pad, y1 + pad]);
  for (const p of surf.asphalt) grid.fillRings([p.outer, ...p.holes]);
  for (const p of surf.sidewalks) grid.fillRings([p.outer, ...p.holes]);
  for (const p of surf.islands) grid.fillRings([p.outer, ...p.holes]);
  for (const t of net.tunnel.trenches) grid.fillRings([t.ring]);
  for (const q of keepout) grid.fillRings([q]);
  for (const w of water || []) grid.fillRings([w]);
  for (const ap of net.approaches) grid.fillRings([[[ap.pole[0] - 1, ap.pole[1] - 1], [ap.pole[0] + 1, ap.pole[1] - 1], [ap.pole[0] + 1, ap.pole[1] + 1], [ap.pole[0] - 1, ap.pole[1] + 1]]]);
  grid.dilate(1); // a metre of setback behind every pavement

  const rand = rng(seed);
  const pick = (maxW = Infinity) => {
    const ok = protos.filter(p => p.w <= maxW);
    let total = 0; for (const p of ok) total += p.weight || 1;
    let r = rand() * total;
    for (const p of ok) { r -= p.weight || 1; if (r <= 0) return p; }
    return ok.at(-1) || null;
  };
  const placed = [];
  const tryPlace = (proto, cx, cy, ang, flip) => {
    // ang: rotation of the building's local x axis in the SUMO plane.
    const hx = proto.w / 2, hy = proto.d / 2;
    if (!grid.fits(cx, cy, hx + .3, hy + .3, ang)) return false;
    grid.mark(cx, cy, hx + .3, hy + .3, ang);
    placed.push({proto, cx, cy, ang, flip, sy: .9 + rand() * .45});
    return true;
  };

  // 1) Frontage along every pavement edge and along the carried-on roads.
  const edges = [];
  for (const p of surf.sidewalks) for (const r of [p.outer, ...p.holes]) for (let i = 0; i < r.length - 1; i++) edges.push([r[i], r[i + 1]]);
  for (const q of keepout) for (let i = 0; i < 4; i++) edges.push([q[i], q[(i + 1) % 4]]);
  for (const [a, b] of edges) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 6) continue;
    const ux = dx / len, uy = dy / len;
    let nx = -uy, ny = ux; // left normal
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const l = grid.at(mx + nx * 2.5, my + ny * 2.5), r = grid.at(mx - nx * 2.5, my - ny * 2.5);
    if (l !== 0 && r !== 0) continue;
    if (l !== 0) { nx = -nx; ny = -ny; }
    let t = 1;
    while (t < len - 4) {
      let done = false;
      for (let attempt = 0; attempt < 4 && !done; attempt++) {
        const proto = pick(len - t);
        if (!proto) break;
        const cx = a[0] + ux * (t + proto.w / 2) + nx * (1.4 + proto.d / 2);
        const cy = a[1] + uy * (t + proto.w / 2) + ny * (1.4 + proto.d / 2);
        // Local -z (the facade) faces the street: the building's x axis runs along the frontage.
        const ang = Math.atan2(uy, ux);
        if (tryPlace(proto, cx, cy, ang, nx * -uy + ny * ux < 0)) { t += proto.w + .4; done = true; }
      }
      if (!done) t += 2;
    }
  }

  // 2) Fill the block interiors, aligned with the nearest frontage.
  grid.spreadAngles();
  const free = [];
  for (let k = 0; k < grid.cells.length; k++) if (grid.cells[k] === 0) free.push(k);
  for (let n = 0; n < 30000 && free.length; n++) {
    const k = free[Math.floor(rand() * free.length)];
    if (grid.cells[k] !== 0) continue;
    const cx = grid.x0 + (k % grid.w + .5) * CELL, cy = grid.y0 + (Math.floor(k / grid.w) + .5) * CELL;
    const base = Number.isNaN(grid.angle[k]) ? 0 : grid.angle[k];
    for (let attempt = 0; attempt < 4; attempt++) {
      const proto = attempt < 2 ? pick() : pick(16); // smaller blocks squeeze into what is left
      const ang = base + (rand() < .5 ? 0 : Math.PI / 2) * (rand() < .3 ? 1 : 0);
      if (tryPlace(proto, cx, cy, ang, rand() < .5)) break;
    }
  }

  // 3) Instanced drawing, one InstancedMesh per building model.
  const group = new THREE.Group(); scene.add(group);
  const byProto = new Map();
  for (const b of placed) { if (!byProto.has(b.proto)) byProto.set(b.proto, []); byProto.get(b.proto).push(b); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
  for (const [proto, list] of byProto) {
    const mats = proto.materials.map(m => edgeFade(m));
    const mesh = new THREE.InstancedMesh(proto.geo, mats.length > 1 ? mats : mats[0], list.length);
    list.forEach((b, i) => {
      // SUMO angle of local x -> three rotation about y (three z = -SUMO y).
      e.set(0, b.ang + (b.flip ? Math.PI : 0), 0); q.setFromEuler(e);
      p.set(b.cx, LEVEL.ground, -b.cy); s.set(1, b.sy, 1);
      mesh.setMatrixAt(i, m4.compose(p, q, s));
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.userData.count = placed.length;
  group.userData.grid = grid;
  return group;
}
