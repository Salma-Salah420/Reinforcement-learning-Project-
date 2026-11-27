/* Shared simulation for both the browser and the headless experiment. Units: metres, seconds. */
const Midan=(()=>{
 const keys=['W','E','M','C','L','N','R'], lengths=[4.6,4.0,4.9,6.4,10.3,4.6,5.6,4.7];
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function rng(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
 function prep(data){
  for(const lane of Object.values(data.lanes)){
   lane.dist=[0];for(let i=1;i<lane.points.length;i++){const a=lane.points[i-1],b=lane.points[i];lane.dist.push(lane.dist.at(-1)+Math.hypot(b[0]-a[0],b[1]-a[1]))}
   lane.length=lane.dist.at(-1);
  }
  return data;
 }
 function sample(l,d){let i=1;while(i<l.dist.length-1&&l.dist[i]<d)i++;
  const a=l.points[i-1],b=l.points[i],f=clamp((d-l.dist[i-1])/Math.max(.000001,l.dist[i]-l.dist[i-1]),0,1);
  return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,angle:Math.atan2(b[1]-a[1],b[0]-a[0])}
 }
 function scenario(net,cfg,seed){
  const random=rng(seed), pool=[];
  if(cfg.mix.length!==8||cfg.mix.some(v=>!Number.isInteger(v)||v<0)||cfg.mix.reduce((a,b)=>a+b,0)!==cfg.vehicles||cfg.mix[0]<1||cfg.mix[1]<1)throw Error('Invalid vehicle mix');
  cfg.mix.forEach((n,m)=>{for(let i=0;i<n;i++){const id=(m>=4?20:0)+(i%10>=5?40:0)+(m%4)*5+i%5;pool.push({model:m,design:id})}});
  const heroes=[0,1].map(m=>pool.splice(pool.findIndex(c=>c.model===m),1)[0]);
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
  pool.splice(12,0,heroes[0]);pool.splice(16,0,heroes[1]);let depart=0;
  return pool.map((spec,id)=>{
   const hero=id===12?'g':id===16?'s':null;
   const origin=hero?cfg.heroRoutes[hero][0]:keys[Math.floor(random()*keys.length)],choices=Object.keys(net.routes[origin]);
   const dest=hero?cfg.heroRoutes[hero][1]:choices[Math.floor(random()*choices.length)];
   const variants=net.routes[origin][dest];if(!variants)throw Error('Disconnected route '+origin+' '+dest);
   const route=variants[hero?0:Math.floor(random()*variants.length)];depart+=cfg.launchInterval[0]+random()*(cfg.launchInterval[1]-cfg.launchInterval[0]);
   return {id,...spec,hero,origin,dest,route,depart:Math.round(depart*4)/4,length:lengths[spec.model],vmax:spec.model===4?7+random()*1.3:8+random()*3, reaction:.4+random()*.55};
  })
 }
 class Sim{
  constructor(net,cfg,demand){
   this.net=net;this.cfg=cfg;this.cars=demand.map(c=>({...c,state:'pending',i:0,d:0,v:0,wait:0,admission:null,end:null,passed:Boolean(c.bypass),braked:false,release:0,total:c.route.reduce((s,k)=>s+net.lanes[k].length,0),covered:0}));
   this.t=0;this.active=[];this.complete=0;this.phase=0;this.next=0;this.color='green';this.age=0;this.green=cfg.minimumGreen;this.request=0;this.red=keys.map(()=>0);this.integral=0;this.peak=0;this.byOrigin=keys.map(()=>0);this.switches=0;
  }
  get done(){return this.complete===this.cars.length}
  get group(){return this.net.phases[this.phase]}
  light(k){return this.group.includes(k)?this.color:'red'}
  obs(){
   const queue=keys.map(()=>0),sum=keys.map(()=>0),down=keys.map(()=>0),density=keys.map(()=>0);
   for(const c of this.cars){if(c.state==='done'||c.depart>this.t)continue;
    const k=keys.indexOf(c.origin);density[k]++;
    if(c.passed)down[k]++;
    if(!c.passed&&(c.state==='pending'||c.v<.1)){queue[k]++;sum[k]+=c.wait;}
   }
   const avg=sum.map((v,k)=>queue[k]?v/queue[k]:0);
   const occ=keys.map(k=>{
     const ids=new Set(Object.values(this.net.routes[k]).flatMap(variants=>variants.map(route=>{const i=route.findIndex(l=>this.net.lanes[l].road===this.net.gateRoad[k]);return route[Math.min(i+2,route.length-1)]})));
     let capacity=0,used=0;for(const id of ids)capacity+=this.net.lanes[id].length;
     for(const car of this.active)if(ids.has(car.route[car.i]))used+=car.length;
     return Math.min(1,used/Math.max(1,capacity));
   });
   const total=queue.reduce((a,b)=>a+b,0),vector=[...queue.map(v=>Math.min(1,v/20)),...avg.map(v=>Math.min(1,v/120)),...occ,...density.map(v=>Math.min(1,v/30)),...this.net.phases.map((_,k)=>+(k===this.phase)),+ (this.color==='green'),+(this.color==='yellow'),this.age/this.cfg.maximumGreen,total/this.cars.length];
   return {vector,queue,queues:Object.fromEntries(keys.map((k,i)=>[k,queue[i]])),avg,occ,density,total,phase:this.phase,color:this.color,age:this.age,time:this.t,completed:this.complete,active:this.active.length,pending:this.cars.length-this.complete-this.active.length};
  }
  mask(){
   const phases=this.net.phases;
   const demand=keys.map(k=>this.cars.some(c=>c.origin===k&&!c.passed&&c.state!=='done'&&c.depart<=this.t));
   const max=Math.max(...this.red.map((v,i)=>demand[i]?v:0));
   const oldest=this.red.findIndex((v,i)=>demand[i]&&v===max);
   return phases.map((p,i)=>(this.age<this.cfg.maximumGreen||i!==this.phase)&&(max<this.cfg.maxRed||p.includes(keys[oldest])));
  }
  safeAction(action){const m=this.mask();return m[action]?action:m.findIndex(Boolean)}
  select(controller,weights){
   const o=this.obs(),m=this.mask(),allowed=m.map((v,i)=>v?i:-1).filter(i=>i>=0);
   if(controller==='fixed'){return this.age<this.cfg.fixedGreen&&m[this.phase]?this.phase:allowed.find(i=>i>this.phase)??allowed[0]}
   const values=controller==='dqn'?inference(weights,o.vector):this.net.phases.map(p=>p.reduce((v,k)=>v+o.queue[keys.indexOf(k)],0));
   return allowed.reduce((a,b)=>values[b]>values[a]?b:a,allowed[0])
  }
  signals(dt){
   this.age+=dt;
   if(this.color==='green'&&this.age>=this.green){
    const a=this.safeAction(this.request);
    if(a===this.phase&&this.age<this.cfg.maximumGreen)this.green=Math.min(this.cfg.maximumGreen,this.green+this.cfg.extension);
    else{this.next=a;this.color='yellow';this.age=0}
   }else if(this.color==='yellow'&&this.age>=this.cfg.yellow){this.age=0;this.color='red'}
   else if(this.color==='red'&&this.age>=this.cfg.allRed){this.age=0;this.color='green';this.phase=this.next;this.green=this.cfg.minimumGreen;this.switches++}
   keys.forEach((k,i)=>this.red[i]=this.light(k)==='green'?0:this.red[i]+dt)
  }
  pose(c){return sample(this.net.lanes[c.route[c.i]],c.d)}
  tick(){
   if(this.done)return;const dt=this.cfg.dt;this.signals(dt);this.t+=dt;
   const occupied=new Map();
   const add=c=>{const id=c.route[c.i];if(!occupied.has(id))occupied.set(id,new Set());occupied.get(id).add(c)};
   this.active.forEach(add);
   for(const c of this.cars){
    if(c.state!=='pending'||c.depart>this.t)continue;
    if([...(occupied.get(c.route[0])||[])].some(b=>b.d<(b.length+c.length)/2+1.8)){c.wait+=dt;continue}
    c.state='active';c.admission=this.t;c.release=this.t+c.reaction;this.active.push(c);add(c);
   }
   for(const c of this.active){
    const id=c.route[c.i],lane=this.net.lanes[id];let free=Infinity;
    const gate=this.net.gateRoad[c.origin],stop=Math.max(0,lane.length-1.5-c.length/2);
    if(!c.passed&&lane.road===gate&&this.light(c.origin)!=='green'&&c.d<=stop+1e-6)free=stop-c.d;
    let offset=-c.d;
    for(let j=c.i;j<c.route.length&&offset<35;j++){
     const key=c.route[j];
     for(const b of occupied.get(key)||[]){if(c===b)continue;const gap=offset+b.d;if(gap>0)free=Math.min(free,gap-(b.length+c.length)/2-1.6)}
     offset+=this.net.lanes[key].length;
    }
    // Reserve the remaining crossing zones together, in route order, before the first junction.
    // This avoids two vehicles holding intersecting short connectors while waiting for each other.
    c.locks=(c.locks||[]).filter(e=>c.covered<e.until);
    if(c.i===0&&!c.reserved&&lane.length-c.d<c.length/2+22){
     const requested=[];let along=lane.length;
     for(const k of c.route.slice(1)){
      along+=this.net.lanes[k].length;
      if(this.net.mutex?.[k])requested.push({key:k,until:along+c.length/2+1.6});
     }
     const occupiedConflict=this.active.some(b=>b!==c&&(b.locks||[]).some(e=>requested.some(r=>this.net.mutex[r.key].includes(e.key))));
     if(occupiedConflict)free=Math.min(free,Math.max(0,lane.length-c.d-c.length/2-1));
     else if(free>.15&&![...(occupied.get(id)||[])].some(b=>b!==c&&b.d>c.d)){c.reserved=true;c.locks=requested}
    }
    free=Math.max(0,free);
    const target=Math.min(c.vmax,Math.sqrt(2*2.8*free),free/(.75+dt));
    if(target<.15){c.braked=true;c.release=this.t+c.reaction}
    const desired=c.braked&&this.t<c.release?0:target;
    if(this.t>=c.release)c.braked=false;
    const speed=clamp(desired,Math.max(0,c.v-3.5*dt),c.v+1.8*dt);
    let move=Math.min(free,speed*dt);if(free<.025)move=0;
    c.v=move/dt;if(c.v<.1)c.wait+=dt;
    if(!c.passed&&lane.road===gate&&c.d+move>stop+1e-6)c.passed=true;
    c.covered+=move;c.d+=move;
    while(c.d>=this.net.lanes[c.route[c.i]].length-1e-9){
     occupied.get(c.route[c.i]).delete(c);
     c.d-=this.net.lanes[c.route[c.i]].length;
     if(c.i+1===c.route.length){c.d=this.net.lanes[c.route[c.i]].length;c.end=this.t;c.v=0;c.state='done';this.complete++;break}
     c.i++;add(c)
    }
   }
   this.active=this.active.filter(c=>c.state==='active');
   const q=keys.map(()=>0);for(const c of this.cars)if(c.depart<=this.t&&c.state!=='done'&&!c.passed&&(c.state==='pending'||c.v<.1))q[keys.indexOf(c.origin)]++;
   const total=q.reduce((a,b)=>a+b,0);this.integral+=total*dt;this.peak=Math.max(this.peak,total);q.forEach((v,i)=>this.byOrigin[i]+=dt*v);
  }
  step(action){
   if(!Number.isInteger(action)||!this.net.phases[action])throw Error('Invalid phase');
   this.request=action;for(let j=0;j<this.cfg.decisionSeconds/this.cfg.dt&&!this.done;j++)this.tick();
   const o=this.obs();return {observation:o,reward:-o.total,done:this.done}
  }
  metrics(){const c=this.cars,n=c.length,total=c.reduce((s,v)=>s+v.wait,0),h=tag=>c.find(v=>v.hero===tag);
   return {duration:this.t,completed:this.complete,galal:h('g').end===null?null:h('g').end-h('g').depart,samiha:h('s').end===null?null:h('s').end-h('s').depart,galalArrival:h('g').end,samihaArrival:h('s').end,meanWait:total/n,totalWait:total,meanQueue:this.integral/Math.max(this.t,.01),maxQueue:this.peak,throughput:this.complete*3600/Math.max(this.t,.01),meanTravel:this.done?c.reduce((s,v)=>s+v.end-v.depart,0)/n:null,approachWait:keys.map(k=>c.filter(v=>v.origin===k).reduce((s,v)=>s+v.wait,0)),queueSeconds:this.byOrigin.slice()}
  }
 }
 function inference(w,x){const layer=(input,W,b,relu)=>b.map((v,j)=>{let z=v;for(let i=0;i<input.length;i++)z+=input[i]*W[i][j];return relu?Math.max(0,z):z});return layer(layer(x,w.W1,w.b1,true),w.W2,w.b2,false)}
 return {keys,prep,rng,scenario,Sim,inference,sample};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Midan;
