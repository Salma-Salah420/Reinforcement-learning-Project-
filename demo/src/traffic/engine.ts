import {phaseAt,signalColor,type SignalPhase} from '../model.ts';
import {sampleRoute,routeConflicts,type TrafficRoute,type RouteSample,type TrafficOrigin} from './routes.ts';

export const FIXED_STEP=1/20;
export const MAX_VEHICLES=100;
const GAP=2;
export type VehicleState={id:number;route:TrafficRoute;s:number;speed:number;length:number;width?:number;color:string;pose:RouteSample;wait:number;age:number;passedGate:boolean;opacity:number;blockedBy:'signal'|'traffic'|'yield'|null};
export type TrafficSnapshot={time:number;queues:number[];queue:number;active:number;completed:number;delay:number;occupancy:number;volume:number;freeTurnsCompleted:number};
type PhaseProvider=(time:number)=>SignalPhase;
const ORIGINS:TrafficOrigin[]=['tahrir','bridge','kornish','charles','nil'];
const COLORS=['#e0e4d9','#c4d4d5','#d2b260','#a94a3d','#437f98','#d4d5c7','#354c5c'];

/** Separating-axis test including wheels. Padding is explicit, never visual-only. */
export function vehiclesOverlap(a:{pose:RouteSample;length:number;width?:number},b:{pose:RouteSample;length:number;width?:number},padding=0){
 const dx=b.pose.x-a.pose.x,dz=b.pose.z-a.pose.z;
 const al=a.length/2+padding,bl=b.length/2+padding,aw=(a.width??2.32)/2+padding,bw=(b.width??2.32)/2+padding;
 if(dx*dx+dz*dz>(al+bl+aw+bw)**2)return false;
 const afx=Math.sin(a.pose.angle),afz=Math.cos(a.pose.angle),arx=afz,arz=-afx;
 const bfx=Math.sin(b.pose.angle),bfz=Math.cos(b.pose.angle),brx=bfz,brz=-bfx;
 for(const [x,z] of [[afx,afz],[arx,arz],[bfx,bfz],[brx,brz]]){
  const radiusA=al*Math.abs(afx*x+afz*z)+aw*Math.abs(arx*x+arz*z);
  const radiusB=bl*Math.abs(bfx*x+bfz*z)+bw*Math.abs(brx*x+brz*z);
  if(Math.abs(dx*x+dz*z)>=radiusA+radiusB)return false;
 }
 return true;
}

export class TrafficEngine{
 routes:TrafficRoute[];vehicles:VehicleState[]=[];time=0;completed=0;freeTurnsCompleted=0;
 history:TrafficSnapshot[]=[];private nextId=0;private slots=new Map<string,Set<number>>();private arrivals:number[]=[];private exits:{time:number;wait:number}[]=[];private serials=[0,0,0,0,0];private lastSample=-Infinity;private phase:PhaseProvider;private conflicts:ReturnType<typeof routeConflicts>;
 constructor(routes:TrafficRoute[],options:{warmup?:number;phase?:PhaseProvider}={}){this.routes=routes;this.conflicts=routeConflicts(routes);this.phase=options.phase||phaseAt;this.reset(options.warmup??176);}
 reset(warmup=176){this.vehicles=[];this.completed=0;this.freeTurnsCompleted=0;this.nextId=0;this.slots.clear();this.serials=[0,0,0,0,0];this.exits=[];this.history=[];this.time=-warmup;this.arrivals=ORIGINS.map((_,i)=>this.time+i*1.2);this.lastSample=-Infinity;for(let i=0;i<Math.round(warmup/FIXED_STEP);i++)this.step(1);this.time=0;this.completed=0;this.freeTurnsCompleted=0;for(const h of this.history){h.completed=0;h.freeTurnsCompleted=0;}this.record();}
 advanceTo(target:number,demand=1){if(target<this.time-FIXED_STEP){this.reset();}while(this.time+FIXED_STEP<=target+1e-8)this.step(demand);}
 private spawn(originIndex:number,demand:number){
  const origin=ORIGINS[originIndex],choices=this.routes.filter(r=>r.origin===origin),serial=this.serials[originIndex];
  // Interleave destinations deterministically, including the unsignalized turns.
  const route=choices[(serial*3+originIndex)%choices.length];if(this.vehicles.filter(v=>v.route.origin===origin).length>=10){this.arrivals[originIndex]=this.time+1;return;}const id=this.nextId;
  const bus=id%17===0,length=bus?11.8:id%7===0?5.4:4.6,width=bus?2.94:2.32;const s=length/2+.2;const pose=sampleRoute(route,s);
  if(this.vehicles.length>=MAX_VEHICLES||this.vehicles.some(v=>vehiclesOverlap({pose,length,width},v,2.5))){this.arrivals[originIndex]=this.time+.4;return;}
  this.vehicles.push({id:this.nextId++,route,s,speed:3,length,width,color:COLORS[id%COLORS.length],pose,wait:0,age:0,passedGate:route.gate===null,opacity:0,blockedBy:null});this.serials[originIndex]++;
  this.arrivals[originIndex]=this.time+(originIndex<3?20:27)/demand+(serial%3)*.35;
 }
 private step(demand:number){
  this.time+=FIXED_STEP;
  for(let i=0;i<ORIGINS.length;i++)if(demand>0&&this.time>=this.arrivals[i])this.spawn(i,demand);
  const phase=this.phase(this.time);
  const alive=new Map(this.vehicles.map(v=>[v.id,v]));
  for(const [zone,holders] of this.slots){
   for(const id of holders){
    const v=alive.get(id);
    if(!v||!v.passedGate&&signalColor(phase,v.route.group)!=='green'||v.s-v.length/2>Math.max(...v.route.zones.filter(z=>z.id===zone).map(z=>z.exit))+3)holders.delete(id);
   }
   if(!holders.size)this.slots.delete(zone);
  }
  const onRing=(v:VehicleState)=>v.route.ringStart!==null&&v.s>=v.route.ringStart-2&&v.s<=v.route.ringEnd!+v.length/2;
  const order=[...this.vehicles].sort((a,b)=>Number(onRing(b))-Number(onRing(a))||b.wait-a.wait||a.id-b.id);
  for(const v of order){
   v.age+=FIXED_STEP;v.blockedBy=null;let barrier=Infinity;
   if(!v.passedGate&&v.route.gate!==null&&signalColor(phase,v.route.group)!=='green'){barrier=v.route.gate-v.length/2-1;v.blockedBy='signal';}
   // Look along the actual curved route, not only the vehicle heading. This
   // handles different destinations sharing the same approach/exit lane.
   const lookAhead=Math.max(14,v.speed*v.speed/5+v.length+GAP);
   for(const other of this.vehicles){
    if(other.id===v.id||Math.hypot(other.pose.x-v.pose.x,other.pose.z-v.pose.z)>lookAhead+other.length)continue;
    let best=Infinity,at=0;
    for(let s=v.s+1;s<=Math.min(v.route.length,v.s+lookAhead);s+=1.5){const p=sampleRoute(v.route,s),d=Math.hypot(other.pose.x-p.x,other.pose.z-p.z);if(d<best){best=d;at=s;}}
    if(best<2.25&&at>v.s+1){const stop=at-other.length/2-v.length/2-GAP;if(stop<barrier){barrier=Math.max(v.s,stop);v.blockedBy='traffic';}}
   }
   // Vehicles forming the same approach platoon share reservations. Conflicting
   // approaches yield before the first unresolved crossing to leave the ring open.
   const first=v.route.zones[0];
   const cleared=!first||v.s-v.length/2>first.exit+3;
   if(first&&!cleared&&!this.slots.get(first.id)?.has(v.id)){
    const stop=Math.min(first.enter-4,v.route.gate??Infinity)-v.length/2-1;
    const signalAllows=v.passedGate||signalColor(phase,v.route.group)==='green';
    const available=v.route.zones.every(z=>{
     const holders=this.slots.get(z.id);
     const conflicts=this.conflicts.get(v.route)?.get(z.id);
     return !holders||!conflicts||[...holders].every(id=>!conflicts.has(alive.get(id)!.route));
    });
    if(v.s>=stop-2&&barrier>=stop+.12&&signalAllows&&available){
     for(const zone of v.route.zones){
      if(!this.slots.has(zone.id))this.slots.set(zone.id,new Set());
      this.slots.get(zone.id)!.add(v.id);
     }
    }else if(stop<barrier){
     barrier=Math.max(v.s,stop);v.blockedBy='yield';
    }
   }
   const gap=Math.max(0,barrier-v.s),cruise=onRing(v)?5.1:v.route.freeTurn?6.5:7.2;
   const desired=Math.min(cruise,Math.sqrt(2*2.5*gap));
   const acceleration=desired>v.speed?1.8:3.8;
   let speed=v.speed+Math.max(-acceleration*FIXED_STEP,Math.min(acceleration*FIXED_STEP,desired-v.speed));
   let advance=Math.min(speed*FIXED_STEP,gap,v.route.length-v.s);
   const safe=(amount:number)=>{for(const fraction of [.5,1]){const pose=sampleRoute(v.route,v.s+amount*fraction);for(const other of this.vehicles){if(other.id!==v.id&&vehiclesOverlap({pose,length:v.length,width:v.width},other,.18)){return false;}}}return true;};
   if(advance>0&&!safe(advance)){let lo=0,hi=advance;for(let i=0;i<9;i++){const mid=(lo+hi)/2;if(safe(mid))lo=mid;else hi=mid;}advance=lo;speed=advance/FIXED_STEP;v.blockedBy='traffic';}
   v.s+=advance;v.speed=Math.max(0,speed);v.pose=sampleRoute(v.route,v.s);
   if(v.route.gate!==null&&v.s+v.length/2>=v.route.gate-.05&&signalColor(phase,v.route.group)==='green')v.passedGate=true;
   if(v.speed<.45)v.wait+=FIXED_STEP;
   v.opacity=Math.min(1,Math.max(0,(v.s-v.length/2)/18),Math.max(0,(v.route.length-v.s-v.length/2)/18));
  }
  this.vehicles=this.vehicles.filter(v=>{if(v.s>=v.route.length-.01){this.completed++;if(v.route.freeTurn)this.freeTurnsCompleted++;this.exits.push({time:this.time,wait:v.wait});return false;}return true;});
  this.exits=this.exits.filter(e=>this.time-e.time<=120);
  if(this.time-this.lastSample>=.999)this.record();
 }
 snapshot():TrafficSnapshot{
  const queues=[0,0,0,0];for(const v of this.vehicles)if(!v.passedGate&&v.speed<.45)queues[v.route.group]++;
  const waits=[...this.exits.map(e=>e.wait),...this.vehicles.map(v=>v.wait)];
  return {time:this.time,queues,queue:queues.reduce((a,b)=>a+b,0),active:this.vehicles.length,completed:this.completed,delay:waits.length?waits.reduce((a,b)=>a+b,0)/waits.length:0,occupancy:Math.min(99,Math.round(this.vehicles.reduce((s,v)=>s+v.length+GAP,0)/11)),volume:this.exits.filter(e=>this.time-e.time<=60).length*60,freeTurnsCompleted:this.freeTurnsCompleted};
 }
 private record(){this.history.push(this.snapshot());this.lastSample=this.time;if(this.history.length>240)this.history.shift();}
 snapshotAt(time:number){return [...this.history].reverse().find(s=>s.time<=time)||this.history[0]||this.snapshot();}
}
