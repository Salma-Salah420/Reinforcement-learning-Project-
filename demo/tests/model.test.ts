import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {phaseAt,pointAlong,signalColor} from '../src/model.ts';
import {createTrafficRoutes,sampleRoute,type TrafficRoute} from '../src/traffic/routes.ts';
import {TrafficEngine,FIXED_STEP,vehiclesOverlap,type VehicleState} from '../src/traffic/engine.ts';
const network=JSON.parse(readFileSync(new URL('../src/data/network.json',import.meta.url),'utf8'));
const routes=createTrafficRoutes(network);
function vehicle(route:TrafficRoute,s=0,passedGate=route.freeTurn):VehicleState{return {id:10000,route,s,speed:0,length:3.6,color:'#ffffff',pose:sampleRoute(route,s),wait:0,age:0,passedGate,opacity:1,blockedBy:null};}

test('paired stages have green, amber, all-red clearance and deterministic wraparound',()=>{
 const indications=(time:number)=>[0,1,2,3].map(group=>signalColor(phaseAt(time),group));
 assert.deepEqual(indications(0),['green','red','green','red']);
 assert.equal(phaseAt(0).remaining,20);
 assert.deepEqual(indications(20),['amber','red','amber','red']);
 assert.equal(phaseAt(20).remaining,3);
 assert.deepEqual(indications(23),['red','red','red','red']);
 assert.equal(phaseAt(23).remaining,2);
 assert.deepEqual(indications(25),['red','green','red','green']);
 assert.deepEqual(indications(50),indications(0));
 assert.deepEqual(indications(-1),['red','red','red','red']);
});
const pairedQueueResult:{route:string;passed:number;merged:number}[]=[];
test('two ten-car queues discharge together in a 20-second green',()=>{
 const e=new TrafficEngine(routes,{warmup:0});
 const pair=['tahrir-bridge','kornish-tahrir'].map(id=>routes.find(r=>r.id===id)!);
 e.vehicles=pair.flatMap((r,group)=>Array.from({length:10},(_,i)=>{
  const v=vehicle(r,r.gate!-3.3-i*7.1);
  return {...v,id:100+group*10+i,length:4.6,width:2.32};
 }));
 for(let step=1;step<20/FIXED_STEP;step++){
  e.advanceTo(step*FIXED_STEP,0);
  for(let i=0;i<e.vehicles.length;i++)for(let j=i+1;j<e.vehicles.length;j++)
   assert.equal(vehiclesOverlap(e.vehicles[i],e.vehicles[j]),false);
 }
 for(const route of pair){
  const moving=e.vehicles.filter(v=>v.route===route);
  const passed=moving.filter(v=>v.passedGate).length,merged=moving.filter(v=>v.s>=route.ringStart!).length;
  assert.ok(passed>=8,`${route.id} discharged only ${passed} of ten at green`);
  assert.ok(merged>=5,`${route.id} merged only ${merged} into the roundabout`);
  pairedQueueResult.push({route:route.id,passed,merged});
 }
});
test('OSM roundabout, source order and route continuity are preserved',()=>{const ring=network.roads.find((r:{id:string})=>r.id==='24749394');assert.equal(ring.oneway,'yes');assert.equal(ring.tags.junction,'roundabout');assert.deepEqual(ring.points[0],ring.points.at(-1));assert.equal(ring.points.length,36);assert.equal(routes.length,20);for(const r of routes){assert.ok(r.length>300);for(let i=1;i<r.points.length;i++)assert.ok(Math.hypot(r.points[i][0]-r.points[i-1][0],r.points[i][1]-r.points[i-1][1])<1.1,`${r.id} disconnected`);}});
test('both southern inbound entries share Al Nil; bypass turns have no signal or ring arc',()=>{for(const r of routes){if(r.origin==='nil'||r.origin==='charles')assert.equal(r.group,3);if(r.freeTurn){assert.equal(r.gate,null);assert.equal(r.ringStart,null);assert.ok(!r.wayIds.includes('24749394'));}else{assert.ok(r.gate!<r.ringStart!);assert.ok(r.wayIds.includes('24749394'));}}assert.ok(routes.find(r=>r.id==='tahrir-south')!.freeTurn);assert.ok(routes.find(r=>r.id==='bridge-kornish')!.freeTurn);});
test('every controlled movement stops before its inbound line under red and amber',()=>{for(const r of routes.filter(r=>!r.freeTurn))for(const amber of [false,true]){const e=new TrafficEngine(routes,{warmup:0,phase:()=>({index:amber?r.group:-1,amber})});const v=vehicle(r,r.gate!-14);e.vehicles=[v];e.advanceTo(20,0);assert.ok(v.s+v.length/2<r.gate!,`${r.id} crossed hold line`);assert.equal(v.passedGate,false);assert.equal(v.speed,0);}});
test('free turns complete with every signal red; all outbound destinations continue on red',()=>{for(const r of routes){const e=new TrafficEngine(routes,{warmup:0,phase:()=>({index:-1,amber:false})});e.vehicles=[vehicle(r,r.freeTurn?0:r.ringEnd!+5,true)];e.advanceTo(150,0);assert.equal(e.completed,1,`${r.id} incorrectly held`);}});
test('all 20 journeys complete with their inbound group enabled',()=>{for(const r of routes){const e=new TrafficEngine(routes,{warmup:0,phase:()=>({index:r.group,amber:false})});e.vehicles=[vehicle(r)];e.advanceTo(200,0);assert.equal(e.completed,1,r.id);}});
test('fixed-step state is identical across frame partitioning, and reset is reproducible',()=>{const a=new TrafficEngine(routes),b=new TrafficEngine(routes);a.advanceTo(150,1.3);for(let i=1;i<=3000;i++)b.advanceTo(i*.05,1.3);assert.deepEqual(a.snapshot(),b.snapshot());assert.deepEqual(a.vehicles,b.vehicles);a.reset();assert.deepEqual(a.snapshot(),new TrafficEngine(routes).snapshot());});
test('one-hour peak-demand replay: no overlaps, red crossings, teleports or interior spawns/despawns',()=>{
 const e=new TrafficEngine(routes,{warmup:0});let previous=new Map<number,VehicleState>();const completedRoutes=new Set<string>();let minWindowTrips=Infinity,lastCompleted=0,pairs=0;const windows=[];
 for(let frame=1;frame<=3600/FIXED_STEP;frame++){
  e.advanceTo(frame*FIXED_STEP,1.3);
  const ids=new Set(e.vehicles.map(v=>v.id));
  for(const v of e.vehicles){const before=previous.get(v.id);if(before){assert.ok(v.s>=before.s);assert.ok(v.s-before.s<=7.2*FIXED_STEP+1e-6);assert.ok(Math.hypot(v.pose.x-before.pose.x,v.pose.z-before.pose.z)<=7.2*FIXED_STEP+1e-6);if(!before.passedGate&&v.route.gate!==null&&v.s+v.length/2>=v.route.gate-.05){assert.equal(signalColor(phaseAt(e.time),v.route.group),'green');assert.equal(v.passedGate,true);}}else{assert.ok(v.s<v.length/2+1,'interior spawn');assert.ok(v.opacity<.05,'visible spawn');}}
  for(const old of previous.values())if(!ids.has(old.id)){assert.ok(old.route.length-old.s<.5,'interior despawn');assert.ok(old.opacity<.05,'visible despawn');completedRoutes.add(old.route.id);}
  for(let i=0;i<e.vehicles.length;i++)for(let j=i+1;j<e.vehicles.length;j++){pairs++;assert.equal(vehiclesOverlap(e.vehicles[i],e.vehicles[j]),false,`overlap at ${e.time}: ${e.vehicles[i].id}/${e.vehicles[j].id}`);}
  previous=new Map(e.vehicles.map(v=>[v.id,{...v,pose:{...v.pose}}]));
  if(frame%12000===0){const trips=e.completed-lastCompleted;minWindowTrips=Math.min(minWindowTrips,trips);windows.push({seconds:frame*FIXED_STEP,trips,active:e.vehicles.length});lastCompleted=e.completed;}
 }
 assert.equal(completedRoutes.size,20,'all movements must complete in replay');assert.ok(minWindowTrips>=55,'sustained peak throughput fell below the test floor');assert.equal(e.snapshot().queue,e.snapshot().queues.reduce((a,b)=>a+b,0));
 writeFileSync('qa/traffic-regression.json',JSON.stringify({durationSeconds:3600,demand:1.3,steps:72000,pairChecks:pairs,overlaps:0,redCrossings:0,teleports:0,interiorSpawns:0,interiorDespawns:0,completedRoutes:[...completedRoutes].sort(),completedTrips:e.completed,pairedQueueResult,windows},null,2));
});
test('polyline sampling preserves endpoints',()=>{assert.deepEqual(pointAlong([[0,0],[10,0],[10,10]],15),{x:10,z:5,angle:0});});

test('both mapped Sheraton building parts retain their 25-level source tags',()=>{for(const id of ['98248194','773665824']){const part=network.buildings.find((b:{id:string})=>b.id===id);assert.ok(part);assert.equal(part.tags['building:part'],'yes');assert.equal(part.tags['building:levels'],'25');assert.equal(part.height,80);}});
