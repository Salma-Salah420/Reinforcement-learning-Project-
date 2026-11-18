import {useEffect,useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {network} from '../data/network';
import {phaseAt,pointAlong,signalColor,SIGNAL_STAGES} from '../model';
import {useDemo} from '../store';
import {controlPoints} from '../traffic';

const offsets:Record<string,number>={tahrir:-5.3,bridge:-3.92,kornish:-3.85,charles:-3.92,nil:-3.85};
const lensColors=['#ed372c','#ffbb33','#4adba3'];
const idleColors=['#3f201b','#43341b','#17372f'];

function SignalHead({active,position,housing}:{active:number;position:[number,number,number];housing:THREE.BufferGeometry}) {
  return <group position={position} rotation-y={Math.PI}>
    <mesh geometry={housing} castShadow><meshStandardMaterial color="#242b2a" roughness={.76}/></mesh>
    {lensColors.map((color,i)=>{
      const y=.32-i*.31;
      return <group key={color} position={[0,y,.142]}>
        <mesh rotation-x={Math.PI/2}><cylinderGeometry args={[.129,.134,.055,20]}/><meshStandardMaterial color="#141917" roughness={.83}/></mesh>
        <mesh position-z={.039} scale={[1,1,.35]}>
          <sphereGeometry args={[.108,16,10]}/>
          <meshStandardMaterial color={i===active?color:idleColors[i]} emissive={color} emissiveIntensity={i===active?1.72:0} metalness={.19} roughness={.38}/>
        </mesh>
        <mesh position={[0,.119,.065]} rotation-x={.15}><boxGeometry args={[.27,.051,.17]}/><meshStandardMaterial color="#1b2220" roughness={.74}/></mesh>
      </group>;
    })}
  </group>;
}
export function TrafficSignals() {
  const visible=useDemo(s=>s.layers.signals);
  const phase=useDemo(s=>phaseAt(s.time).index);
  const amber=useDemo(s=>phaseAt(s.time).amber);
  const allRed=useDemo(s=>phaseAt(s.time).allRed);
  const housing=useMemo(()=>new RoundedBoxGeometry(.36,1.03,.26,2,.035),[]);
  useEffect(()=>()=>housing.dispose(),[housing]);
  return <group visible={visible} name="Inbound traffic signals">
    {controlPoints.map(({id,group,pose})=>{
      const pole=offsets[id],arm=Math.abs(pole)+.18,color=signalColor({index:phase,groups:SIGNAL_STAGES[phase].groups,amber,allRed},group);
      const active=color==='green'?2:color==='amber'?1:0;
      return <group key={id} position={[pose.x,0,pose.z]} rotation-y={pose.angle}
        onClick={event=>{if(event.delta<5){event.stopPropagation();useDemo.getState().select(group);}}}>
        <mesh position={[0,.139,-.12]} rotation-x={-Math.PI/2} receiveShadow>
          <planeGeometry args={[2.9,.28]}/><meshStandardMaterial color="#ded9c1" roughness={.98}/>
        </mesh>
        <mesh position={[pole,.33,.48]} castShadow><boxGeometry args={[.44,.38,.46]}/><meshStandardMaterial color="#aaa18e" roughness={.95}/></mesh>
        <mesh position={[pole,2.94,.48]} castShadow><cylinderGeometry args={[.065,.136,5.25,11]}/><meshStandardMaterial color="#737e78" metalness={.51} roughness={.52}/></mesh>
        <mesh position={[pole+arm/2,5.45,.48]} rotation-z={Math.PI/2} castShadow>
          <cylinderGeometry args={[.052,.075,arm,10]}/><meshStandardMaterial color="#7b8580" metalness={.47} roughness={.5}/>
        </mesh>
        <mesh position={[.16,5.11,.48]}><boxGeometry args={[.095,.61,.091]}/><meshStandardMaterial color="#5d6762" metalness={.5} roughness={.6}/></mesh>
        <SignalHead active={active} position={[.16,4.81,.45]} housing={housing}/>
        <SignalHead active={active} position={[pole+.22,2.76,.45]} housing={housing}/>
      </group>;
    })}
  </group>;
}

const lampRoads = [
  {id:'30595171',side:-1,distances:[32,67,104]},
  {id:'24749403',side:-1,distances:[47,84,126]},
  {id:'24749354',side:-1,distances:[28,63,98]},
  {id:'50219750',side:-1,distances:[37,72,107]},
  {id:'50219745',side:-1,distances:[82,119,155]},
  {id:'50219737',side:1,distances:[63,103,150]},
];
export function StreetLamps(){
  const lamps=useMemo(()=>lampRoads.flatMap(({id,side,distances})=>{
    const road=network.roads.find(r=>r.id===id)!;
    const offset=side*(road.width/2+(road.tags.bridge==='yes'?.14:1.4));
    return distances.filter(d=>d<road.length).map(distance=>{
      const p=pointAlong(road.points,distance);
      return {x:p.x+Math.cos(p.angle)*offset,z:p.z-Math.sin(p.angle)*offset,a:p.angle+(side===1?Math.PI:0)};
    });
  }),[]);
  return <group name="Street lighting">
    {lamps.map(({x,z,a},i)=><group key={i} position={[x,.12,z]} rotation-y={a}>
      <mesh position-y={3.4} castShadow><cylinderGeometry args={[.049,.104,6.8,9]}/><meshStandardMaterial color="#707b73" metalness={.44} roughness={.63}/></mesh>
      <mesh position={[.49,6.87,0]} rotation-z={Math.PI/2+.13} castShadow>
        <cylinderGeometry args={[.047,.052,1.09,8]}/><meshStandardMaterial color="#78867b" metalness={.43} roughness={.58}/>
      </mesh>
      <mesh position={[1.03,6.83,0]}><boxGeometry args={[.48,.15,.27]}/><meshStandardMaterial color="#6f7971" roughness={.64}/></mesh>
      <mesh position={[1.04,6.744,0]}><boxGeometry args={[.36,.03,.2]}/><meshStandardMaterial color="#dfd9bf" roughness={.43}/></mesh>
    </group>)}
  </group>;
}
