import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {NodeIO, Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, flatten, join, weld, dequantize, simplify, prune, meshopt, textureCompress} from '@gltf-transform/functions';
import sharp from 'sharp';
import {Matrix4} from 'three';
import {MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier} from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
});
const catalog = JSON.parse(await readFile('src/data/vehicle-catalog.json', 'utf8'));
await mkdir('public/models/traffic', {recursive: true});
const report = [];
// Fix imported authoring scenes that store wheel prototypes and alternative trim at the origin.
function cleanSource(doc, id) {
  const nodes = doc.getRoot().listNodes();
  const byName = name => nodes.find(node => node.getName() === name);
  const remove = names => names.forEach(name => byName(name)?.dispose());
  const material = (name, color, metallic=.05, roughness=.6) => doc.createMaterial(name)
    .setBaseColorFactor([...color,1]).setMetallicFactor(metallic).setRoughnessFactor(roughness);
  function copyNode(source) {
    const copy=doc.createNode(source.getName()).setMatrix(source.getMatrix()).setMesh(source.getMesh());
    for (const child of source.listChildren()) copy.addChild(copyNode(child));
    return copy;
  }
  function placeWheels(names,x,front,rear,y) {
    for (const name of names) {
      const prototype = byName(name);
      const parent = prototype.getParentNode();
      for (const side of [-1,1]) for (const z of [front,rear]) {
        const mount = doc.createNode('Mounted wheel').setTranslation([side*x,-z,y]).setScale([side,1,1]);
        for (const child of prototype.listChildren()) mount.addChild(copyNode(child));
        parent.addChild(mount);
      }
      prototype.dispose();
    }
  }
  if (id === 'fiat-tipo') {
    remove(['Object_5','Object_6','Object_7','Object_8']);
    const strayParts = /^(visionarq|00_-_Porsche)/;
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) if (strayParts.test(p.getMaterial()?.getName() ?? '')) p.dispose();
    }
  }
  if (id === 'suzuki-carry') remove([' Front Li0',' Front Lic']);
  if (id === 'nissan-march') {
    placeWheels(['fmmicra_wheels','fmmicra_tires'],.7,1.40,-1.05,.30);
    remove(['fmmicra_interior_alt','fmmicra_steer_alt','fmmicra_badges_march']);
    const finishes = {
      am5eunew1: [.12,.225,.31], am5eunew1_glass:[.052,.08,.10],
      am5eunew1_chrome:[.4,.43,.46], am5eunew1_mirror:[.3,.32,.34],
      am5eunew1_frontlights:[.75,.78,.82], am5eunew1_badges:[.35,.38,.40],
      tire_01a:[.012,.015,.017],
    };
    for (const m of doc.getRoot().listMaterials()) {
      const color = finishes[m.getName()];
      if (!color) continue;
      m.setBaseColorFactor([...color,1]);
    }
    for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
      if (finishes[prim.getMaterial()?.getName()]) prim.setAttribute('COLOR_0',null);
    }
  }
  if (id === 'renault-fluence') {
    placeWheels(['RF.002','fluence_facelift_wheel'],.73,1.17,-1.32,.34);
    remove(['fluence_wheel','fluence_wheel.001','fluence_bumper_F','fluence_headlight_L','fluence_headlight_R',
      'fluence_headlightglass_L','fluence_headlightglass_R','fluence_underbody','fluence_floor']);
  }
  if (id === 'fiat-uno') {
    const rubber=material('Tyre rubber',[.022,.025,.028]), glazing=material('Glazing',[.04,.068,.082],.25,.22);
    const trim=material('Black trim',[.035,.039,.042]), tail=material('Tail lamps',[.35,.012,.018]);
    for (const node of nodes) {
      const name = node.getName();
      const finish = /pneus/.test(name)?rubber:/vidros|espelho/.test(name)?glazing:/borrachas|grade_plastico/.test(name)?trim:/farol_traseiro/.test(name)?tail:null;
      if(finish) node.getMesh()?.listPrimitives().forEach(p=>p.setMaterial(finish));
    }
  }
  if (id === 'mercedes-benz-c180') {
    const paint=material('Silver paint',[.39,.43,.48],.52,.31), rubber=material('Tyre rubber',[.02,.024,.028]);
    const glazing=material('Glazing',[.055,.08,.094],.32,.24), bright=material('Bright trim',[.70,.73,.75],.42,.3);
    const windows = new Set(['Object_12','Object_14']);
    for (const node of nodes) {
      if (!node.getMesh()) continue;
      const name=node.getName(),wheel=name==='Object_6'||name==='Object_7';
      node.getMesh().listPrimitives().forEach(p=>p.setMaterial(wheel?rubber:windows.has(name)?glazing:name==='Object_41'||name==='Object_5'?bright:paint));
      if (wheel) {
        const matrix = new Matrix4().makeScale(-1,1,1).multiply(new Matrix4().fromArray(node.getWorldMatrix()));
        doc.getRoot().listScenes()[0].addChild(copyNode(node).setMatrix(matrix.toArray()));
      }
    }
  }
}

// Use a coarser simplification only on dense traffic copies with disconnected seams.
function limitTrafficTriangles(count) {
  return doc => {
    const ratio = Math.min(1, 32000 / count());
    if (ratio === 1) return;
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      const position = p.getAttribute('POSITION'), indices = p.getIndices();
      if (p.getMode() !== 4 || !indices || indices.getCount() < 350) continue;
      const target = Math.max(300, 3 * Math.floor(indices.getCount() * ratio / 3));
      if (target >= indices.getCount()) continue;
      const [reduced] = MeshoptSimplifier.simplifySloppy(
        Uint32Array.from(indices.getArray()), Float32Array.from(position.getArray()), 3, null, target, .014,
      );
      if (reduced.length >= 300 && reduced.length < indices.getCount()) {
        p.setIndices(doc.createAccessor().setType('SCALAR').setArray(reduced).setBuffer(position.getBuffer()));
      }
    }
  };
}

for (const car of catalog) {
  const doc = await io.read(`public/models/vehicles/${car.file}`);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const count = () => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s,p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3 * Number(p.getMode() === 4), 0);
  const before = count();
  cleanSource(doc, car.id);
  await doc.transform(dedup(), flatten(), join(), dequantize(), weld(), simplify({simplifier: MeshoptSimplifier, ratio: Math.min(1, 18000 / before), error: 0.005}), limitTrafficTriangles(count), prune(), textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:86}), meshopt({encoder: MeshoptEncoder, level: 'medium'}));
  await io.write(`public/models/traffic/${car.file}`, doc);
  const item = {id: car.id, originalTriangles: before, trafficTriangles: count(), primitives: doc.getRoot().listMeshes().reduce((s,m)=>s+m.listPrimitives().length,0)};
  report.push(item); console.log(JSON.stringify(item));
}
await writeFile('src/data/vehicle-lod-report.json', JSON.stringify(report, null, 2));
