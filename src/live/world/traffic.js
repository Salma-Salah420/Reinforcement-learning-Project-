// Vehicles and signals driven by the live SUMO snapshot (/state).
// Vehicles use an optional local model pack or built-in meshes. Both follow SUMO positions and headings.
import * as THREE from 'three';
import {FBXLoader} from './vendor/jsm/loaders/FBXLoader.js';
import {mergeGeometries} from './vendor/jsm/utils/BufferGeometryUtils.js';
import {edgeFade} from './edge.js';
import {builtInVehicles} from './built-in-models.js';
import {depth, LEVEL} from './roads.js';

// Which objects of the pack play which role. "front" is the model axis the nose points along.
export const VEHICLE_MODELS = {
  car: ['Object554', 'Object557', 'Object563', 'Object564', 'Object565', 'Object566', 'Object567', 'Object568', 'Object569', 'Object570'],
  suv: ['car_a01_002', 'car_a02_002', 'car_a01_003', 'car_a02_003'],
  van: ['Object545', 'Object546', 'Object547', 'Object548', 'Object549', 'Object550', 'Object551', 'Object552'],
  bus: ['truck_a03_001', 'truck_a04_001'],  // no bus in the car pack yet
  truck: ['truck_a03_001', 'truck_a04_001', 'car_a03_001'],
};
export const MODEL_FRONT = {}; // filled by orientation checks: name -> '+z' | '-z' | '+x' | '-x'

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function kindOf(id, type) {
  if (/bus/i.test(type)) return 'bus';
  if (/truck|trailer|delivery/i.test(type)) return 'truck';
  const r = hash(id) % 100;
  return r < 62 ? 'car' : r < 84 ? 'suv' : 'van';
}

/** Bake one pack object into a single geometry: nose along -z, front bumper at z = 0,
 *  wheels on y = 0, length 1 (scaled per vehicle at draw time). */
function bake(object, front) {
  object.updateMatrixWorld(true);
  const parts = [];
  object.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    parts.push(g.index ? g.toNonIndexed() : g);
  });
  if (!parts.length) return null;
  const g = mergeGeometries(parts, false);
  g.computeBoundingBox();
  const s = new THREE.Vector3(); g.boundingBox.getSize(s);
  const alongX = s.x > s.z;
  const f = front || (alongX ? '+x' : '+z');
  // Rotate so the nose points to -z.
  const yaw = {'+z': Math.PI, '-z': 0, '+x': Math.PI / 2, '-x': -Math.PI / 2}[f];
  g.rotateY(yaw);
  g.computeBoundingBox();
  const b = g.boundingBox, len = b.max.z - b.min.z;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -b.min.z);
  g.scale(1 / len, 1 / len, 1 / len);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export async function loadVehicles(url, atlas, onProgress, {requireOriginal = false} = {}) {
  // Both packs use the same palette. Resolve their embedded relative texture names locally.
  const manager = new THREE.LoadingManager();
  if (atlas?.image?.src) manager.setURLModifier(path =>
    /\/color_(512x512|1024x1024)\.jpg$/i.test(path) ? atlas.image.src : path);
  const root = await new FBXLoader(manager).loadAsync(url, onProgress);
  const shared = edgeFade(new THREE.MeshStandardMaterial({map: atlas, color: atlas ? '#ffffff' : '#9aa3a8', roughness: .5, metalness: .2}));
  const protos = {};
  for (const [kind, names] of Object.entries(VEHICLE_MODELS)) {
    protos[kind] = [];
    for (const name of names) {
      const obj = root.getObjectByName(name);
      if (!obj) continue;
      const geo = bake(obj, MODEL_FRONT[name]);
      if (geo) protos[kind].push({name, geo, material: shared});
    }
  }
  const missing = Object.keys(protos).filter(kind => !protos[kind].length);
  if (requireOriginal && !protos.car.length) throw new Error('تعذّر تحميل عربيات عرض علي.');
  if (missing.length && !requireOriginal) {
    const fallback = builtInVehicles();
    for (const kind of missing) protos[kind] = fallback.protos[kind];
  }
  return {protos};
}

export class Traffic {
  constructor(scene, vehicles, net) {
    this.scene = scene; this.v = vehicles; this.net = net;
    this.meshes = new Map(); // proto name -> InstancedMesh
    this.prev = new Map(); this.cur = null; this.arrival = 0; this.frame = 100;
    this.signals = buildSignals(scene, net);
    this.poses = new Map();
  }
  mesh(proto, need) {
    let m = this.meshes.get(proto.name);
    if (!m || m.instanceMatrix.count < need) {
      if (m) { this.scene.remove(m); m.dispose(); }
      m = new THREE.InstancedMesh(proto.geo, proto.material, Math.max(need, 64));
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      this.scene.add(m); this.meshes.set(proto.name, m);
    }
    return m;
  }
  update(state, now) {
    if (state.runId !== this.cur?.runId || state.time !== this.cur?.time || state.loading !== this.cur?.loading) {
      this.prev.clear();
      if (state.runId === this.cur?.runId) {
        for (const c of this.cur?.cars || []) this.prev.set(c[0], c);
      }
      this.frame = Math.max(60, Math.min(400, now - this.arrival));
      this.cur = state; this.arrival = now;
      this.signals.update(state.lightString);
    }
    const cars = this.cur?.cars || [];
    const k = Math.min(1, (now - this.arrival) / this.frame);
    const buckets = new Map();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    this.poses.clear();
    for (const c of cars) {
      const [id, x, y, a, len, width, type, , z] = c;
      const o = this.prev.get(id);
      const lerp = o && Math.hypot(o[1] - x, o[2] - y) < 14;
      const px = lerp ? o[1] + (x - o[1]) * k : x, py = lerp ? o[2] + (y - o[2]) * k : y;
      const ang = (lerp ? o[3] + ((((a - o[3]) + 540) % 360) - 180) * k : a) * Math.PI / 180;
      const zz = lerp && o[8] !== undefined ? o[8] + ((z || 0) - o[8]) * k : (z || 0);
      const kind = kindOf(id, type);
      const list = this.v.protos[kind]?.length ? this.v.protos[kind] : this.v.protos.car;
      const proto = list[hash(id) % list.length];
      const h = zz < -.005 ? depth(zz) : LEVEL.asphalt;
      e.set(0, -ang, 0, 'YXZ'); q.setFromEuler(e);
      p.set(px, h, -py); s.setScalar(len);
      m4.compose(p, q, s);
      if (!buckets.has(proto)) buckets.set(proto, []);
      buckets.get(proto).push(m4.clone());
      this.poses.set(id, {x: px, y: py, h, ang, len, kind, lane: c[10]});
    }
    for (const [name, m] of this.meshes) m.count = 0;
    for (const [proto, mats] of buckets) {
      const m = this.mesh(proto, mats.length);
      mats.forEach((mm, i) => m.setMatrixAt(i, mm));
      m.count = mats.length; m.instanceMatrix.needsUpdate = true;
    }
    this.signals.tick(now);
  }
}

// ---------- Signals: one pole per signalised approach, one 3-lamp head per movement ----------
const ON = {red: '#ff2a1f', amber: '#ffb21a', green: '#25f06a'}, OFF = {red: '#3a1210', amber: '#3a2a0c', green: '#0d2c17'};
function lamp(ch) {
  if (!ch) return 'off';
  if (ch === 'G' || ch === 'g') return 'green';
  if (ch === 'y' || ch === 'Y') return 'amber';
  if (ch === 'u') return 'redamber';
  if (ch === 'r' || ch === 's') return 'red';
  return 'off';
}
function buildSignals(scene, net) {
  const group = new THREE.Group(); scene.add(group);
  const pole = edgeFade(new THREE.MeshStandardMaterial({color: '#2b2f31', roughness: .5, metalness: .6}));
  const body = edgeFade(new THREE.MeshStandardMaterial({color: '#151718', roughness: .6}));
  const stripe = edgeFade(new THREE.MeshStandardMaterial({color: '#f1efe6', roughness: .6}));
  const bulbGeo = new THREE.SphereGeometry(.12, 14, 10), box = new THREE.BoxGeometry(1, 1, 1);
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const bulbs = [];
  const put = (parent, geo, m, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; parent.add(o); return o;
  };
  for (const ap of net.approaches) {
    const g = new THREE.Group();
    const [x, y] = ap.pole;
    g.position.set(x, LEVEL.walk, -y);
    g.rotation.y = -ap.heading * Math.PI / 180; // local +z faces oncoming drivers
    group.add(g);
    put(g, new THREE.CylinderGeometry(.09, .11, 4.4, 10), pole, 0, 2.2, 0);
    put(g, new THREE.CylinderGeometry(.16, .18, .12, 12), pole, 0, .06, 0);
    for (let i = 0; i < 3; i++) put(g, new THREE.CylinderGeometry(.115, .115, .22, 10), stripe, 0, .3 + i * .45, 0);
    ap.heads.forEach((head, i) => {
      const lx = (i - (ap.heads.length - 1) / 2) * .6;
      put(g, box, stripe, lx, 3.75, .02, .56, 1.5, .03);
      put(g, box, body, lx, 3.75, .14, .4, 1.3, .22);
      [['red', 4.15], ['amber', 3.75], ['green', 3.35]].forEach(([color, yy]) => {
        const m = new THREE.MeshBasicMaterial({color: OFF[color]});
        put(g, bulbGeo, m, lx, yy, .27);
        put(g, new THREE.CylinderGeometry(.15, .15, .14, 12, 1, true, 0, Math.PI), body, lx, yy + .03, .33, 1, 1, 1).rotation.set(Math.PI / 2, 0, 0);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, color: ON[color], transparent: true,
          depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0}));
        glow.position.set(lx, yy, .32); glow.scale.set(1.1, 1.1, 1); g.add(glow);
        bulbs.push({link: head.links[0], color, m, glow});
      });
    });
  }
  return {
    group,
    update(lights) {
      if (!lights) return;
      for (const b of bulbs) {
        const st = lamp(lights[b.link]);
        const on = b.color === 'red' ? st === 'red' || st === 'redamber' : b.color === 'amber' ? st === 'amber' || st === 'redamber' : st === 'green';
        b.m.color.set(on ? ON[b.color] : OFF[b.color]);
        b.glow.material.opacity = on ? .85 : 0;
      }
    },
    tick() {},
  };
}
