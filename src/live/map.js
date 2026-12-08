const el=id=>document.getElementById(id);
const canvas=el('canvas'), ctx=canvas.getContext('2d'), map=el('map'),sheet=el('sheet');
let district={bounds:cityBounds},world,state,previous=new Map(),arrival=0,w=0,h=0,m=1,zoom=1,dx=0,dy=0,drag=null;
let backing=document.createElement('canvas'), lastTime=-1, frameTime=100;
const lightColor=c=>({G:'#4dd78c',g:'#75c58b',r:'#ee554d',u:'#eba245',y:'#f5bb47',Y:'#f5bb47'})[c]||'#9b9b90';
function path(g,pts,close=false){g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(close)g.closePath()}
function fill(g,pts,color){path(g,pts,true);g.fillStyle=color;g.fill()}
function line(g,pts,color,width){path(g,pts);g.lineWidth=width;g.strokeStyle=color;g.stroke()}
function circ(g,x,y,r,color){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill()}
function worldTransform(g){const d=backing.width/w;g.setTransform(d*m,0,0,-d*m,d*(w/2+dx),d*(h/2+dy))}
function streetLabel(g,text,x,y,angle=0,color='#413f33'){
 g.save();g.translate(x,y);g.scale(1,-1);g.rotate(angle);g.font='bold 3.2px Tahoma, Arial';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=.95;g.strokeStyle='#faf4e1';g.strokeText(text,0,0);g.fillStyle=color;g.fillText(text,0,0);g.restore()
}
function redraw(){
 if(!world)return;
 w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
 const ratio=Math.min(2,window.devicePixelRatio||1);
 backing.width=canvas.width=Math.round(w*ratio);backing.height=canvas.height=Math.round(h*ratio);
 const [west,south,east,north]=district.bounds;
 const [xmin,ymin,xmax,ymax]=world.bounds;
 const fit=Math.min(w/(2*Math.max(-xmin,xmax)+32),h/(2*Math.max(-ymin,ymax)+32));
 m=Math.max(w/(east-west),h/(north-south),fit*zoom);
 dx=Math.max(w/2-east*m,Math.min(-w/2-west*m,dx));
 dy=Math.max(h/2+south*m,Math.min(-h/2+north*m,dy));
 const g=backing.getContext('2d');g.fillStyle='#8a857a';g.fillRect(0,0,backing.width,backing.height);worldTransform(g);
 const left=(-w/2-dx)/m, bottom=(dy-h/2)/m;
 const bounds=[left,bottom,left+w/m,bottom+h/m];
 const scenery=el('scenery').checked;
 if(scenery){drawRiver(g);drawCity(g,district,bounds,m)}
 drawRoads(g);drawTunnelRoute(g,.8);
 if(scenery){
   circ(g,0,0,35,'#d9b45a');circ(g,0,0,34,paving(g,'grass','#4f6b3a',6));const pool=paving(g,'water','#2f5a5c',12);
   for(const [x,y,r] of [[-13,-11,7],[7,-14,9],[-15,5,4],[7,11,5]]){
     circ(g,x,y,r+1,'#cfc6b6');circ(g,x,y,r,pool);
   }
 }
 if(m<.65){paintFrame(performance.now());return}
 streetLabel(g,'ميدان الجلاء',0,0);streetLabel(g,'شارع التحرير',-102,-13,-.22);
 streetLabel(g,'شارع المساحة',-88,-72,-.69);streetLabel(g,'كوبري الجلاء',135,41,-.27);
 streetLabel(g,'شارل ديجول',-4,-93,1.29);streetLabel(g,'السد العالي',-92,73,.62);
 streetLabel(g,'شارع النيل',50,-70,1.38);if(scenery)streetLabel(g,'نهر النيل',110,-55,0,'#34666b');
 paintFrame(performance.now());
}
function offsetLine(shape,d){
 return shape.map(([x,y],i,pts)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],sx=b[0]-a[0],sy=b[1]-a[1],n=Math.hypot(sx,sy)||1;return [x-sy*d/n,y+sx*d/n]});
}
// skipRamps: the 3D view cuts the ground there and builds the ramps as real geometry.
// Generated surface textures (assets/manifest.json runtime.materials), tiled every `metres`.
const PAVE={};
function paving(g,key,fallback,metres){
 let img=PAVE[key];if(!img)return fallback;
 if(img.width>256){ // tiles are drawn small; a 256 px copy keeps large fills fast
   const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(img,0,0,256,256);PAVE[key]=img=c;
 }
 const p=g.createPattern(img,'repeat');p.setTransform(new DOMMatrix().scale(metres/img.width));return p;
}
function drawRoads(g,{skipRamps=false}={}){
 const surface=world.lanes.filter(l=>!l.tunnel&&!(skipRamps&&l.ramp));
 const internal=world.internal.filter(l=>!l.tunnel);
 g.lineCap='butt';g.lineJoin='round';
 const asphalt=paving(g,'asphalt','#4e5557',7);
 for(const l of surface)line(g,l.shape,'#b8b1a3',l.width+5.5);   // sidewalk paving
 if(PAVE.sidewalk){g.save();g.globalAlpha=.45;const p=paving(g,'sidewalk','#b8b1a3',3.2);for(const l of surface)line(g,l.shape,p,l.width+5.5);g.restore()}
 for(const l of surface)line(g,l.shape,'#cfc9bb',l.width+1.3);   // curb
 for(const j of world.junctions)fill(g,j,asphalt);
 for(const l of internal)line(g,l.shape,asphalt,l.width+.1);
 for(const l of surface)line(g,l.shape,l.ramp?'#3b4244':asphalt,l.width+.12);
 for(const l of surface){
   if(l.index===l.count-1)continue;
   g.setLineDash([2.4,2.7]);line(g,offsetLine(l.shape,l.width/2),'#c9caba',.18);g.setLineDash([]);
 }
 // Stop line where SUMO stops the queue, zebra crossing just past it at the mouth of the approach.
 for(const ap of world.approaches||[]){
   const [a,b]=ap.stop,h=ap.heading*Math.PI/180,ux=Math.sin(h),uy=Math.cos(h);
   const back=(p,d)=>[p[0]-ux*d,p[1]-uy*d];
   line(g,[back(a,.3),back(b,.3)],'#f4f1e6',.45);
   const dx=b[0]-a[0],dy=b[1]-a[1],w=Math.hypot(dx,dy);
   for(let s=.45;s<w-.2;s+=1.1){
     const p=[a[0]+dx*s/w,a[1]+dy*s/w];
     line(g,[back(p,-.7),back(p,-3.7)],'#ece8da',.55);
   }
 }
 // Ramp retaining walls (2D only) and the route of the covered tunnel below ground.
 if(!skipRamps)for(const l of world.lanes.filter(l=>l.ramp)){
   if(l.index===0)line(g,offsetLine(l.shape,-l.width/2-.35),'#d8cdb2',.7);
   if(l.index===l.count-1)line(g,offsetLine(l.shape,l.width/2+.35),'#d8cdb2',.7);
 }
 for(const p of world.polygons)fill(g,p.shape,p.color);
}
function drawTunnelRoute(g,alpha=1){
 g.save();g.globalAlpha=alpha;g.setLineDash([3.2,2.4]);g.lineCap='butt';
 for(const l of world.lanes.filter(l=>l.tunnel&&l.index===0))line(g,offsetLine(l.shape,-.6),'#2b3a3c',1.3);
 g.setLineDash([]);g.restore();
}
function car(g,c,index,k){
 let [id,x,y,a,len,width,type,tunnel]=c;
 const before=previous.get(id);
 if(before&&Math.hypot(before[1]-x,before[2]-y)<14){
  x=before[1]+(x-before[1])*k;y=before[2]+(y-before[2])*k;a=before[3]+(((a-before[3]+540)%360)-180)*k;
 }
 const kind=vehicleKind(id,type),color=vehicleColor(id,kind);
 g.save();g.translate(x,y);g.rotate(-a*Math.PI/180);
 if(tunnel){ // underground: a dashed ghost so the overhead map still says where the car went
   g.globalAlpha=.55;g.setLineDash([.7,.5]);g.lineWidth=.32;g.strokeStyle='#1d2a2c';
   g.beginPath();g.roundRect(-width/2,-len,width,len,.4);g.stroke();g.restore();return;
 }
 g.fillStyle='#2d3537';g.beginPath();g.roundRect(-width/2-.12,-len-.1,width+.24,len+.2,.45);g.fill();
 g.fillStyle=color;g.beginPath();g.roundRect(-width/2,-len,width,len,.38);g.fill();
 if(kind==='taxi'){g.fillStyle='#1f2628';for(let i=0;i<6;i++)if(i%2===0){g.fillRect(-width/2,-len*.62+i*.28,.22,.28);g.fillRect(width/2-.22,-len*.62+i*.28+.28,.22,.28)}
   g.fillStyle='#f3c74e';g.fillRect(-.35,-len*.55,.7,.32);}
 if(kind==='pickup'){g.fillStyle='#46514f';g.fillRect(-width*.42,-len*.92,width*.84,len*.5)}
 if(kind==='bus'){g.fillStyle='#2f6f8f';g.fillRect(-width/2,-len*.98,width,len*.08);g.fillStyle='#c8553d';g.fillRect(-width/2+.1,-len*.5,width-.2,.25)}
 if(kind==='minibus'){g.fillStyle='#2f6f8f';g.fillRect(-width/2,-len*.6,width,.22)}
 g.fillStyle='#334950';g.fillRect(-width*.4,-(kind==='bus'||kind==='minibus'?len*.13:len*.35),width*.8,len*.12);
 g.fillStyle='#fff0b3';g.fillRect(-width*.43,-.27,.33,.2);g.fillRect(width*.27,-.27,.33,.2);
 g.restore()
}
function signalHead(g,ap,now){
 const [x,y]=ap.pole,h=ap.heading*Math.PI/180;
 g.save();g.translate(x,y);g.rotate(-h);
 const n=ap.heads.length;
 ap.heads.forEach((head,i)=>{
   const st=lampState(state.lightString[head.links[0]]);
   g.save();g.translate((i-(n-1)/2)*1.25,0);
   g.fillStyle='#1f2b2a';g.beginPath();g.roundRect(-.55,-1.6,1.1,3.2,.35);g.fill();
   const lamp=(yy,on,col)=>{circ(g,0,yy,.36,on?col:'#4a5553')};
   lamp(1,st==='red'||st==='redamber','#ef5146');lamp(0,st==='amber'||st==='redamber','#f5b63c');lamp(-1,st==='green','#45d585');
   g.restore();
 });
 g.restore();
}
function paintFrame(now){
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(backing,0,0);
 if(world&&state?.cars){
  worldTransform(ctx);
  for(const ap of world.approaches)signalHead(ctx,ap,now);
  const t=Math.min(1,(now-arrival)/frameTime);state.cars.forEach((c,i)=>car(ctx,c,i,t));
 }
}
function buildSignalList(){
 const names={bridge:'كوبري الجلاء',tahrir:'التحرير',mesaha:'المساحة',degaulle:'شارل ديجول'};
 const list=el('signalList');list.replaceChildren();
 for(const agent of Object.keys(names)){
   const li=document.createElement('li');li.className='signal-group';
   const h=document.createElement('b');h.textContent='تقاطع '+names[agent];li.append(h);
   for(const ap of world.approaches.filter(a=>a.agent===agent)){
     const row=document.createElement('div');row.className='approach';row.dataset.id=ap.id;
     const label=document.createElement('span');label.textContent=ap.name;
     const lamp=document.createElement('span');lamp.className='lamp';lamp.innerHTML='<i></i><em>—</em>';
     row.append(label,lamp);li.append(row);
   }
   list.append(li);
 }
}
function updateSignalList(next){
 for(const ap of world.approaches){
   const row=document.querySelector('.approach[data-id="'+ap.id+'"]');if(!row)continue;
   const st=lampState(next.lightString[ap.heads[0].links[0]]);
   row.querySelector('i').className='st-'+st;row.querySelector('em').textContent=lampLabel[st];
 }
}
let view3d=null;
function render(now){
 if(view3d?.active)view3d.draw(now);else paintFrame(now);
 requestAnimationFrame(render);
}
async function poll(){
 try{
  const next=await (await fetch('/state',{cache:'no-store'})).json();
  if(next.error)throw Error(next.error);
  if(next.loading){sheet.hidden=false;sheet.textContent='جاري تشغيل حركة المرور…';return}
  if(next.time!==lastTime){previous=new Map((state?.cars||[]).map(c=>[c[0],c]));arrival=performance.now();lastTime=next.time;frameTime=100/next.speed}
  const firstFrame=!state;state=next;if(firstFrame)paintFrame(performance.now());sheet.hidden=true;el('play').textContent=next.paused?'استكمال':'إيقاف مؤقت';el('speed').value=String(next.speed);
  el('clock').textContent=[Math.floor(next.time/60),Math.floor(next.time)%60].map(v=>String(v).padStart(2,'0')).join(':');
  el('active').textContent=next.active;el('arrived').textContent=next.arrived;
  dashboard.update(next);view3d?.retarget?.();
  el('liveText').textContent=next.paused?'متوقفة مؤقتًا':'محاكاة مباشرة';
  updateSignalList(next);updateRideSignal();updatePresentBar(next);
 }catch(e){sheet.hidden=false;sheet.textContent='تعذّر الاتصال بالمحاكاة · '+e.message}
 finally{setTimeout(poll,document.hidden?600:75)}
}
const command=path=>fetch(path,{method:'POST'});
el('play').onclick=()=>command(state?.paused?'/play':'/pause');el('speed').onchange=e=>command('/speed/'+e.target.value);
el('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
el('scenery').onchange=()=>{redraw();view3d?.setScenery(el('scenery').checked)};
function scale(f){if(view3d?.active){view3d.zoom(f);return}zoom=Math.max(.085,Math.min(5,zoom*f));redraw()}
el('plus').onclick=()=>scale(1.25);el('minus').onclick=()=>scale(.8);el('reset').onclick=()=>{if(view3d?.active){view3d.reset();return}zoom=1;dx=dy=0;redraw()};
map.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?1.12:1/1.12)};
canvas.onpointerdown=e=>{drag=[e.clientX-dx,e.clientY-dy];canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];redraw()}};
canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
new ResizeObserver(redraw).observe(map);
(async()=>{
 try {
  const response=await fetch('/geometry');
  if(!response.ok)throw Error(response.status);
  world=await response.json();
  Object.assign(district,await (await fetch('/city.json')).json());
  buildCity(district,world);buildSignalList();dashboard.setNetwork?.(world);
  redraw();
  let assets={};
  try{assets=await (await fetch('/assets/manifest.json')).json()}catch(_){}
  if(typeof assets.runtime?.vehicleSides==='string')
    try{assets.runtime.vehicleSides=await (await fetch(assets.runtime.vehicleSides)).json()}catch(_){delete assets.runtime.vehicleSides}
  for(const [key,src] of Object.entries(assets.runtime?.materials||{})){
    const img=new Image();img.src=src;try{await img.decode();PAVE[key]=img}catch(_){}
  }
  try{
    view3d=createSquare3D(world,district,assets.runtime||{});
    view3d.onRide=showRide;
    applyHash();
  }catch(error){
    console.warn('3D initialization failed',error);
    el('threeMode').disabled=true;el('threeMode').setAttribute('aria-label','العرض الثلاثي غير متاح على هذا الجهاز');
    el('ride').disabled=true;
    selectMode(false);
  }
  requestAnimationFrame(render);poll();
 }catch(error){sheet.hidden=false;sheet.textContent='تعذّر تحميل خريطة الميدان · '+error.message}
})();


const STREETS=[[/^:/,'داخل التقاطع'],[/^tun_\w+_covered/,'داخل نفق العجوزة'],[/^tun_\w+_approach/,'منحدر نزول النفق'],[/^tun_\w+_exit/,'منحدر طلوع النفق'],
 [/^bridge/,'كوبري الجلاء'],[/^ring/,'حلقة ميدان الجلاء'],[/^tahrir/,'شارع التحرير'],[/^mesaha/,'شارع المساحة'],[/degaulle/,'شارل ديجول'],
 [/corniche/,'اتجاه العجوزة'],[/^nile/,'شارع النيل'],[/^lotfy/,'لطفي حسونة'],[/^highdam/,'السد العالي']];
const streetOf=lane=>(STREETS.find(([r])=>r.test(lane||''))||[,'—'])[1];
let lastRide='';
function updateRideSignal(){
 const chip=el('rideSignal');if(chip.hidden||!state)return;
 const st=lampState(state.lightString[+chip.dataset.link]);
 chip.querySelector('i').className='st-'+st;chip.querySelector('em').textContent='إشارة المدخل: '+lampLabel[st];
}
function showRide(pose){
 const hud=el('rideHud');
 if(!pose){el('rideWhere').textContent='بندوّر على عربية…';return}
 const key=pose.id+'|'+pose.lane;if(key===lastRide)return;lastRide=key;
 el('rideId').textContent=pose.id;el('rideKind').textContent=VEHICLE_KINDS[pose.kind]+(pose.trip?' · رحلتها في النفق':'');
 const where=streetOf(pose.lane);
 el('rideWhere').innerHTML='';const span=document.createElement('span');span.textContent=where;
 if(pose.under||/^tun_/.test(pose.lane||''))span.className='under';el('rideWhere').append(span);
 const edge=(pose.lane||'').replace(/_\d+$/,''),ap=world.approaches.find(a=>a.id===edge);
 el('rideSignal').hidden=!ap;if(ap)el('rideSignal').dataset.link=ap.heads[0].links[0];
}
function applyHash(){
 const h=new URLSearchParams(location.hash.slice(1));
 const cam=h.get('cam');
 if(cam==='top')selectMode(false);
 else if(cam==='ride')selectMode(true,true,{id:h.get('follow'),tunnel:h.get('tunnel')==='1'});
 else selectMode(true);
 if(h.get('orbit')){const [yaw,pitch,dist,cx,cz]=h.get('orbit').split(',').map(Number);Object.assign(view3d.camera,{yaw,pitch,distance:dist});if(!isNaN(cx))view3d.center.set(cx,0,cz)}
}
function selectMode(use3d,follow=false,opts={}){
 if(view3d)view3d.active=use3d;
 if(view3d)view3d.follow(follow,opts);
 el('gl').hidden=!use3d;canvas.hidden=use3d;el('rideHud').hidden=!follow;lastRide='';
 el('threeMode').setAttribute('aria-pressed',String(use3d&&!follow));
 el('ride').setAttribute('aria-pressed',String(follow));
 el('twoMode').setAttribute('aria-pressed',String(!use3d));
 el('cameraHelp').textContent=follow?'كاميرا السواق: نفس رقم العربية من أول الرحلة لآخرها':use3d?'اسحب لتدوير الميدان · كليك يمين أو Shift للتحريك · العجلة للتقريب':'اسحب لتحريك الخريطة · الخط المتقطع = مسار النفق تحت الأرض';
 if(use3d)view3d.draw(performance.now());else redraw();
}
el('threeMode').onclick=()=>{if(view3d)selectMode(true)};
el('twoMode').onclick=()=>selectMode(false);
el('ride').onclick=()=>selectMode(true,true);
el('rideNext').onclick=()=>{view3d?.nextCar(false);lastRide=''};
el('rideTunnel').onclick=()=>{view3d?.nextCar(true);lastRide=''};
window.addEventListener('hashchange',()=>{if(view3d)applyHash()});
// Read-only hook for automated review checks (tracked ID, lane, z).
window.hekawy={get state(){return state},get view(){return view3d},
 ride(){const id=view3d?.tracked,c=state?.cars?.find(c=>c[0]===id);return c&&{id,lane:c[10],z:c[8],under:c[7],trip:c[9],t:state.time}}};

// ---------- Opening page and presentation mode ----------
const intro=el('intro');let presenting=false;
function showIntro(show){intro.hidden=!show}
function present(on){
 presenting=on;document.body.classList.toggle('present',on);el('presentBar').hidden=!on;showIntro(false);
 if(on){selectMode(true);view3d&&view3d.reset();document.documentElement.requestFullscreen?.().catch(()=>{})}
 else if(document.fullscreenElement)document.exitFullscreen();
}
el('introEnter').onclick=()=>showIntro(false);
el('introPresent').onclick=()=>present(true);
el('introXai').onclick=()=>{showIntro(false);el('explanations').scrollIntoView({behavior:'smooth'})};
el('presentExit').onclick=()=>present(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(presenting)present(false);else showIntro(false)}});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&presenting)present(false)});
// Slow orbit while presenting, unless someone is dragging or riding along.
(function drift(){if(presenting&&view3d?.active&&el('rideHud').hidden)view3d.camera.yaw-=.0007;requestAnimationFrame(drift)})();
fetch('/reports').then(r=>r.ok?r.json():null).then(d=>{
 const rows=(d?.evaluation||[]).filter(r=>r.scenario==='medium');
 const dqn=rows.find(r=>r.controller==='dqn'),fixed=rows.find(r=>r.controller==='fixed_time');
 if(!dqn||!fixed)return;
 const fmt=v=>Number(v).toLocaleString('ar-EG',{maximumFractionDigits:1});
 el('introCut').textContent=fmt(100*(1-dqn.wait_seconds/fixed.wait_seconds))+'٪';
 el('introWait').textContent=fmt(dqn.wait_seconds)+' ث';
 el('introFixed').textContent=fmt(fixed.wait_seconds)+' ث';
}).catch(()=>{});
if(!location.hash||location.hash==='#intro')showIntro(true);
function updatePresentBar(next){
 if(!presenting)return;
 el('presentClock').textContent=el('clock').textContent;el('presentActive').textContent=el('active').textContent;
}
