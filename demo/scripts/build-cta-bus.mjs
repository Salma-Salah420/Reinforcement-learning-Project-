import * as THREE from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {NodeIO} from '@gltf-transform/core';
import {readFile, writeFile} from 'node:fs/promises';
import sharp from 'sharp';

// Three's exporter uses FileReader for the final binary Blob.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(data => {this.result = data; this.onloadend?.();});
  }
};
const bus = new THREE.Group();
bus.name = 'Cairo CTA MCV C120 reference reconstruction';
const mat = (name,color,metalness=0,roughness=.52) =>
  new THREE.MeshStandardMaterial({name,color,metalness,roughness});
const blue=mat('CTA blue',0x1765a4,.27), deep=mat('Lower trim',0x174577), cream=mat('Off-white roof',0xe7ece7,.1);
const rubber=mat('Rubber',0x171a1e,0,.95), dark=mat('Black seals',0x17222a,0,.84);
const glass=mat('Tinted glazing',0x334958,.36,.23), chrome=mat('Brushed hubs',0xa0a8ac,.6,.35);
const white=mat('Headlight reflectors',0xecedf0,.25,.24), red=mat('Tail lamps',0xa62421,.13), amber=mat('Amber marker lights',0xa95f1f);
const decal=mat('CTA decal',0xffffff), route=mat('Route display',0xffffff);
function mesh(name,geometry,material,x,y,z,rx=0,ry=0,rz=0) {
  const object=new THREE.Mesh(geometry,material);
  object.name=name;object.position.set(x,y,z);object.rotation.set(rx,ry,rz);
  bus.add(object);return object;
}
function box(name,material,x,y,z,w,h,l,r=0) {
  return mesh(name,r?new RoundedBoxGeometry(w,h,l,2,r):new THREE.BoxGeometry(w,h,l),material,x,y,z);
}

// Length 11.8 m, 2.5 m body, two axles and low entry doors.
box('Chassis',dark,0,.49,0,1.9,.22,11.12,.09);
box('Waist and blue body',blue,0,1.43,0,2.49,.89,11.78,.12);
box('Window pillars and lining',dark,0,2.29,-.05,2.44,1.14,11.58,.12);
box('Curved roof cap',cream,0,2.96,-.02,2.49,.34,11.77,.16);
box('Rooftop HVAC cover',cream,0,3.148,-1.78,1.63,.18,2.5,.07);
for (const z of [-2.54,-2.37,-2.20,-2.03,-1.86]) box('HVAC louvre',dark,0,3.242,z,1.22,.012,.037);
const axles=[-3.46,3.02];
for(const x of [-1,1]) {
  for(let i=0;i<3;i++){
    const span=[[-5.77,-4.04],[-2.87,2.43],[3.61,5.78]][i];
    const middle=(span[0]+span[1])/2;
    box('Skirt panel',i===1?blue:deep,x*1.195,.76,middle,.11,.52,span[1]-span[0],.04);
  }
  for(const z of axles) {
    mesh('Tyre',new THREE.CylinderGeometry(.52,.52,.28,28),rubber,x*1.05,.52,z,0,0,Math.PI/2);
    mesh('Rim',new THREE.CylinderGeometry(.326,.326,.035,24),chrome,x*1.205,.52,z,0,0,Math.PI/2);
    mesh('Hub',new THREE.CylinderGeometry(.16,.16,.07,18),deep,x*1.23,.52,z,0,0,Math.PI/2);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      mesh('Wheel fastener',new THREE.CylinderGeometry(.025,.025,.019,8),chrome,x*1.27,.52+.22*Math.sin(a),z+.22*Math.cos(a),0,0,Math.PI/2);
    }
  }
  const panes=x===1?[-4.82,-3.37,-1.90,.96,2.42,3.88]:[-4.81,-3.37,-1.92,-.47,.99,2.44,4.03];
  for(const z of panes) {
    box('Passenger window',glass,x*1.229,2.33,z,.033,.85,1.32,.014);
    box('Sliding window rail',chrome,x*1.247,2.49,z,.013,.031,1.28);
    box('Window sill',dark,x*1.249,1.89,z,.028,.046,1.39);
  }
  for(const z of [-4.8,-1.1,2.3,5.3]) box('Side marker',amber,x*1.255,1.09,z,.029,.079,.17,.012);
  mesh('CTA fleet lettering',new THREE.PlaneGeometry(2.86,.51),decal,x*1.254,1.46,x===1?-2.48:1.59,0,x*Math.PI/2);
  for(let i=0;i<9;i++) box('Engine grille slot',dark,x*1.253,1.01+i*.061,-5.08,.012,.022,.95);
}
for(const z of [-.47,4.92]){
  box('Glazed double door surround',dark,1.253,1.62,z,.102,2.25,1.29,.038);
  for(const sign of [-1,1]){
    box('Blue lower door panel',blue,1.309,.81,z+.31*sign,.042,.49,.58,.018);
    box('Door glazing',glass,1.311,1.93,z+.31*sign,.029,1.64,.55,.014);
    box('Door rail',chrome,1.332,1.46,z+.31*sign,.025,.039,.49);
  }
  box('Entry step',chrome,1.282,.51,z,.17,.053,1.2);
}
box('Front blue moulding',blue,0,1.39,5.81,2.46,.75,.27,.12);
box('Front bumper',deep,0,.76,5.85,2.51,.38,.28,.13);
box('Windshield surround',dark,0,2.28,5.79,2.39,1.12,.23,.11);
box('Panoramic windscreen',glass,0,2.19,5.918,2.22,.77,.037,.018);
mesh('Destination panel',new THREE.PlaneGeometry(1.61,.218),route,0,2.704,5.918);
box('Grille',dark,0,1.008,5.998,1.28,.22,.025,.011);
for(let i=0;i<4;i++)box('Grille slat',chrome,0,.932+.045*i,6.015,1.19,.012,.009);
for(const side of [-1,1]){
  box('Headlamp housing',dark,.89*side,1.16,5.962,.51,.255,.052,.023);
  box('Headlamp',white,.89*side,1.18,6.001,.39,.13,.025,.012);
  box('Indicator',amber,1.07*side,1.056,5.996,.11,.09,.024,.012);
  box('Mirror arm',dark,1.30*side,2.45,5.61,.23,.059,.07);
  box('Mirror casing',dark,1.42*side,2.3,5.65,.14,.41,.19,.065);
  box('Mirror face',chrome,1.42*side,2.3,5.549,.096,.32,.013);
  mesh('Windshield wiper',new THREE.BoxGeometry(.64,.027,.019),dark,side*.51,1.91,5.949,0,0,-.27*side);
  box('Rear lamp trim',dark,.99*side,1.15,-5.929,.25,.55,.056,.026);
  box('Rear lamp',red,.99*side,1.25,-5.963,.16,.25,.035,.01);
  box('Rear indicator',amber,.99*side,1.04,-5.963,.16,.09,.035,.01);
}
box('Rear window',glass,0,2.32,-5.854,2.02,.69,.037,.018);
box('Rear bumper',deep,0,.75,-5.855,2.5,.34,.24,.09);
box('Rear access hatch',blue,0,1.38,-5.917,1.78,.82,.06,.025);
for(let i=0;i<8;i++)box('Rear engine vent',dark,0,1.17+i*.043,-5.957,1.08,.016,.011);
for(const z of [-6.015,6.016])box('Registration plate',white,0,.76,z,.43,.13,.018,.009);

const exporter = new GLTFExporter();
const data = await exporter.parseAsync(bus,{binary:true});
const io = new NodeIO();
const doc = await io.readBinary(new Uint8Array(data));
const applyDecal = async (name,svg) => {
  const image = await sharp(Buffer.from(svg)).png().toBuffer();
  const texture=doc.createTexture(name).setMimeType('image/png').setImage(image);
  doc.getRoot().listMaterials().find(m=>m.getName()===name).setBaseColorTexture(texture);
};
await applyDecal('CTA decal', '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="125"><rect width="700" height="125" fill="#1765a4"/><path d="M20 89 Q70 81 115 30 Q145 12 174 14 Q135 28 113 55 Q77 93 20 89 M40 103 Q84 104 132 63 Q106 113 40 103" fill="#fff"/><text x="195" y="59" fill="#fff" font-family="Arial" font-weight="bold" font-size="45">CTA</text><text x="195" y="94" fill="#fff" font-family="Arial" font-weight="bold" font-size="24">CAIRO TRANSPORT AUTHORITY</text></svg>');
await applyDecal('Route display', '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="76"><rect width="560" height="76" rx="5" fill="#101619"/><text x="280" y="54" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="40" fill="#f3c66b">26   ABDEL MONEIM RIAD</text></svg>');
const file='cta-mcv-c120.glb';
await io.write('public/models/vehicles/'+file,doc);
const catalog=JSON.parse(await readFile('src/data/vehicle-catalog.json','utf8')).filter(c=>c.id!=='cta-mcv-c120');
catalog.push({id:'cta-mcv-c120',brand:'MCV',model:'C120 · Cairo CTA',category:'bus',file,bytes:data.byteLength,paint:{materials:[],textured:true,confidence:'high'},credit:{author:'Galaa Digital Twin',authorUrl:'https://gate.ahram.org.eg/News/2108785.aspx',license:'Project reconstruction',sourceName:'Cairo CTA MCV C120 — reference reconstruction',sourceUrl:'https://gate.ahram.org.eg/News/2108785.aspx'}});
await writeFile('src/data/vehicle-catalog.json',JSON.stringify(catalog,null,2)+'\n');
