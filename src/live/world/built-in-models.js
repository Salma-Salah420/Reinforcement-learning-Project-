import * as THREE from 'three';
import {mergeGeometries} from './vendor/jsm/utils/BufferGeometryUtils.js';
import {edgeFade} from './edge.js';

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const standard = options => new THREE.MeshStandardMaterial({roughness: .83, ...options});

function painted(geometry, paint) {
  const {r, g, b} = new THREE.Color(paint);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = r;
    colors[i + 1] = g;
    colors[i + 2] = b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const BLOCKS = [
  {w: 15, d: 13, floors: 6, bays: 4, wall: '#ce9259', trim: '#f3c585', roof: '#b87644', shop: 'مخبز', awning: '#2c7772', balconies: true, weight: 5},
  {w: 13, d: 14, floors: 5, bays: 3, wall: '#b95946', trim: '#e9b58b', roof: '#943e33', shop: 'بقالة', awning: '#a95139', balconies: true, weight: 4},
  {w: 17, d: 14, floors: 7, bays: 4, wall: '#6f9ca7', trim: '#c3d7cd', roof: '#426a79', shop: 'صيدلية', awning: '#427254', balconies: true, weight: 4},
  {w: 13, d: 11, floors: 4, bays: 3, wall: '#cca995', trim: '#f4d9b6', roof: '#8b6156', shop: 'قهوة', awning: '#855742', balconies: false, weight: 4},
  {w: 22, d: 16, floors: 10, bays: 6, wall: '#b77e62', trim: '#dfb394', roof: '#75574e', shop: 'فندق', awning: '#334d58', balconies: false, weight: 1},
  {w: 11, d: 11, floors: 3, bays: 3, wall: '#7e9b83', trim: '#d0d5a5', roof: '#506654', shop: 'عصير', awning: '#c18d3c', balconies: true, weight: 3},
];

const ATLAS = 512;
const FRONT = [4, 4, 248, 464];
const SIDE = [260, 4, 248, 464];
const ROOF = [4, 480, 120, 28];
const TRIM = [132, 480, 120, 28];
const PLASTER = [260, 480, 120, 28];

function facade(ctx, [x, y, width, height], block, front) {
  const {wall, trim, floors, awning} = block;
  const bays = front ? block.bays : Math.max(2, block.bays - 1);
  const shopHeight = height * 1.22 / floors;
  const floorHeight = (height - shopHeight) / (floors - 1);
  const bayWidth = width / bays;
  const rect = (color, a, b, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + a, y + b, w, h);
  };
  rect(wall, 0, 0, width, height);
  for (let floor = 0; floor < floors - 1; floor++) {
    const top = floor * floorHeight;
    rect(trim, 0, top + floorHeight * .86, width, Math.max(2, floorHeight * .045));
    for (let bay = 0; bay < bays; bay++) {
      const a = bay * bayWidth;
      const wx = a + bayWidth * .22;
      const wy = top + floorHeight * .19;
      const ww = bayWidth * .56;
      const wh = floorHeight * .55;
      rect(trim, wx - 2, wy - 2, ww + 4, wh + 4);
      rect((floor * 3 + bay) % 6 === 2 ? '#876d48' : '#253f4a', wx, wy, ww, wh);
      rect('#688c96', wx + 2, wy + 2, ww * .38, wh - 4);
      rect(trim, wx + ww * .52, wy, 2, wh);
      if (block.balconies && (front || bay % 2 === 0)) {
        rect('#3d3d37', a + bayWidth * .12, wy + wh * .7, bayWidth * .76, 3);
        for (let rail = 1; rail <= 4; rail++) {
          rect('#3d3d37', a + bayWidth * rail / 5, wy + wh * .7, 2, wh * .32);
        }
      }
    }
  }
  const ground = height - shopHeight;
  rect(front ? '#ad8c6b' : trim, 0, ground, width, shopHeight);
  for (let bay = 0; bay < bays; bay++) {
    const a = bay * bayWidth + bayWidth * .11;
    const opening = bayWidth * .78;
    rect('#293d43', a, ground + shopHeight * .31, opening, shopHeight * .62);
    rect('#ab8d5b', a + 3, ground + shopHeight * .47, opening * .42, shopHeight * .39);
    rect(trim, a + opening * .53, ground + shopHeight * .31, 2, shopHeight * .62);
  }
  if (front) {
    rect(awning, 0, ground + shopHeight * .04, width, shopHeight * .27);
    rect('#f4dfad', 0, ground + shopHeight * .29, width, 2);
    ctx.fillStyle = '#fff0c9';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(block.shop, x + width / 2, y + ground + shopHeight * .19);
  }
}

function atlasBox(geo, regions) {
  const uv = geo.attributes.uv;
  for (let face = 0; face < 6; face++) {
    const [x, y, w, h] = regions[face];
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (x + 2 + uv.getX(i) * (w - 4)) / ATLAS,
        1 - (y + 2 + (1 - uv.getY(i)) * (h - 4)) / ATLAS);
    }
  }
  return geo;
}

export function builtInBuildings() {
  return BLOCKS.map((block, i) => {
    const {w, d, floors, roof, trim, wall, weight} = block;
    const h = floors * 3.15;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = ATLAS;
    const ctx = canvas.getContext('2d');
    facade(ctx, FRONT, block, true);
    facade(ctx, SIDE, block, false);
    for (const [region, color] of [[ROOF, roof], [TRIM, trim], [PLASTER, wall]]) {
      ctx.fillStyle = color;
      ctx.fillRect(...region);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const parts = [atlasBox(box(w - .36, h, d - .36, 0, h / 2, 0),
      [SIDE, SIDE, ROOF, PLASTER, SIDE, FRONT])];
    const detail = (geo, region) => parts.push(atlasBox(geo, Array(6).fill(region)));
    detail(box(w, .42, d, 0, h + .15, 0), TRIM);
    detail(box(w * .29, 1.35, d * .25, w * .19, h + .99, d * .15), PLASTER);
    detail(box(w * .31, .22, d * .27, w * .19, h + 1.73, d * .15), ROOF);
    if (block.balconies) {
      for (let floor = 1; floor < floors; floor++) {
        detail(box(w * .88, .18, .62, 0, (floor + .12) * 3.15, -d / 2 + .31), TRIM);
      }
    }
    return {name: 'dokki-block-' + i, geo: mergeGeometries(parts),
      materials: [standard({map})], w, d, h: h + 1.84, weight};
  });
}

export function builtInTrees() {
  const material = standard({vertexColors: true});
  return ['#417b42', '#659642', '#2f6c4d', '#4f853c'].map((green, i) => {
    const trunk = new THREE.CylinderGeometry(.10, .15, 2.35, 6).translate(0, 1.175, 0);
    const crown = new THREE.IcosahedronGeometry(1, 1);
    const leaf = (x, y, z, size, color) =>
      painted(crown.clone().scale(size, size * 1.07, size).translate(x, y, z), color);
    const geo = mergeGeometries([
      painted(trunk, '#775540').toNonIndexed(),
      leaf(0, 3.15, 0, 1.24, green),
      leaf(-.88, 2.72, .20, .82, green),
      leaf(.78, 2.95, -.48, .91, green),
      leaf(.31, 3.76, .23, .72, new THREE.Color(green).multiplyScalar(1.3)),
    ]);
    return {name: 'street-tree-' + i, geo, materials: [material]};
  });
}

const VEHICLES = {
  car: {w: .40, h: .33, start: .24, end: .74, taper: .66, colors: ['#cf5b4c', '#f3d790', '#d9dce5', '#547689', '#538168', '#df9c40']},
  suv: {w: .44, h: .40, start: .20, end: .86, taper: .78, colors: ['#3c7a91', '#536b53', '#c1a279', '#93413d']},
  van: {w: .39, h: .43, start: .14, end: .90, taper: .90, colors: ['#f0dfbe', '#a6b6c0', '#cc7651']},
  bus: {w: .26, h: .34, start: .06, end: .94, taper: .97, colors: ['#deb34c', '#5a9699']},
  truck: {w: .36, h: .40, start: .10, end: .43, taper: .87, colors: ['#b07a55', '#527c9a', '#97a186']},
};

function taperTop(geo, factor) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * factor);
      pos.setZ(i, pos.getZ(i) * factor);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function builtInVehicles() {
  const material = edgeFade(standard({vertexColors: true, roughness: .58}));
  const protos = {};
  for (const [kind, p] of Object.entries(VEHICLES)) {
    protos[kind] = p.colors.map((color, i) => {
      const {w, h, taper, start, end} = p;
      const length = end - start;
      const midpoint = (start + end) / 2;
      const belt = h * .56;
      const parts = [];
      const add = (geo, paint) => parts.push(painted(geo, paint));
      const cube = (paint, ...dims) => add(box(...dims), paint);
      add(taperTop(new THREE.BoxGeometry(w, belt, .97), .94).translate(0, belt / 2 + .044, .5), color);
      add(taperTop(new THREE.BoxGeometry(w * .92, h * .45, length), taper)
        .translate(0, belt + .044 + h * .21, midpoint), '#294551');
      cube(color, w * .93 * taper, .025, length * taper, 0, h + .044, midpoint);
      if (kind === 'truck') {
        cube('#636b6b', w * .91, .065, .48, 0, belt + .05, .73);
      } else if (kind !== 'car') {
        const bays = kind === 'bus' ? 5 : 2;
        for (let pane = 1; pane <= bays; pane++) {
          for (const sign of [-1, 1]) {
            cube(color, .018, h * .35, .021, sign * w * .44, h * .79 + .04, start + length * pane / (bays + 1));
          }
        }
      }
      cube('#31363c', w * .32, .04, .019, 0, belt * .57 + .044, .018);
      for (const sign of [-1, 1]) {
        cube('#fff3c9', w * .21, .034, .022, sign * w * .32, belt * .73 + .044, .021);
        cube('#ae3230', w * .19, .034, .022, sign * w * .32, belt * .67 + .044, .98);
        for (const z of [.20, .80]) {
          const wheel = new THREE.CylinderGeometry(.072, .072, .054, 8)
            .rotateZ(Math.PI / 2).translate(sign * w * .43, .072, z);
          add(wheel, '#23292d');
          const rim = new THREE.CylinderGeometry(.036, .036, .007, 8)
            .rotateZ(Math.PI / 2).translate(sign * (w * .43 + .028), .072, z);
          add(rim, '#aab1b1');
        }
      }
      return {name: 'built-in-' + kind + '-' + i, geo: mergeGeometries(parts), material};
    });
  }
  return {protos};
}
