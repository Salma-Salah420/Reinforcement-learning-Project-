import {useEffect, useMemo, useRef} from 'react';
import {type ThreeEvent, useFrame, useThree} from '@react-three/fiber';
import {Line, useTexture} from '@react-three/drei';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {network} from '../data/network';
import world from '../data/world.json';
import {roadGroup, pointAlong} from '../model';
import {clock, useDemo} from '../store';
import {surfaceTexture} from './UrbanDetails';

type PolygonShape = {points: number[][]; holes?: number[][][]};
const [west, north, east, south] = network.bounds;
const [contextWest, contextNorth, contextEast, contextSouth] = world.contextBounds;
const roadList = network.roads.filter(r => r.layer >= 0 && r.tags.cutting !== 'yes');
const waterLevel = -2.15;

function rectangle(x1:number,z1:number,x2:number,z2:number) {
  return [[x1,z1],[x2,z1],[x2,z2],[x1,z2]];
}
export function worldGeometry({points, holes=[]}: PolygonShape) {
  const toShape = (ring:number[][]) => ring.map(([x,z])=>new THREE.Vector2(x,-z));
  const shape = new THREE.Shape(toShape(points));
  shape.holes.push(...holes.map(h=>new THREE.Path(toShape(h))));
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  const position=geometry.attributes.position;
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,position.getX(i),-position.getZ(i));
  return geometry;
}
function mergePolygons(shapes:PolygonShape[]) {
  const parts=shapes.map(worldGeometry);
  const merged=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  return merged;
}

export function FlatContext() {
  const {gl}=useThree();
  const geometry=useMemo(()=>{
    const mesh=worldGeometry({
      points:rectangle(contextWest,contextNorth,contextEast,contextSouth),
      holes:[rectangle(west,north,east,south)],
    });
    const p=mesh.attributes.position,uv=mesh.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,
      (p.getX(i)-contextWest)/(contextEast-contextWest),
      1-(p.getZ(i)-contextNorth)/(contextSouth-contextNorth));
    return mesh;
  },[]);
  const map=useTexture('/basemap/galaa-context.svg');
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  useEffect(()=>{
    gl.domElement.dataset.contextMap='flat';
    return ()=>{delete gl.domElement.dataset.contextMap; geometry.dispose();};
  },[gl,geometry]);
  return <mesh geometry={geometry} position-y={-.24} name="Flat OSM context" raycast={()=>{}}>
    <meshBasicMaterial map={map} toneMapped={false} fog={false}/>
  </mesh>;
}

function closestRoad({x,z}:THREE.Vector3) {
  let best=Infinity, selection=-1;
  for (const road of roadList) {
    const group=roadGroup(road.name);
    if(group<0) continue;
    for(let i=1;i<road.points.length;i++) {
      const [ax,az]=road.points[i-1],[bx,bz]=road.points[i];
      const dx=bx-ax,dz=bz-az;
      const fraction=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1);
      const distance=Math.hypot(x-ax-fraction*dx,z-az-fraction*dz);
      if(distance<best && distance<road.width/2+.4){best=distance;selection=group;}
    }
  }
  return selection;
}
const textureBase='/materials/Asphalt012_1K-JPG_';
function acquireRepeating(asset:THREE.Texture,repeat:number,useColorSpace:boolean) {
  const texture=asset.clone();
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.setScalar(repeat);
  texture.anisotropy=4;
  if(useColorSpace) texture.colorSpace=THREE.SRGBColorSpace;
  texture.needsUpdate=true;
  return texture;
}
export function UrbanSurfaces() {
  const lanes=useDemo(s=>s.layers.lanes), flows=useDemo(s=>s.layers.flows), selected=useDemo(s=>s.selected);
  const assets=useTexture([`${textureBase}Color.jpg`,`${textureBase}NormalGL.jpg`,`${textureBase}Roughness.jpg`]);
  const [asphaltMap, normalMap, roughnessMap]=useMemo(()=>assets.map((t,i)=>acquireRepeating(t,1/3.4,i===0)),[assets]);
  const [land,asphalt,markings,paving,medians,shorewalk]=useMemo(()=>[world.land,world.asphalt,world.markings,world.paving,world.medians,world.shorewalk].map(mergePolygons),[]);
  const pavingMap=useMemo(()=>surfaceTexture('paving'),[]);
  const grassMap=useMemo(()=>surfaceTexture('grass'),[]);
  const groundMap=useMemo(()=>surfaceTexture('ground'),[]);
  const lineTexture=useMemo(()=>surfaceTexture('paint'),[]);
  useEffect(()=>()=> {
    [asphaltMap,normalMap,roughnessMap,pavingMap,groundMap,lineTexture,grassMap].forEach(t=>t.dispose());
    [land,asphalt,markings,paving,medians,shorewalk].forEach(g=>g.dispose());
  },[asphaltMap,normalMap,roughnessMap,pavingMap,groundMap,lineTexture,grassMap,land,asphalt,markings,paving,medians,shorewalk]);
  function onRoadClick(event:ThreeEvent<MouseEvent>){
    if(event.delta>=5) return;
    const group=closestRoad(event.point);
    if(group>=0){event.stopPropagation();useDemo.getState().select(group);}
  }
  return <>
    <mesh geometry={land} position-y={-.08} receiveShadow name="Study ground"><meshStandardMaterial map={groundMap} color="#baa994" roughness={1}/></mesh>
    <mesh geometry={asphalt} position-y={.10} receiveShadow onClick={onRoadClick} name="Continuous road surface">
      <meshStandardMaterial map={asphaltMap} normalMap={normalMap} roughnessMap={roughnessMap} normalScale={[.48,.48]} color="#c3c5ba" roughness={.98}/>
    </mesh>
    <mesh geometry={paving} position-y={.18} receiveShadow name="Paved pedestrian edges">
      <meshStandardMaterial map={pavingMap} color="#d7cbb5" roughness={.96}/>
    </mesh>
    <mesh geometry={medians} position-y={.195} receiveShadow name="Planted traffic islands">
      <meshStandardMaterial map={grassMap} color="#7d8959" roughness={1}/>
    </mesh>
    <mesh geometry={shorewalk} position-y={.205} receiveShadow name="Nile shorewalk">
      <meshStandardMaterial map={pavingMap} color="#c6c0ab" roughness={.91}/>
    </mesh>
    <mesh geometry={markings} position-y={.124} visible={lanes} receiveShadow name="Road paint">
      <meshStandardMaterial map={lineTexture} color="#e4dec8" roughness={.97}/>
    </mesh>
    {flows&&network.roads.filter(r=>r.tags.cutting!=='yes'&&(r.layer<0||r.tags.highway==='primary')).map(r=>{
      const group=roadGroup(r.name);
      return <Line key={r.id+'-'+r.segment} points={r.points.map(([x,z])=>[x,.28,z])}
        color={r.layer<0?'#7a91a2':group===selected?'#72e3b2':group===1?'#e7b86c':'#62bbca'}
        dashed={r.layer<0} dashSize={2} gapSize={2} lineWidth={group===selected?2.2:1.3} transparent opacity={group===selected?.85:.45}/>;
    })}
  </>;
}

function wallGeometry(paths:number[][][],top:number,bottom:number){
  const vertices:number[]=[],indices:number[]=[],uvs:number[]=[];
  for(const points of paths){
    const start=vertices.length/3;
    let length=0;
    points.forEach(([x,z],i)=>{
      if(i) length+=Math.hypot(x-points[i-1][0],z-points[i-1][1]);
      vertices.push(x,top,z,x,bottom,z);
      uvs.push(length,top,length,bottom);
      if(i){const v=start+2*i;indices.push(v-2,v-1,v,v,v-1,v+1);}
    });
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

const waterVertex=`
varying vec3 vPosition;
void main(){
  vPosition=(modelMatrix*vec4(position,1.0)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
const waterFragment=`
uniform float time;
uniform vec3 deep, shallow, sky, sunColor, contextWater;
uniform vec4 bridge, studyBounds;
varying vec3 vPosition;
vec2 wave(vec2 p, vec2 direction, float frequency, float speed, float amplitude) {
  return direction*(frequency*amplitude*cos(dot(p,direction)*frequency+time*speed));
}
float randomCell(vec2 cell) {
  vec3 h=fract(vec3(cell.xyx)*.1031);
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float valueNoise(vec2 p) {
  vec2 cell=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(randomCell(cell),randomCell(cell+vec2(1,0)),f.x),
             mix(randomCell(cell+vec2(0,1)),randomCell(cell+vec2(1,1)),f.x),f.y);
}
void main(){
  vec2 world=vPosition.xz;
  vec2 warp=vec2(valueNoise(world*.061),valueNoise(world*.053+vec2(4,8)));
  vec2 p=world+warp*5.7;

  vec2 broad=wave(p,vec2(.985,.172),.68,-1.24,.207)
    +wave(p,vec2(.48,.877),.93,-1.03,.11)
    +wave(p,vec2(-.75,.661),1.31,-1.51,.052);
  vec2 small=wave(p,vec2(.72,.694),2.22,-1.76,.071)
    +wave(p,vec2(-.37,.929),3.35,-2.56,.037)
    +wave(p,vec2(.94,-.341),5.55,-2.79,.019);
  float ripple=mix(.92,.32,smoothstep(125.0,390.0,distance(cameraPosition,vPosition)));
  vec3 normal=normalize(vec3(-broad.x-small.x*ripple,1.0,-broad.y-small.y*ripple));
  vec3 eye=normalize(cameraPosition-vPosition);
  vec3 refl=reflect(-eye,normal);
  float fresnel=.098+.67*pow(1.0-clamp(dot(normal,eye),0.0,1.0),3.3);
  float lift=smoothstep(.02,.85,refl.y);
  float wind=valueNoise(world*.039+vec2(0.0,-time*.057));
  vec3 base=mix(deep,shallow,.34+.24*wind+.24*broad.x);
  vec3 reflected=mix(sky*.46,sky,lift);
  vec3 sun=normalize(vec3(-.52,.81,.27));
  float glint=pow(max(0.0,dot(refl,sun)),91.0)*(.15+.20*wind);
  glint+=pow(max(0.0,dot(refl,sun)),22.0)*.035;
  vec3 color=mix(base,reflected,fresnel)+sunColor*glint;
  vec2 axis=bridge.zw-bridge.xy;
  float along=dot(world-bridge.xy,axis)/dot(axis,axis);
  float underDeck=distance(world,bridge.xy+axis*clamp(along,0.0,1.0));
  float shadow=(1.0-smoothstep(6.0,10.0,underDeck))*smoothstep(-.02,.03,along)*(1.0-smoothstep(.94,1.05,along));
  color*=1.0-shadow*.42;
  float border=min(min(world.x-studyBounds.x,studyBounds.z-world.x),min(world.y-studyBounds.y,studyBounds.w-world.y));
  color=mix(contextWater,color,smoothstep(0.0,22.0,border));
  gl_FragColor=vec4(color,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function NileWater(){
  const {gl}=useThree();
  const material=useRef<THREE.ShaderMaterial>(null);
  const geometry=useMemo(()=>mergePolygons(network.waters),[]);
  const uniforms=useMemo(()=>({
    time:{value:0},
    deep:{value:new THREE.Color('#214d50')},
    shallow:{value:new THREE.Color('#4a7777')},
    sky:{value:new THREE.Color('#a7ccdf')},
    sunColor:{value:new THREE.Color('#f9ead4')},
    contextWater:{value:new THREE.Color('#315767')},
    bridge:{value:new THREE.Vector4(65,-15,197,-49)},
    studyBounds:{value:new THREE.Vector4(west,north,east,south)},
  }),[]);
  const banks=useMemo(()=>wallGeometry(world.banks,.27,waterLevel-.06),[]);
  const paving=useMemo(()=>surfaceTexture('paving'),[]);
  useEffect(()=>{
    gl.domElement.dataset.nileWater='animated';
    return ()=>{delete gl.domElement.dataset.nileWater;geometry.dispose();banks.dispose();paving.dispose();};
  },[gl,geometry,banks,paving]);
  useFrame(()=>{if(material.current) material.current.uniforms.time.value=clock.time;});
  return <>
    <mesh geometry={geometry} position-y={waterLevel} raycast={()=>{}} name="Nile water">
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={waterVertex} fragmentShader={waterFragment} side={THREE.DoubleSide}/>
    </mesh>
    <BankRails/>
    <mesh geometry={banks} receiveShadow name="Nile embankment"><meshStandardMaterial map={paving} color="#8e8a77" roughness={.95} side={THREE.DoubleSide}/></mesh>
  </>;
}

function BankRails(){
  const mesh=useRef<THREE.InstancedMesh>(null);
  const posts=useMemo(()=>world.fences.flatMap(path=>{
    const points=path.map(([x,z])=>[x,z] as [number,number]);
    const length=points.reduce((s,p,i)=>i?s+Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]):s,0);
    return Array.from({length:Math.floor(length/4)},(_,i)=>pointAlong(points,2+i*4));
  }),[]);
  useEffect(()=>{
    if(!mesh.current)return;
    const o=new THREE.Object3D();
    posts.forEach(({x,z},i)=>{o.position.set(x,.66,z);o.updateMatrix();mesh.current!.setMatrixAt(i,o.matrix);});
    mesh.current.instanceMatrix.needsUpdate=true;mesh.current.computeBoundingSphere();
  },[posts]);
  return <group name="Riverwalk railing">
    <instancedMesh ref={mesh} args={[undefined,undefined,posts.length]}>
      <boxGeometry args={[.075,.92,.075]}/><meshStandardMaterial color="#465350" metalness={.25} roughness={.68}/>
    </instancedMesh>
    {world.fences.map((path,i)=><group key={i}>
      {[.61,1.1].map(height=><Line key={height} points={path.map(([x,z])=>[x,height,z])}
        color="#52615b" lineWidth={1.5}/>)}
    </group>)}
  </group>;
}

export function BridgeDetails(){
  const edges=useMemo(()=>{
    const lanes=network.roads.filter(r=>r.tags.bridge==='yes');
    const outer=lanes.map((lane,i)=>{
      const mate=lanes[1-i];
      return lane.points.map(([x,z],at)=>{
        const a=lane.points[Math.max(0,at-1)],b=lane.points[Math.min(lane.points.length-1,at+1)];
        const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)||1;
        const nearest=mate.points.reduce((best,p)=>((p[0]-x)**2+(p[1]-z)**2<(best[0]-x)**2+(best[1]-z)**2)?p:best);
        const side=Math.sign((x-nearest[0])*dz-(z-nearest[1])*dx)||1;
        const offset=side*lane.width/2;
        return [x+dz/length*offset,z-dx/length*offset] as [number,number];
      });
    });
    return outer;
  },[]);
  const deck=useMemo(()=>{
    const [one,two]=edges;
    const last=one.at(-1)!;
    const distance=([x,z]:[number,number])=>Math.hypot(last[0]-x,last[1]-z);
    const paired=distance(two[0])<=distance(two.at(-1)!)?two:[...two].reverse();
    return worldGeometry({points:[...one,...paired]});
  },[edges]);
  const girder=useMemo(()=>wallGeometry(edges,.1,-.85),[edges]);
  const parapet=useMemo(()=>wallGeometry(edges,1.03,.18),[edges]);
  useEffect(()=>()=>{deck.dispose();girder.dispose();parapet.dispose();},[deck,girder,parapet]);
  return <group name="Al Gala Bridge deck">
    <mesh geometry={deck} position-y={.07} receiveShadow>
      <meshStandardMaterial color="#8f8c7d" roughness={.96}/>
    </mesh>
    <mesh geometry={girder} receiveShadow><meshStandardMaterial color="#818474" roughness={.88} side={THREE.DoubleSide}/></mesh>
    <mesh geometry={parapet} receiveShadow><meshStandardMaterial color="#c6ba9e" roughness={.82} side={THREE.DoubleSide}/></mesh>
    {edges.map((edge,index)=><Line key={index} points={edge.map(([x,z])=>[x,1.08,z])} color="#d6cbb6" lineWidth={2}/>)}
    {edges[0]&&[35,78,121].map(distance=>{
      const p=pointAlong(edges[0],distance);
      return <mesh key={distance} position={[p.x,-1.72,p.z]} rotation-y={p.angle}><boxGeometry args={[1.3,1.75,2.4]}/><meshStandardMaterial color="#8f8b7c"/></mesh>;
    })}
  </group>;
}
