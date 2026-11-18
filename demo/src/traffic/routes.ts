import {type Point} from '../model.ts';

export type NetworkRoad={id:string;points:Point[];length:number;name:string;tags:Record<string,string>};
export type SourceNetwork={roads:NetworkRoad[]};
export type TrafficOrigin='tahrir'|'bridge'|'kornish'|'charles'|'nil';
export type TrafficExit='tahrir'|'bridge'|'kornish'|'south';
export type RouteSample={x:number;z:number;angle:number};
export type TrafficRoute={id:string;origin:TrafficOrigin;exit:TrafficExit;group:number;freeTurn:boolean;points:Point[];distances:number[];length:number;gate:number|null;ringStart:number|null;ringEnd:number|null;wayIds:string[];zones:{id:string;enter:number;exit:number}[]};
export const CONFLICT_ZONES=[
 {id:'bridge-turn-fork',x:60,z:-20,radius:10},
 {id:'nil-turn-fork',x:55,z:42,radius:9},
 {id:'west-entry-south-exit',x:-16.498,z:19.459,radius:9},
 {id:'west-exit',x:-23.658,z:-9.217,radius:7},
 {id:'bridge-entry-kornish-exit',x:30,z:-19,radius:10},
 {id:'north-entries',x:5,z:-24.8,radius:16},
 {id:'east-entries-exits',x:24,z:8,radius:10},
 {id:'bridge-right-merge',x:30.134,z:-40.175,radius:6},
 {id:'nil-right-merge',x:50.766,z:-9.128,radius:6},
];
const ENTRY:Record<TrafficOrigin,Point>={tahrir:[-16.498,19.459],bridge:[7.941,-23.878],kornish:[2.226,-25.091],charles:[21.798,12.835],nil:[21.798,12.835]};
const EXIT:Record<TrafficExit,Point>={tahrir:[-23.658,-9.217],bridge:[23.195,10.03],kornish:[25.21,.557],south:[-16.498,19.459]};
export const STOP_POINTS:Record<TrafficOrigin,Point>={tahrir:[-57.184,17.511],bridge:[32.774,-19.247],kornish:[2.881,-29.01],charles:[14.561,27.073],nil:[37.959,24.045]};
export const ORIGIN_GROUP:Record<TrafficOrigin,number>={tahrir:0,bridge:1,kornish:2,charles:3,nil:3};
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function cumulative(points:Point[]){const d=[0];for(let i=1;i<points.length;i++)d.push(d[i-1]+distance(points[i-1],points[i]));return d;}
export function sampleRoute(route:Pick<TrafficRoute,'points'|'distances'|'length'>,s:number):RouteSample{
 s=Math.min(route.length,Math.max(0,s));let lo=0,hi=route.distances.length-1;
 while(lo+1<hi){const m=(lo+hi)>>1;if(route.distances[m]<=s)lo=m;else hi=m;}
 const a=route.points[lo],b=route.points[hi],f=(s-route.distances[lo])/Math.max(.001,route.distances[hi]-route.distances[lo]);
 return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,angle:Math.atan2(b[0]-a[0],b[1]-a[1])};
}
export function projectDistance(route:Pick<TrafficRoute,'points'|'distances'|'length'>,p:Point,max=Infinity){
 let best=Infinity,at=0;
 for(let i=1;i<route.points.length&&route.distances[i-1]<=max;i++){const a=route.points[i-1],b=route.points[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz;const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l2));const d=Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);if(d<best){best=d;at=route.distances[i-1]+Math.sqrt(l2)*t;}}
 return at;
}
export function createTrafficRoutes(network:SourceNetwork):TrafficRoute[]{
 const roads=new Map(network.roads.map(r=>[r.id,r]));
 function way(id:string,from?:Point,to?:Point):Point[]{const p=roads.get(id)?.points;if(!p)throw new Error(`Missing source way ${id}`);const index=(q:Point)=>{const i=p.findIndex(v=>distance(v,q)<.03);if(i<0)throw new Error(`Missing shared node in way ${id}: ${q}`);return i;};const start=from?index(from):0,end=to?index(to):p.length-1;if(start>end)throw new Error(`Wrong direction in one-way ${id}`);return p.slice(start,end+1);}
 function ring(from:Point,to:Point):Point[]{const p=roads.get('24749394')!.points.slice(0,-1),a=p.findIndex(v=>distance(v,from)<.03),b=p.findIndex(v=>distance(v,to)<.03);if(a<0||b<0)throw new Error('Roundabout connection missing');const out=[p[a]];let i=(a+1)%p.length;while(i!==b){out.push(p[i]);i=(i+1)%p.length;}out.push(p[b]);return out;}
 const result:TrafficRoute[]=[];
 for(const origin of Object.keys(ENTRY) as TrafficOrigin[])for(const exit of Object.keys(EXIT) as TrafficExit[]){
  const freeTurn=(origin==='tahrir'&&exit==='south')||(origin==='bridge'&&exit==='kornish')||(origin==='nil'&&exit==='bridge');
  const pieces:{id:string;points:Point[]}[]=[];
  const add=(id:string,from?:Point,to?:Point)=>pieces.push({id,points:way(id,from,to)});
  let split=0;
  if(origin==='tahrir')add('30595171');
  if(origin==='bridge'){add('24749289');add('24749354');}
  if(origin==='kornish')add('50219740');
  if(origin==='charles')add('34888545');
  if(origin==='nil')add('153834046');
  split=pieces.reduce((s,p)=>s+cumulative(p.points).at(-1)!,0);
  if(origin==='bridge')add(freeTurn?'1573722829':'33804465');
  if(origin==='nil')add(freeTurn?'50219753':'50219751');
  const beforeRing=pieces.reduce((s,p)=>s+cumulative(p.points).at(-1)!,0);
  if(!freeTurn)pieces.push({id:'24749394',points:ring(ENTRY[origin],EXIT[exit])});
  const afterRing=pieces.reduce((s,p)=>s+cumulative(p.points).at(-1)!,0);
  if(exit==='tahrir')add('24749403');
  if(exit==='south')add('50219737');
  if(exit==='kornish')add('50219745',freeTurn?[30.134,-40.175]:undefined);
  if(exit==='bridge'){add('50219749',freeTurn?[50.766,-9.128]:undefined);add('50219750');add('50219748');}
  const raw:Point[]=[];
  pieces.forEach(piece=>{if(raw.length&&distance(raw.at(-1)!,piece.points[0])>.03)throw new Error(`Disconnected route ${origin}/${exit} at ${piece.id}`);raw.push(...(raw.length?piece.points.slice(1):piece.points));});
  const ds=cumulative(raw),rawRoute={points:raw,distances:ds,length:ds.at(-1)!};
  // Dedicated right-turn lanes split BEFORE the signal. They blend back only at
  // their existing mapped merge; no arbitrary road or connection is invented.
  const initialOffset=freeTurn?(origin==='bridge'?1.65:4.2):(origin==='bridge'?-1.65:0);
  const resampled:Point[]=[];
  const count=Math.ceil(rawRoute.length/.75);
  for(let i=0;i<=count;i++){const s=i/count*rawRoute.length,p=sampleRoute(rawRoute,s);let offset=initialOffset;if(s>split)offset*=Math.max(0,1-(s-split)/18);const a=sampleRoute(rawRoute,Math.max(0,s-4)),b=sampleRoute(rawRoute,Math.min(rawRoute.length,s+4)),angle=Math.atan2(b.x-a.x,b.z-a.z);resampled.push([p.x-Math.cos(angle)*offset,p.z+Math.sin(angle)*offset]);}
  const route:TrafficRoute={id:`${origin}-${exit}`,origin,exit,group:ORIGIN_GROUP[origin],freeTurn,points:resampled,distances:cumulative(resampled),length:0,gate:null,ringStart:null,ringEnd:null,wayIds:pieces.map(p=>p.id),zones:[]};route.length=route.distances.at(-1)!;
  if(!freeTurn){route.ringStart=projectDistance(route,ENTRY[origin],beforeRing+2);route.ringEnd=route.ringStart+(afterRing-beforeRing);route.gate=projectDistance(route,STOP_POINTS[origin],route.ringStart);}
  for(const zone of CONFLICT_ZONES){let enter:number|null=null,last=0;for(let i=0;i<route.points.length;i++){const p=route.points[i],inside=Math.hypot(p[0]-zone.x,p[1]-zone.z)<zone.radius;if(inside){if(enter===null)enter=route.distances[i];last=route.distances[i];}else if(enter!==null){route.zones.push({id:zone.id,enter,exit:last});enter=null;}}if(enter!==null)route.zones.push({id:zone.id,enter,exit:last});}
  if(route.ringStart!==null){const entryZone=route.zones.find(z=>z.enter<=route.ringStart!+1&&z.exit>=route.ringStart!);if(entryZone){entryZone.enter=Math.min(entryZone.enter,route.ringStart-12);route.gate=Math.min(route.gate!,entryZone.enter-2);}}route.zones.sort((a,b)=>a.enter-b.enter);if(route.gate!==null&&route.zones.length)route.gate=Math.min(route.gate,route.zones[0].enter-4);result.push(route);
 }
 return result;
}


// Shared-lane movements can follow each other through a zone. Only paths that
// approach each other at a conflicting heading need mutually exclusive entry.
export function routeConflicts(routes:TrafficRoute[]){
 const samples=new Map<TrafficRoute,Map<string,RouteSample[]>>();
 for(const route of routes){
  const zones=new Map<string,RouteSample[]>();
  for(const zone of route.zones){
   if(!zones.has(zone.id))zones.set(zone.id,[]);
   const entries=zones.get(zone.id)!;
   for(let s=Math.max(0,zone.enter-6);s<=Math.min(route.length,zone.exit+6);s+=1.2)entries.push(sampleRoute(route,s));
  }
  samples.set(route,zones);
 }
 const conflicts=new Map<TrafficRoute,Map<string,Set<TrafficRoute>>>();
 for(const route of routes)conflicts.set(route,new Map());
 const add=(a:TrafficRoute,b:TrafficRoute,id:string)=>{
  const zones=conflicts.get(a)!;
  if(!zones.has(id))zones.set(id,new Set());
  zones.get(id)!.add(b);
 };
 for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++){
  const a=routes[i],b=routes[j];
  if(a.origin===b.origin)continue;
  for(const [id,points] of samples.get(a)!){
   const other=samples.get(b)!.get(id);
   if(other&&points.some(p=>other.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<5.4**2&&Math.cos(p.angle-q.angle)<.978))){
    add(a,b,id);add(b,a,id);
   }
  }
 }
 return conflicts;
}
