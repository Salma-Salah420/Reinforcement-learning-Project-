/* The geographic graph owns the traffic clock. A second centerline per lane registers its pose to the illustration. */
const IllustratedTraffic=(()=>{
 function configure(net,plate){
  Object.assign(net.lanes,plate.extra);
  for(const exits of Object.values(net.routes))for(const [dest,variants] of Object.entries(exits)){
   exits[dest]=variants.map(route=>route.flatMap(id=>plate.split[id]||[id]));
  }
  Midan.prep(net);
 }
 function demand(net,cfg,seed,plate){
  const cars=Midan.scenario(net,cfg,seed),random=Midan.rng(seed+401);
  const profile=seed===9002?'bridge':seed===9003?'nile':'mixed';
  const transit=Object.keys(plate.bypass);
  const eligible=cars.filter(c=>!c.hero);
  // Shuffle assignments independently of departure time and vehicle type.
  for(let i=eligible.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[eligible[i],eligible[j]]=[eligible[j],eligible[i]]}
  const count=profile==='nile'?21:profile==='bridge'?6:12;
  eligible.forEach((c,i)=>{
   if(i<count){
    const kind=transit[i%transit.length];c.bypass=kind;c.route=plate.bypass[kind];c.origin=kind==='tunnel-north'?'C':'N';c.dest=kind==='tunnel-south'?'c':'n';return;
   }
   if(profile==='mixed'||random()>.65)return;
   const origins=profile==='bridge'?['W','E','W','M']:['N','R','L','C'];
   c.origin=origins[Math.floor(random()*origins.length)];const choices=Object.keys(net.routes[c.origin]);
   c.dest=profile==='bridge'&&choices.includes('b')?'b':choices[Math.floor(random()*choices.length)];
   const routes=net.routes[c.origin][c.dest];c.route=routes[Math.floor(random()*routes.length)];
  });
  return cars;
 }
 function viewer(host,net,media,plate){
  const w=1624,h=969,area=document.createElement('div'),sheet=document.createElement('div'),bg=new Image(),cv=document.createElement('canvas');
  area.className='illustration';sheet.className='plate-sheet';bg.src=media['aerial-v5'];bg.alt='ميدان الجلاء من فوق';cv.width=w;cv.height=h;
  sheet.append(bg,cv);area.append(sheet);host.prepend(area);
  const ctx=cv.getContext('2d'),stencil=document.createElement('canvas');stencil.width=w;stencil.height=h;
  const mask=new Image();let maskPixels,maskReady=false;mask.onload=()=>{const g=stencil.getContext('2d');g.drawImage(mask,0,0);const p=g.getImageData(0,0,w,h);
   for(let i=0;i<p.data.length;i+=4)p.data[i+3]=p.data[i];maskPixels=p.data;g.putImageData(p,0,0);maskReady=true};mask.src=media['plate-mask'];
  const sprites=Array.from({length:80},(_,i)=>{const im=new Image();im.src=media[spriteKey(i)];return im});
  const mapped=Midan.prep({lanes:Object.fromEntries(Object.entries(plate.lanes).map(([k,points])=>[k,{points}]))}).lanes;
  const arrivalNames={b:'كوبري الجلاء',d:'شارع التحرير',n:'كورنيش النيل',a:'شارع السد العالي',c:'شارع شارل دي جول'};
  const tripBox=document.createElement('button');tripBox.className='trip-detail';tripBox.hidden=true;tripBox.setAttribute('aria-label','قفل تفاصيل العربية');host.append(tripBox);tripBox.onclick=()=>tripBox.hidden=true;
  let hits=[],pointerStart=null;
  const state={mode:'aerial',hero:'g',site:2,head:0,tilt:0},debug={visible:false},routes={visible:false};
  let scene3d,simNow,zoom=1,dx=0,dy=0,drag=null,scale=1,snapshot=new Map(),clock=-1,lastPaint='';
  function layout(){const W=area.clientWidth,H=area.clientHeight;if(!W||!H)return;scale=Math.min(W/w,H/h)*zoom;
   dx=Math.max(-w*scale*.47,Math.min(w*scale*.47,dx));dy=Math.max(-h*scale*.47,Math.min(h*scale*.47,dy));
   sheet.style.transform='translate('+((W-w*scale)/2+dx)+'px,'+((H-h*scale)/2+dy)+'px) scale('+scale+')';
  }
  const observer=new ResizeObserver(layout);observer.observe(area);
  area.onpointerdown=e=>{pointerStart=drag=[e.clientX,e.clientY];area.setPointerCapture(e.pointerId)};
  area.onpointermove=e=>{if(!drag)return;dx+=e.clientX-drag[0];dy+=e.clientY-drag[1];drag=[e.clientX,e.clientY];layout()};area.onpointercancel=()=>{pointerStart=drag=null};
  area.onpointerup=e=>{drag=null;if(!pointerStart||Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])>5)return;
   const bounds=cv.getBoundingClientRect(),x=(e.clientX-bounds.left)*w/bounds.width,y=(e.clientY-bounds.top)*h/bounds.height;
   const hit=hits.map(v=>({...v,d:Math.hypot(v.x-x,v.y-y)})).filter(v=>v.d<Math.max(12,9/scale)).sort((a,b)=>a.d-b.d)[0];tripBox.hidden=!hit;
   if(hit){const c=hit.car,names={'tunnel-north':'نفق العجوزة في اتجاه الكورنيش','tunnel-south':'نفق العجوزة في اتجاه شارل دي جول',turn:'ملف شارع النيل'};
    const title=c.hero==='g'?'عمو جلال':c.hero==='s'?'سيتو سميحة':inkModels[c.model];
    tripBox.textContent=title+' · '+(names[c.bypass]||'من '+net.roads[net.gateRoad[c.origin]].name+' إلى '+arrivalNames[c.dest]);}
  };
  area.addEventListener('wheel',e=>{e.preventDefault();const r=area.getBoundingClientRect(),x=e.clientX-r.left-area.clientWidth/2,y=e.clientY-r.top-area.clientHeight/2,old=zoom;zoom=Math.max(.8,Math.min(4,zoom*Math.exp(-e.deltaY*.0014)));dx=x-(x-dx)*zoom/old;dy=y-(y-dy)*zoom/old;layout()},{passive:false});
  function pose(c){const id=c.route[c.i],l=mapped[id];const p=Midan.sample(l,c.d/net.lanes[id].length*l.length);return {...p,hidden:!!net.lanes[id].hidden}}
  function label(str,x,y,fill){ctx.font='bold 14px Tahoma';const width=ctx.measureText(str).width+16;ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x-width/2,y-18,width,21,8);ctx.fill();ctx.fillStyle='#fff8e5';ctx.textAlign='center';ctx.fillText(str,x,y-2)}
  function path(route,color,width){ctx.beginPath();for(const k of route){if(net.lanes[k].hidden)continue;const points=mapped[k].points;ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p)}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  function draw(sim,alpha,dt){
   if(state.mode!=='aerial'){Object.assign(scene3d.state,{hero:state.hero,site:state.site});scene3d.debug.visible=debug.visible;scene3d.routes.visible=routes.visible;scene3d.draw(sim,alpha,dt);return}
   const stamp=[sim.t,alpha,debug.visible,routes.visible,maskReady,bg.complete,sprites.every(i=>i.complete)].join('|');if(stamp===lastPaint)return;lastPaint=stamp;
   if(clock!==sim.t){for(const c of sim.active){const p=pose(c),prev=snapshot.get(c.id);snapshot.set(c.id,{old:prev?.p||p,p})}clock=sim.t}
   ctx.clearRect(0,0,w,h);const tags=[];hits=[];
   if(debug.visible){ctx.globalAlpha=.55;for(const [k,l] of Object.entries(mapped))if(!k.includes('>')&&!net.lanes[k].hidden)path([k],'#82cde1',1.3);ctx.globalAlpha=1}
   if(routes.visible)for(const c of sim.cars.filter(c=>c.hero))path(c.route,c.hero==='g'?'#32b4a1':'#e5ad46',3);
   if(!maskReady)return;
   for(const c of sim.active){const {old,p}=snapshot.get(c.id);if(p.hidden)continue;
    const a=old.hidden?1:alpha,x=old.x+(p.x-old.x)*a,y=old.z+(p.z-old.z)*a,theta=old.angle+Math.atan2(Math.sin(p.angle-old.angle),Math.cos(p.angle-old.angle))*a;
    const im=sprites[c.design];if(!im.naturalWidth)continue;
    const length=c.length*3.95,width=([1.78,1.64,1.84,1.98,2.42,1.78,1.95,1.86][c.model])*4.65;
    ctx.save();ctx.translate(x,y);ctx.rotate(theta);ctx.shadowColor='#29232488';ctx.shadowBlur=1.5;ctx.shadowOffsetY=1.3;
    ctx.drawImage(im,-length/2,-width/2,length,width);ctx.restore();
    if(maskPixels[(Math.round(y)*w+Math.round(x))*4+3]){hits.push({car:c,x,y});if(c.hero)tags.push([c,x,y]);}
   }
   ctx.globalCompositeOperation='destination-in';ctx.drawImage(stencil,0,0);ctx.globalCompositeOperation='source-over';
   for(const [k,x,y] of [['W',750,480],['M',751,576],['C',924,543],['E',1085,344],['L',865,277],['N',885,284],['R',1077,449]]){
    ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle={green:'#62d993',yellow:'#ffcc62',red:'#f17864'}[sim.light(k)];ctx.fill();ctx.strokeStyle='#253635';ctx.lineWidth=1.6;ctx.stroke()}
   for(const [c,x,y] of tags)label(c.hero==='g'?'جلال':'سميحة',x,y-9,c.hero==='g'?'#246f68':'#966321');
   if(debug.visible||namesVisible){for(const [k,s] of Object.entries({W:[626,527],E:[1310,280],M:[506,770],C:[790,806],N:[954,110],R:[1150,677]})){
    const road=net.roads[net.gateRoad[k]];label(road.name,s[0],s[1],'#344644da')}}
  }
  let namesVisible=false;
  function reset(sim){tripBox.hidden=true;simNow=sim;snapshot.clear();clock=-1;lastPaint='';scene3d?.reset(sim)}
  function change(mode){
   if(mode!=='aerial'&&!scene3d){scene3d=createView(host,net,media);scene3d.reset(simNow)}
   tripBox.hidden=true;state.mode=mode;area.hidden=mode!=='aerial';
   if(scene3d){scene3d.renderer.domElement.hidden=mode==='aerial';scene3d.change(mode==='orbit'?'aerial':mode)}
   if(mode==='aerial'){snapshot.clear();clock=-1;lastPaint='';layout()}
  }
  function resetCam(){if(state.mode==='aerial'){zoom=1;dx=dy=0;layout()}else scene3d?.resetCam()}
  return {state,debug,routes,change,draw,reset,resetCam,pose,setNames(on){namesVisible=on;lastPaint=''},get renderer(){return scene3d?.renderer}};
 }
 return {configure,demand,viewer};
})();
