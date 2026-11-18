import TunnelRamps from './TunnelRamps';
import {FlatContext, UrbanSurfaces, NileWater, BridgeDetails} from './UrbanSurfaces';
import {VehicleLighting} from '../components/VehicleLibrary';
import {Component, Suspense, memo, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {Line,OrbitControls,AdaptiveDpr} from '@react-three/drei';
import * as THREE from 'three';
import type {OrbitControls as OrbitControlsImpl} from 'three-stdlib';
import {network} from '../data/network';
import {useDemo} from '../store';
import {pointAlong,roadGroup,phaseAt,signalColor,type Point} from '../model';
import {traffic} from '../traffic';
import TrafficVehicles from './TrafficVehicles';
import UrbanDetails,{facadeTexture} from './UrbanDetails';
import SquareLandmark from './SquareLandmark';
import {TrafficSignals,StreetLamps} from './TrafficSignals';
import NetworkMap from '../components/NetworkMap';

function shapeFor(points:Point[],holes:Point[][]=[]) {const s=new THREE.Shape();points.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();holes.forEach(ps=>{const h=new THREE.Path();ps.forEach(([x,z],i)=>i?h.lineTo(x,-z):h.moveTo(x,-z));h.closePath();s.holes.push(h);});return s;}
function FlowArrows(){const visible=useDemo(s=>s.layers.flows),selected=useDemo(s=>s.selected);const ref=useRef<THREE.InstancedMesh>(null);const arrows=useMemo(()=>network.roads.filter(r=>r.tags.highway==='primary'&&r.layer>=0&&r.tags.cutting!=='yes'&&r.oneway==='yes').flatMap(r=>Array.from({length:Math.floor(r.length/26)},(_,i)=>({p:pointAlong(r.points,(i+.5)*26),group:roadGroup(r.name)}))),[]);const geometry=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1.5,0,-1.8,1.5,0,-1.8,0,0,2.2],3));g.computeVertexNormals();return g;},[]);useEffect(()=>{if(!ref.current)return;const o=new THREE.Object3D();arrows.forEach(({p,group},i)=>{o.position.set(p.x,.17,p.z);o.rotation.y=p.angle;o.updateMatrix();ref.current!.setMatrixAt(i,o.matrix);ref.current!.setColorAt(i,new THREE.Color(group===selected?'#6be9a9':'#5fc6d7'));});ref.current.instanceMatrix.needsUpdate=true;if(ref.current.instanceColor)ref.current.instanceColor.needsUpdate=true;ref.current.computeBoundingSphere();},[arrows,selected]);useEffect(()=>()=>geometry.dispose(),[geometry]);return <instancedMesh visible={visible} ref={ref} args={[geometry,undefined,arrows.length]}><meshBasicMaterial side={THREE.DoubleSide} transparent opacity={.8}/></instancedMesh>;}

const BuildingMeshes=memo(function BuildingMeshes(){
 const textures=useMemo(()=>[0,1,2,3].map(facadeTexture),[]);
 const resources=useMemo(()=>network.buildings.map((b,i)=>{const geom=new THREE.ExtrudeGeometry(shapeFor(b.points,b.holes),{depth:b.height,bevelEnabled:false});geom.rotateX(-Math.PI/2);const roof=new THREE.ShapeGeometry(shapeFor(b.points,b.holes));roof.rotateX(-Math.PI/2);const pts=b.points.slice(0,-1);const center=b.roofPoint;return {b,geom,roof,center,texture:textures[b.tags['building:part']?1:b.tags.amenity==='bank'?2:i%4],color:['#f0dfbd','#e6dfcf','#d9d5c9','#e9d5b8','#ded7c8'][i%5]};}),[]);
 useEffect(()=>()=>{resources.forEach(r=>{r.geom.dispose();r.roof.dispose();});textures.forEach(t=>t.dispose());},[resources,textures]);
 return <group>{resources.map(({b,geom,roof,center,color,texture})=><group key={b.id}><mesh geometry={geom} castShadow receiveShadow><meshStandardMaterial attach="material-0" color="#9b9e91" roughness={1}/><meshStandardMaterial attach="material-1" map={b.tags['building:part']?undefined:texture} color={b.tags['building:part']?'#b6aa95':color} roughness={b.tags['building:part']?.78:.85}/></mesh><mesh geometry={roof} position-y={b.height+.05} receiveShadow><meshStandardMaterial color="#969c92" roughness={1} side={THREE.DoubleSide}/></mesh><Line points={b.points.map(([x,z])=>[x,b.height+.4,z])} color="#d5d5c5" lineWidth={1.5}/></group>)}</group>;
});

const Greens=memo(function Greens(){
 const shapes=useMemo(()=>network.parks.filter(p=>p.id!=='1552441632').map(p=>{const geom=new THREE.ExtrudeGeometry(shapeFor(p.points),{depth:.38,bevelEnabled:false});geom.rotateX(-Math.PI/2);return geom;}),[]);
 useEffect(()=>()=>shapes.forEach(g=>g.dispose()),[shapes]);
 // Tree locations are taken from the map. Canopy shape and dimensions are illustrative.
 const trees=network.trees;
 return <group>{shapes.map((g,i)=><mesh key={i} geometry={g} receiveShadow><meshStandardMaterial color="#4b7053" roughness={1}/></mesh>)}{trees.map(([x,z],i)=><group key={i} position={[x,.4,z]}><mesh position-y={2} castShadow><cylinderGeometry args={[.18,.3,4,6]}/><meshStandardMaterial color="#857256"/></mesh><mesh position-y={4.7} castShadow><icosahedronGeometry args={[2.1,1]}/><meshStandardMaterial color={i%2?'#507754':'#62815b'}/></mesh><mesh position-y={3.8} castShadow><icosahedronGeometry args={[1.6,0]}/><meshStandardMaterial color="#416b4d"/></mesh></group>)}</group>;
});
function IslandCurbs(){const ref=useRef<THREE.InstancedMesh>(null);const island=network.parks.find(p=>p.id==='1552441632')!;const length=island.points.reduce((s,p,i)=>i?s+Math.hypot(p[0]-island.points[i-1][0],p[1]-island.points[i-1][1]):0,0),count=Math.floor(length/1.25);useEffect(()=>{if(!ref.current)return;const o=new THREE.Object3D();for(let i=0;i<count;i++){const p=pointAlong(island.points,i/count*length);o.position.set(p.x,.17,p.z);o.rotation.y=p.angle;o.updateMatrix();ref.current.setMatrixAt(i,o.matrix);ref.current.setColorAt(i,new THREE.Color(['#c7b8a0','#b8ad98','#cec3ad','#bfb197'][i%4]));}ref.current.instanceMatrix.needsUpdate=true;ref.current.computeBoundingSphere();},[island,count,length]);return <instancedMesh ref={ref} args={[undefined,undefined,count]} receiveShadow><boxGeometry args={[.38,.53,1.18]}/><meshStandardMaterial roughness={1}/></instancedMesh>;}
function RenderDiagnostics(){const last=useRef(0);useFrame(({gl,clock})=>{if(clock.elapsedTime-last.current>1){last.current=clock.elapsedTime;gl.domElement.dataset.renderStats=JSON.stringify({calls:gl.info.render.calls,triangles:gl.info.render.triangles,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures,pixelRatio:gl.getPixelRatio(),traffic:traffic.snapshot(),vehicles:traffic.vehicles.map(v=>({id:v.id,route:v.route.id,s:v.s,x:v.pose.x,z:v.pose.z,speed:v.speed,passedGate:v.passedGate,opacity:v.opacity}))});}});return null;}

const LABELS=[{name:'AL TAHRIR STREET',p:[-83,6,12],i:0},{name:"AL GALA’ BRIDGE",p:[84,6,-12],i:1},{name:'KORNISH AL NIL',p:[12,6,-83],i:2},{name:'AL NIL STREET',p:[22,6,82],i:3}] as const;
const labelElements=new Map<number,HTMLButtonElement>();
export function GeoLabels(){const visible=useDemo(s=>s.layers.labels),selected=useDemo(s=>s.selected),time=useDemo(s=>s.time);const phase=phaseAt(time);return <div className="geo-label-layer" style={{display:visible?'block':'none'}}>{LABELS.map(({name,i})=><button ref={el=>{if(el)labelElements.set(i,el);else labelElements.delete(i);}} key={i} className={`road-label ${selected===i?'selected':''}`} onClick={()=>useDemo.getState().select(i)}><span className={`${signalColor(phase,i)}-dot`}/>{name}<small>DEMO {String(i+1).padStart(2,'0')}</small></button>)}</div>;}
function ProjectLabels(){const v=useMemo(()=>new THREE.Vector3(),[]);useFrame(({camera,size})=>{LABELS.forEach(({p,i})=>{const el=labelElements.get(i);if(!el)return;v.set(p[0],p[1]+5,p[2]).project(camera);const x=(v.x+1)*size.width/2,y=(1-v.y)*size.height/2;el.style.transform=`translate(-50%,-100%) translate(${x}px,${y}px)`;el.style.visibility=v.z>1||x<35||x>size.width-35||y<70||y>size.height-100?'hidden':'visible';});});return null;}
function SceneCamera({mobile}:{mobile:boolean}){
 const ref=useRef<OrbitControlsImpl>(null);const {camera,size,gl}=useThree();const id=useDemo(s=>s.cameraId),action=useDemo(s=>s.cameraAction);
 useEffect(()=>{if(!ref.current)return;if(action==='reset'){camera.position.set(138,155,-121);ref.current.target.set(0,8,0);if(camera instanceof THREE.PerspectiveCamera){camera.fov=mobile?55:45;camera.updateProjectionMatrix();}}else if(action==='top'){camera.position.set(0,265,.1);ref.current.target.set(0,0,0);}else if(action==='zoomIn'||action==='zoomOut'){camera.position.sub(ref.current.target).multiplyScalar(action==='zoomIn'?.8:1.25).add(ref.current.target);}else if(action==='left'||action==='right'){const v=camera.position.clone().sub(ref.current.target);v.applyAxisAngle(new THREE.Vector3(0,1,0),action==='left'?.22:-.22);camera.position.copy(ref.current.target).add(v);}else{const amount=action==='north'?-12:12;ref.current.target.z+=amount;camera.position.z+=amount;}ref.current.update();},[id,action,camera,mobile]);
 useEffect(()=>{gl.domElement.dataset.ready='true';},[gl,size]);
 return <OrbitControls ref={ref} makeDefault enableDamping dampingFactor={.08} minDistance={55} maxDistance={480} maxPolarAngle={Math.PI/2.3} minPolarAngle={.01} target={[0,8,0]}/>;
}
function World({mobile}:{mobile:boolean}){
 const buildings=useDemo(s=>s.layers.buildings);
 const {gl}=useThree();
 useEffect(()=>{
   gl.shadowMap.autoUpdate=false;
   gl.shadowMap.needsUpdate=true;
   return ()=>{gl.shadowMap.autoUpdate=true;};
 },[gl,buildings,mobile]);

 return <><color attach="background" args={['#243541']}/><fog attach="fog" args={['#243541',370,750]}/><ambientLight intensity={.34}/><hemisphereLight args={['#c8e0e9','#8a785a',.74]}/><directionalLight position={[-80,180,-40]} intensity={2.25} castShadow={!mobile} shadow-mapSize={[2048,2048]} shadow-camera-left={-220} shadow-camera-right={220} shadow-camera-top={220} shadow-camera-bottom={-220} shadow-camera-near={1} shadow-camera-far={500} shadow-bias={-.0002} shadow-normalBias={.34}/>
 <FlatContext/><NileWater/><UrbanSurfaces/><BridgeDetails/><TunnelRamps/>
 <VehicleLighting intensity={.32}/>
 <Greens/><SquareLandmark/><IslandCurbs/><FlowArrows/>{buildings&&<><BuildingMeshes/><UrbanDetails/></>}<TrafficVehicles/><StreetLamps/><TrafficSignals/><ProjectLabels/><SceneCamera mobile={mobile}/><AdaptiveDpr pixelated/><RenderDiagnostics/>
 </>;
}
class SceneBoundary extends Component<{children:ReactNode},{error:boolean}>{state={error:false};static getDerivedStateFromError(){return {error:true};}render(){return this.state.error?<div className="scene-fallback"><NetworkMap large/><p>3D rendering is unavailable. The geographic map remains accessible.</p><button onClick={()=>this.setState({error:false})}>Retry 3D</button></div>:this.props.children;}}
export default function GalaaSquareScene(){const [mobile,setMobile]=useState(()=>window.innerWidth<700);useEffect(()=>{const mq=window.matchMedia('(max-width:700px)');const fn=()=>setMobile(mq.matches);mq.addEventListener('change',fn);return()=>mq.removeEventListener('change',fn);},[]);return <SceneBoundary><Suspense fallback={<div className="scene-loading">Preparing Galaa Square geometry…</div>}><Canvas shadows={!mobile} dpr={mobile?[1,1.25]:[1,1.5]} camera={{position:[138,155,-121],fov:45,near:1,far:1400}} gl={{antialias:true,powerPreference:'high-performance'}} fallback={<div className="scene-fallback"><NetworkMap large/><p>WebGL is unavailable. Showing the same geographic network in 2D.</p></div>}><World mobile={mobile}/></Canvas></Suspense></SceneBoundary>;}
