function createView(host,net,media){
 const T=THREE,A=Art3D,renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
 host.prepend(renderer.domElement);const scene=new T.Scene(),sky=new T.Color('#accbdb');
 scene.background=sky;scene.fog=new T.FogExp2('#c6ced0',.0037);
 scene.add(new T.HemisphereLight('#edf6ff','#ad9c8e',1.55));const sun=new T.DirectionalLight('#ffdfb0',2.15);
 sun.position.set(-105,150,65);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-135,right:135,top:120,bottom:-120,near:2,far:375});sun.shadow.normalBias=.055;sun.shadow.bias=-.0003;scene.add(sun);
 // Warm horizon and cooler zenith. The sky is world-space in all three views.
 const skyGeo=new T.SphereGeometry(510,32,18),skyMat=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color('#75b1d8')},bottom:{value:new T.Color('#f2dfc3')}},
  vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec3 dir;uniform vec3 top;uniform vec3 bottom;void main(){float k=smoothstep(-.03,.73,normalize(dir).y);gl_FragColor=vec4(mix(bottom,top,k),1.0);\n#include <colorspace_fragment>\n}'
 });const dome=new T.Mesh(skyGeo,skyMat);dome.renderOrder=-2;scene.add(dome);
 const world=buildDistrict(scene,net,media),camera=new T.PerspectiveCamera(45,1,.09,600);
 const traffic=new A.Batch(scene,true),templates=new Map(),temp=new T.Matrix4(),body=new T.Object3D(),look=new T.Vector3();
 const debug=new T.Group(),routes=new T.Group();scene.add(debug,routes);debug.visible=routes.visible=false;
 function trace(points,color,group,h=.12){const g=new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(p[0],h,p[1])));group.add(new T.Line(g,new T.LineBasicMaterial({color})))}
 function label(text,x,y,z,group,small=false){
  const c=document.createElement('canvas');c.width=small?512:768;c.height=96;const ctx=c.getContext('2d');
  ctx.fillStyle='rgba(28,47,47,.94)';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#fff0c5';ctx.font='bold 48px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,c.width/2,49,c.width-16);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const sprite=new T.Sprite(new T.SpriteMaterial({map:t,depthWrite:false,depthTest:false}));
  sprite.scale.set(small?9:15,small?1.65:2.15,1);sprite.position.set(x,y,z);group.add(sprite);
 }
 for(const [id,l] of Object.entries(net.lanes)){
  const road=!!l.road;trace(l.points,road?'#9de9d3':'#f7b678',debug);
  const q=Midan.sample(l,l.length*.5),axis=new T.Vector3(Math.cos(q.angle),0,Math.sin(q.angle));
  if(road){debug.add(new T.ArrowHelper(axis,new T.Vector3(q.x,.18,q.z),2.5,0x35a99d,.9,.6));label(id,q.x,.9+l.slot*1.5,q.z,debug,true)}
 }
 for(const [k,id] of Object.entries(net.gateRoad)){
  const l=net.lanes[id+':0'],q=Midan.sample(l,l.length);label(k+' · '+net.roads[id].name,q.x,6.7,q.z,debug);
  const first=Object.values(net.routes[k])[0][0][0],spawn=Midan.sample(net.lanes[first],0);label('دخول '+k,spawn.x,3,spawn.z,debug);
 }
 const seen=new Set();for(const exits of Object.values(net.routes))for(const [k,vs] of Object.entries(exits))if(!seen.has(k)){seen.add(k);const l=net.lanes[vs[0].at(-1)],q=Midan.sample(l,l.length);label('خروج '+k,q.x,3,q.z,debug)}
 const heroTags={};for(const [hero,col] of [['g','#117767'],['s','#c48233']]){
  const g=new T.Group();scene.add(g);label(hero==='g'?'جلال':'سميحة',0,3,0,g,true);heroTags[hero]=g;
 }
 const state={mode:'aerial',hero:'g',site:2,yaw:2.32,pitch:.91,radius:164,tx:-3,tz:0,head:0,tilt:0};
 let blend=0,oldEye=new T.Vector3(),oldRot=new T.Quaternion(),lastMode='',lastHero='',lastSignal='',snap=new Map(),lastT=-1;
 function resetCam(){Object.assign(state,{yaw:2.32,pitch:.91,radius:164,tx:-3,tz:0,head:0,tilt:0})}
 function change(mode){if(state.mode!==mode){state.mode=mode;state.head=state.tilt=0}}
 function layout(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
 new ResizeObserver(layout).observe(host);layout();
 const cv=renderer.domElement;cv.oncontextmenu=e=>e.preventDefault();let drag=null;
 cv.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey};cv.setPointerCapture(e.pointerId)};
 cv.onpointerup=cv.onpointercancel=()=>drag=null;cv.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  if(state.mode==='aerial'){if(drag.pan){const scale=state.radius*.0015;state.tx-=scale*(dx*Math.cos(state.yaw)+dy*Math.sin(state.yaw));state.tz+=scale*(dx*Math.sin(state.yaw)-dy*Math.cos(state.yaw))}
   else{state.yaw-=dx*.006;state.pitch=Math.max(.45,Math.min(1.4,state.pitch+dy*.005))}}
  else{state.head-=dx*.005;state.tilt=Math.max(-.55,Math.min(.65,state.tilt+dy*.004))}
 };
 cv.addEventListener('wheel',e=>{if(state.mode==='aerial'){e.preventDefault();state.radius=Math.max(42,Math.min(245,state.radius*Math.exp(e.deltaY*.001)))}},{passive:false});
 function reset(sim){snap.clear();lastT=-1;lastSignal='';templates.clear();
  for(const c of sim.cars)templates.set(c.id,A.vehicle(c));
  for(const ch of [...routes.children]){routes.remove(ch);ch.geometry.dispose();ch.material.dispose()}
  for(const c of sim.cars.filter(v=>v.hero))trace(c.route.flatMap(k=>net.lanes[k].points),c.hero==='g'?'#10cdb6':'#ffac35',routes,.22);
 }
 function draw(sim,alpha,dt){
  if(sim.t!==lastT){for(const c of sim.cars){if(c.state!=='active'&&!c.hero)continue;const p=sim.pose(c),old=snap.get(c.id);snap.set(c.id,{a:old?.b||p,b:p})}lastT=sim.t}
  const pose=c=>{const pr=snap.get(c.id);if(!pr)return sim.pose(c);const {a,b}=pr,angle=a.angle+Math.atan2(Math.sin(b.angle-a.angle),Math.cos(b.angle-a.angle))*alpha;
   return {x:a.x+(b.x-a.x)*alpha,z:a.z+(b.z-a.z)*alpha,angle}};
  traffic.begin();for(const c of sim.active){if(net.lanes[c.route[c.i]].hidden||state.mode==='driver'&&c.hero===state.hero)continue;const p=pose(c);body.position.set(p.x,.06,p.z);body.rotation.set(0,-p.angle,0);body.updateMatrix();
   for(const [g,m,col,local] of templates.get(c.id))traffic.put(g,m,col,temp.multiplyMatrices(body.matrix,local));
  }traffic.finish();
  for(const c of sim.cars.filter(c=>c.hero)){const p=pose(c),tag=heroTags[c.hero];tag.visible=state.mode==='aerial'&&c.state==='active';tag.position.set(p.x,.2,p.z)}
  const signal=sim.phase+sim.color;if(lastSignal!==signal){world.signals(sim);lastSignal=signal}
  const switched=state.mode!==lastMode||state.mode==='driver'&&lastHero!==state.hero;
  if(switched){oldEye.copy(camera.position);oldRot.copy(camera.quaternion);blend=lastMode?1:0;lastMode=state.mode;lastHero=state.hero}
  let fov=45;if(state.mode==='aerial'){
   const d=state.radius,p=state.pitch,yaw=state.yaw;camera.position.set(state.tx+Math.sin(yaw)*Math.cos(p)*d,Math.sin(p)*d,state.tz+Math.cos(yaw)*Math.cos(p)*d);look.set(state.tx,0,state.tz)
  }else{
   let x,z,a,height;
   if(state.mode==='street'){const s=net.sites[state.site];[x,z]=s.p;a=Math.atan2(s.target[1]-z,s.target[0]-x);height=1.66;fov=70}
   else{const c=sim.cars.find(c=>c.hero===state.hero),p=pose(c);a=p.angle;x=p.x+Math.cos(a)*.38+Math.sin(a)*.27;z=p.z+Math.sin(a)*.38-Math.cos(a)*.27;height=1.37;fov=75}
   a+=state.head;camera.position.set(x,height,z);look.set(x+Math.cos(a)*10,height+Math.tan(state.tilt+.025)*10,z+Math.sin(a)*10)
  }
  camera.lookAt(look);if(blend>0){const u=1-blend;const smooth=u*u*(3-2*u);camera.position.lerp(oldEye,1-smooth);camera.quaternion.slerp(oldRot,1-smooth);blend=Math.max(0,blend-dt*2.7)}
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}renderer.render(scene,camera);
 }
 return {reset,draw,state,change,resetCam,debug,routes,renderer,scene,camera};
}

