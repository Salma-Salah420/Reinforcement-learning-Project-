import {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {network} from '../data/network';
import {pointAlong} from '../model';
import {surfaceTexture} from './UrbanDetails';

type Pair = [number,number];
const island=network.parks.find(p=>p.id==='1552441632')!;
const center:Pair=[.177,.532];
const beds=[
  {x:5.9,z:-13.3,r:2.95,angle:-.19},
  {x:11.65,z:-6.65,r:4.25,angle:.35},
  {x:10.9,z:5.2,r:6.2,angle:-.42},
  {x:5.4,z:13.0,r:2.65,angle:.20},
];
const ringWidth=1.55;
const stone='#c7b594', darkerStone='#9f8c72', bronze='#463e33';
function contour(points:number[][],holes:number[][][]=[]){
  const s=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
  for(const h of holes) s.holes.push(new THREE.Path(h.map(([x,z])=>new THREE.Vector2(x,-z))));
  const g=new THREE.ShapeGeometry(s);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,p.getX(i),-p.getZ(i));
  return g;
}
function circle(x:number,z:number,r:number,num=64){
  return Array.from({length:num},(_,i)=>[x+Math.cos(2*Math.PI*i/num)*r,z+Math.sin(2*Math.PI*i/num)*r]);
}
function scaledRing(inset:number):Pair[]{
  return island.points.map(([x,z])=>{
    const dx=x-center[0],dz=z-center[1],ratio=1-inset/(Math.hypot(dx,dz)||1);
    return [center[0]+dx*ratio,center[1]+dz*ratio];
  });
}
function linkBetween(x1:number,z1:number,x2:number,z2:number,width:number){
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(x1,0,z1),new THREE.Vector3((x1+x2)/2+.28,0,(z1+z2)/2),new THREE.Vector3(x2,0,z2)]);
  const points=curve.getPoints(12);
  const side=(sign:number)=>points.map((v,i)=>{
    const tangent=curve.getTangent(i/(points.length-1));
    return [v.x+tangent.z*width*sign/2,v.z-tangent.x*width*sign/2];
  });
  return contour([...side(1),...side(-1).reverse()]);
}
function FlowerBeds(){
  const ref=useRef<THREE.InstancedMesh>(null);
  const positions=useMemo(()=>{
    const clusters=[[-17.2,-5],[-16,7],[-12.2,-12.8],[-7.5,15.8],[.2,-17.7],[8.6,15.6],[15.9,-9.3],[17.9,8.8]];
    return clusters.flatMap(([x,z],j)=>Array.from({length:20},(_,i)=>{
      const phi=i*2.39996,r=Math.sqrt((i+.2)/20)*.82;
      return {x:x+Math.cos(phi)*r,z:z+Math.sin(phi)*r,j,i};
    }));
  },[]);
  useEffect(()=>{
    const mesh=ref.current;if(!mesh)return;
    const o=new THREE.Object3D(),c=new THREE.Color();
    for(const [n,{x,z,j,i}] of positions.entries()){
      o.position.set(x,.57+(i%3)*.04,z);o.scale.set(.22,.18,.24);o.rotation.y=i*.5;o.updateMatrix();
      mesh.setMatrixAt(n,o.matrix);
      mesh.setColorAt(n,c.set(i%4===0?(j%2?'#b59b53':'#cebcb8'):i%3===0?'#435636':'#4c622f'));
    }
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[positions]);
  return <instancedMesh ref={ref} args={[undefined,undefined,positions.length]} receiveShadow>
    <icosahedronGeometry args={[1,0]}/><meshStandardMaterial roughness={.98}/>
  </instancedMesh>;
}
function EdgeLights({points}:{points:Pair[]}){
  const mesh=useRef<THREE.InstancedMesh>(null);
  useEffect(()=>{
    if(!mesh.current)return;
    const o=new THREE.Object3D();
    for(let n=0;n<points.length;n++){
      const [x,z]=points[n];
      o.position.set(x,.48,z);o.updateMatrix();mesh.current.setMatrixAt(n,o.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate=true;mesh.current.computeBoundingSphere();
  },[points]);
  return <instancedMesh ref={mesh} args={[undefined,undefined,points.length]}>
    <cylinderGeometry args={[.078,.095,.04,10]}/><meshStandardMaterial color="#eedbc0" emissive="#be8a39" emissiveIntensity={.29} roughness={.64}/>
  </instancedMesh>;
}
function Figure({position,scale=1,seated=false}:{position:[number,number,number];scale?:number;seated?:boolean}){
  const torso=useMemo(()=>new THREE.LatheGeometry([
    new THREE.Vector2(.22,0),new THREE.Vector2(.29,.12),new THREE.Vector2(.27,.32),
    new THREE.Vector2(.25,.64),new THREE.Vector2(.26,.77),new THREE.Vector2(.14,.87),
  ],16),[]);
  useEffect(()=>()=>torso.dispose(),[torso]);
  const bodyHeight=seated?.67:.99;
  const legY=seated?.35:.52;
  return <group position={position} scale={scale}>
    <mesh geometry={torso} position-y={bodyHeight} scale={[1.25,1,.72]} castShadow><meshStandardMaterial color={bronze} metalness={.66} roughness={.67}/></mesh>
    <mesh position={[0,bodyHeight+1.02,.025]} scale={[.16,.22,.16]} castShadow><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#504638" metalness={.62} roughness={.58}/></mesh>
    {[-1,1].map((side,i)=><group key={side}>
      <mesh position={[side*.145,legY,seated?.27:0]} rotation-x={seated?.45:0} castShadow><capsuleGeometry args={[.125,seated?.42:.72,3,8]}/><meshStandardMaterial color={bronze} metalness={.61} roughness={.69}/></mesh>
      <mesh position={[side*.33,bodyHeight+.50,seated?.15:0]} rotation={[seated?-.66:-.13,0,side*(i?.17:.23)]}><capsuleGeometry args={[.087,.39,3,9]}/><meshStandardMaterial color={bronze} metalness={.65} roughness={.69}/></mesh>
    </group>)}
  </group>;
}
function Inset({x,z,r,angle}:{x:number;z:number;r:number;angle:number}){
  const outer=useMemo(()=>new THREE.RingGeometry(r*.77,r,80),[r]);
  useEffect(()=>()=>outer.dispose(),[outer]);
  return <group position={[x,0,z]}>
    <mesh position-y={.49} rotation-x={-Math.PI/2} geometry={outer} receiveShadow><meshStandardMaterial color={stone} roughness={.76}/></mesh>
    <mesh position-y={.24}><cylinderGeometry args={[r*.765,r*.765,.21,72]}/><meshStandardMaterial color="#41413b" roughness={.77}/></mesh>
    <mesh position-y={.44}><cylinderGeometry args={[r*.74,r*.74,.09,64]} /><meshStandardMaterial color="#5b5950" roughness={.53} metalness={.45}/></mesh>
    <group position-y={.48} rotation-y={angle}>
      <mesh rotation-x={-.095} castShadow receiveShadow><cylinderGeometry args={[r*.57,r*.63,.12,64]}/><meshStandardMaterial color="#645e52" metalness={.76} roughness={.36}/></mesh>
      <mesh position={[r*.25,.13,.09]} rotation-x={-.095}><boxGeometry args={[r*.16,.05,r*.99]}/><meshStandardMaterial color="#999186" metalness={.57} roughness={.38}/></mesh>
    </group>
    <mesh rotation-x={-Math.PI/2} position-y={.494}><ringGeometry args={[r-.025,r+.025,80]}/><meshStandardMaterial color="#e8c99c" emissive="#956333" emissiveIntensity={.25} roughness={.64}/></mesh>
    {Array.from({length:Math.max(5,Math.round(r*2))},(_,i)=>{
      const n=Math.max(5,Math.round(r*2)),a=i*2*Math.PI/n;
      return <mesh key={i} position={[Math.sin(a)*r*.88,.497,Math.cos(a)*r*.88]} rotation-y={a}>
        <boxGeometry args={[.016,.008,r*.22]}/><meshStandardMaterial color="#ac9d85" roughness={.94}/>
      </mesh>;
    })}
  </group>;
}
function Monument(){
  const stoneMaterial=useMemo(()=>new THREE.MeshStandardMaterial({color:'#c8b797',roughness:.77}),[]);
  useEffect(()=>()=>stoneMaterial.dispose(),[stoneMaterial]);
  return <group position={[-6,.47,.4]} name="Monument terrace and column">
    {[3.65,3.25,2.8].map((r,i)=><mesh key={r} position-y={.18+.28*i} castShadow receiveShadow material={stoneMaterial}>
      <cylinderGeometry args={[r,r+.08,.27,64]}/>
    </mesh>)}
    <mesh position-y={1.06} material={stoneMaterial}><cylinderGeometry args={[1.10,1.24,.38,44]}/></mesh>
    <mesh position-y={4.83} material={stoneMaterial} castShadow><cylinderGeometry args={[.50,.75,7.2,32]}/></mesh>
    <mesh position-y={8.38} material={stoneMaterial}><cylinderGeometry args={[.64,.65,.23,38]}/></mesh>
    <mesh position-y={8.85} material={stoneMaterial} castShadow><coneGeometry args={[.62,.83,36]}/></mesh>
    <mesh rotation-x={Math.PI/2} position-y={7.7}><torusGeometry args={[1.09,.037,7,56]}/><meshStandardMaterial color="#70604a" metalness={.4} roughness={.67}/></mesh>
    <mesh rotation-x={Math.PI/2+.24} position-y={7.62}><torusGeometry args={[1.09,.032,7,56]}/><meshStandardMaterial color="#75644e" metalness={.44} roughness={.65}/></mesh>
    <mesh position={[.41,4.12,.49]} rotation-z={.01}><boxGeometry args={[.049,5.1,.036]}/><meshStandardMaterial color="#f1d49e" emissive="#e7ad55" emissiveIntensity={.35}/></mesh>
    <group position={[-3.0,0,-3.2]} rotation-y={.46}>
      <mesh position-y={.33} castShadow receiveShadow><boxGeometry args={[4.2,.59,1.6]}/><meshStandardMaterial color={darkerStone} roughness={.88}/></mesh>
      <Figure position={[0,.62,0]} scale={.99} seated/>
      <Figure position={[-1.34,.61,-.13]} scale={.91} seated/>
      <Figure position={[1.34,.61,.06]} scale={.92} seated/>
    </group>
  </group>;
}
export default function SquareLandmark(){
  const inner=useMemo(()=>scaledRing(ringWidth),[]);
  const grassMap=useMemo(()=>surfaceTexture('grass'),[]);
  const stoneMap=useMemo(()=>surfaceTexture('paving'),[]);
  const geometries=useMemo(()=>{
    const turf=contour(inner,beds.map(({x,z,r})=>circle(x,z,r*.77)));
    const promenade=contour(island.points,[inner]);
    const terraceOutline=Array.from({length:77},(_,i)=>{
      const a=.58+i*(Math.PI*2-1.16)/76;
      return [-5.9+Math.cos(a)*10.95,.35+Math.sin(a)*9.45];
    });
    const terrace=contour(terraceOutline);
    const links=beds.slice(1).map((b,i)=>{
      const a=beds[i],angle=Math.atan2(b.z-a.z,b.x-a.x);
      const px=Math.cos(angle),pz=Math.sin(angle);
      return linkBetween(a.x+px*(a.r-.15),a.z+pz*(a.r-.15),b.x-px*(b.r-.15),b.z-pz*(b.r-.15),1.18);
    });
    return {turf,promenade,terrace,links};
  },[inner]);
  useEffect(()=>()=>{grassMap.dispose();stoneMap.dispose();[geometries.turf,geometries.promenade,geometries.terrace,...geometries.links].forEach(g=>g.dispose());},[grassMap,stoneMap,geometries]);
  const lights=useMemo(()=>{
    const length=inner.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-inner[i-1][0],p[1]-inner[i-1][1]):0,0);
    return Array.from({length:Math.floor(length/3.5)},(_,i)=>{const p=pointAlong(inner,(i+.3)*3.5);return [p.x,p.z] as Pair;});
  },[inner]);
  return <group name="Galaa Square planted island">
    <mesh geometry={geometries.turf} position-y={.34} receiveShadow><meshStandardMaterial color="#708450" map={grassMap} roughness={1}/></mesh>
    <mesh geometry={geometries.promenade} position-y={.415} receiveShadow><meshStandardMaterial color="#cbbba0" map={stoneMap} roughness={.91}/></mesh>
    <mesh geometry={geometries.terrace} position-y={.455} receiveShadow><meshStandardMaterial color="#cbbca2" map={stoneMap} roughness={.88}/></mesh>
    {geometries.links.map((g,i)=><mesh key={i} geometry={g} position-y={.43} receiveShadow><meshStandardMaterial color="#cbbca4" map={stoneMap} roughness={.91}/></mesh>)}
    {beds.map(b=><Inset key={b.x} {...b}/>)}
    <Monument/>
    <group position={[-3.4,.43,13.0]}>
      <mesh position-y={.2} receiveShadow><cylinderGeometry args={[1.88,2.13,.33,32]}/><meshStandardMaterial color={stone}/></mesh>
      <mesh position-y={.56}><cylinderGeometry args={[1.24,1.43,.42,32]}/><meshStandardMaterial color={stone}/></mesh>
      <mesh position-y={1.41} castShadow><cylinderGeometry args={[.69,.83,1.43,24]}/><meshStandardMaterial color={darkerStone}/></mesh>
      <Figure position={[0,2.14,0]} scale={1.36}/>
    </group>
    <FlowerBeds/><EdgeLights points={lights}/>
  </group>;
}
