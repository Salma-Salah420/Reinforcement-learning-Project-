const el=id=>document.getElementById(id);
const canvas=el('canvas'), ctx=canvas.getContext('2d'), map=el('map'),sheet=el('sheet');
let district={bounds:cityBounds},world,state,previous=new Map(),arrival=0,w=0,h=0,m=1,zoom=1,dx=0,dy=0,drag=null;
let backing=document.createElement('canvas'), lastTime=-1, frameTime=100;
const palette=['#da684d','#39a5a0','#f4e2bc','#b1c4c7','#35688a','#ecaa43','#83a66f','#eee3cd','#a66570'];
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
 const g=backing.getContext('2d');g.fillStyle='#e9e3d6';g.fillRect(0,0,backing.width,backing.height);worldTransform(g);
 const left=(-w/2-dx)/m, bottom=(dy-h/2)/m;
 const bounds=[left,bottom,left+w/m,bottom+h/m];
 const scenery=el('scenery').checked;
 if(scenery){drawRiver(g);drawCity(g,district,bounds,m)}
 drawRoads(g);
 if(scenery){
   circ(g,0,0,35,'#c0af8d');circ(g,0,0,34,'#97aa79');
   for(const [x,y,r] of [[-13,-11,7],[7,-14,9],[-15,5,4],[7,11,5]]){
     circ(g,x,y,r+1,'#e0ceb1');circ(g,x,y,r,'#b8a484');
   }
 }
 if(m<.65){paintFrame(performance.now());return}
 streetLabel(g,'ميدان الجلاء',0,0);streetLabel(g,'شارع التحرير',-102,-13,-.22);
 streetLabel(g,'شارع المساحة',-88,-72,-.69);streetLabel(g,'كوبري الجلاء',135,41,-.27);
 streetLabel(g,'شارل ديجول',-4,-93,1.29);streetLabel(g,'السد العالي',-92,73,.62);
 streetLabel(g,'شارع النيل',50,-70,1.38);if(scenery)streetLabel(g,'نهر النيل',110,-55,0,'#34666b');
 paintFrame(performance.now());
}
function drawRoads(g){
 const surface=world.lanes.filter(l=>!l.tunnel);
 g.lineCap='butt';g.lineJoin='round';
 for(const l of surface)line(g,l.shape,'#b6ad96',l.width+1.2);
 for(const j of world.junctions)fill(g,j,'#4e5557');
 for(const l of surface)line(g,l.shape,'#4e5557',l.width+.12);
 for(const l of surface){
   if(l.index===l.count-1)continue;
   const offset=l.shape.map(([x,y],i,pts)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],sx=b[0]-a[0],sy=b[1]-a[1],n=Math.hypot(sx,sy)||1;return [x-sy*l.width/(2*n),y+sx*l.width/(2*n)]});
   g.setLineDash([2.4,2.7]);line(g,offset,'#c9caba',.18);g.setLineDash([]);
 }
 for(const p of world.polygons)fill(g,p.shape,p.color);
}
function car(g,c,index,k){
 let [id,x,y,a,len,width,type,tunnel]=c;if(tunnel)return;
 const before=previous.get(id);
 if(before&&!before[7]&&Math.hypot(before[1]-x,before[2]-y)<14){
  x=before[1]+(x-before[1])*k;y=before[2]+(y-before[2])*k;a=before[3]+(((a-before[3]+540)%360)-180)*k;
 }
 g.save();g.translate(x,y);g.rotate(-a*Math.PI/180);
 const key=Array.from(id).reduce((s,v)=>(s*31+v.charCodeAt(0))>>>0,0);
 const color=/taxi/i.test(type)?'#e9b847':palette[key%palette.length];
 g.fillStyle='#2d3537';g.beginPath();g.roundRect(-width/2-.09,-len-.08,width+.18,len+.16,.4);g.fill();
 g.fillStyle=color;g.beginPath();g.roundRect(-width/2,-len,width,len,.38);g.fill();
 g.fillStyle='#334950';g.fillRect(-width*.4,-len*.35,width*.8,len*.14);
 g.fillStyle='#a7c1bc';g.fillRect(-width*.36,-len*.32,width*.72,len*.055);
 g.fillStyle='#536970';g.fillRect(-width*.37,-len*.84,width*.74,len*.13);
 if(len>6){g.fillStyle='#ded9c5';g.fillRect(-width*.33,-len*.72,width*.66,len*.33)}
 g.fillStyle='#fff0b3';g.fillRect(-width*.43,-.27,.33,.2);g.fillRect(width*.27,-.27,.33,.2);
 g.restore()
}
function paintFrame(now){
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(backing,0,0);
 if(world&&state?.cars){
  worldTransform(ctx);
  for(const [idx,pts] of world.signals){
   const [[x0,y0],[x,y]]=pts;const a=Math.atan2(y-y0,x-x0);ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.fillStyle='#253932';ctx.fillRect(-1.4,-1.45,.85,2.9);ctx.fillStyle=lightColor(state.lightString[idx]);ctx.fillRect(-1.2,-1.28,.48,2.56);ctx.restore()
  }
  const t=Math.min(1,(now-arrival)/frameTime);state.cars.forEach((c,i)=>car(ctx,c,i,t));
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
  dashboard.update(next);
  el('liveText').textContent=next.paused?'متوقفة مؤقتًا':'محاكاة مباشرة';
  for(const [key,value] of Object.entries(next.lights)){
    el(key).style.background=lightColor(value);
    el(key).nextElementSibling.textContent=({G:'أخضر',g:'أخضر',r:'أحمر',u:'أحمر وأصفر',y:'أصفر',Y:'أصفر'})[value]||'—';
  }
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
  buildCity(district,world);
  redraw();
  try{
    view3d=createSquare3D(world,district);
    selectMode(true);
  }catch(error){
    console.warn('3D initialization failed',error);
    el('threeMode').disabled=true;el('threeMode').setAttribute('aria-label','العرض الثلاثي غير متاح على هذا الجهاز');
    el('ride').disabled=true;
    selectMode(false);
  }
  requestAnimationFrame(render);poll();
 }catch(error){sheet.hidden=false;sheet.textContent='تعذّر تحميل خريطة الميدان · '+error.message}
})();


function selectMode(use3d,follow=false){
 if(view3d)view3d.active=use3d;
 if(view3d)view3d.follow(follow);
 el('gl').hidden=!use3d;canvas.hidden=use3d;
 el('threeMode').setAttribute('aria-pressed',String(use3d&&!follow));
 el('ride').setAttribute('aria-pressed',String(follow));
 el('twoMode').setAttribute('aria-pressed',String(!use3d));
 el('cameraHelp').textContent=follow?'كاميرا أمامية من مركبة متحركة':use3d?'اسحب لتدوير الميدان · استخدم العجلة للتقريب':'اسحب لتحريك الخريطة';
 if(use3d)view3d.draw(performance.now());else redraw();
}
el('threeMode').onclick=()=>{if(view3d)selectMode(true)};
el('twoMode').onclick=()=>selectMode(false);
el('ride').onclick=()=>selectMode(true,true);
