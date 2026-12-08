// The horizontal plane uses SUMO metres: (x, y) maps to (x, 0, -y).
function createSquare3D(network, city) {
  const T=THREE, gl=el('gl');
  const renderer=new T.WebGLRenderer({canvas:gl,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
  if('outputColorSpace' in renderer) renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(), sky='#c3e1d9';
  scene.background=new T.Color(sky);scene.fog=new T.Fog(sky,550,1600);
  scene.add(new T.HemisphereLight(0xfff3db,0x8e877a,1.45));
  const sun=new T.DirectionalLight(0xffdec0,1.36);sun.position.set(-90,165,80);scene.add(sun);
  const camera=new T.PerspectiveCamera(41,1,.6,1900);
  const center=new T.Vector3(), temp=new T.Object3D(), cameraState={};
  function reset(){center.set(0,0,0);Object.assign(cameraState,{yaw:1.1,pitch:.86,distance:193})}
  reset();
  function zoom(f){cameraState.distance=Math.max(65,Math.min(540,cameraState.distance/f))}
  let riding=false,tracked=null;
  function updateCamera(){
    if(riding && driverPose){
      const {px,py,sx,cy}=driverPose;
      camera.position.set(px-.45*sx,2.15,-py+.45*cy);
      camera.lookAt(px+30*sx,1.98,-py-30*cy);return;
    }
    const {yaw,pitch,distance}=cameraState;
    const horizontal=distance*Math.cos(pitch);
    camera.position.set(center.x+horizontal*Math.sin(yaw),distance*Math.sin(pitch),center.z+horizontal*Math.cos(yaw));
    camera.lookAt(center);
  }
  const pointers=new Map();let pan=false;
  gl.oncontextmenu=e=>e.preventDefault();
  gl.onpointerdown=e=>{
    gl.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);pan=e.button===2||e.shiftKey;
  };
  gl.onpointermove=e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
    const x=e.clientX-old[0],y=e.clientY-old[1];
    if(other){
      const last=Math.hypot(old[0]-other[0],old[1]-other[1]);
      const current=Math.hypot(e.clientX-other[0],e.clientY-other[1]);
      if(last>2&&current>2)zoom(current/last);
    }else if(pan){
      const k=cameraState.distance*.0016,yaw=cameraState.yaw;
      center.x=Math.max(-200,Math.min(200,center.x-k*(x*Math.cos(yaw)+y*Math.sin(yaw))));
      center.z=Math.max(-210,Math.min(210,center.z+k*(x*Math.sin(yaw)-y*Math.cos(yaw))));
    }else{
      cameraState.yaw-=x*.006;
      cameraState.pitch=Math.max(.28,Math.min(1.51,cameraState.pitch+y*.005));
    }
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
  };
  gl.onlostpointercapture=gl.onpointercancel=gl.onpointerup=e=>pointers.delete(e.pointerId);
  const nature=new T.Group();scene.add(nature);
  function texture(canvas){
    const tex=new T.CanvasTexture(canvas);
    if('colorSpace' in tex)tex.colorSpace=T.SRGBColorSpace;else tex.encoding=T.sRGBEncoding;
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tex;
  }
  function ground(withScenery){
    const c=document.createElement('canvas');const density=Math.min(3,renderer.capabilities.maxTextureSize/960);
    c.width=Math.floor(960*density);c.height=Math.floor(800*density);
    const g=c.getContext('2d');g.setTransform(density,0,0,-density,c.width/2,c.height/2);
    g.fillStyle=withScenery?'#c8bda7':'#e3ded0';g.fillRect(-480,-400,960,800);
    if(withScenery){
      drawRiver(g);
      drawCity(g,city,cityBounds,1);
      g.save();g.translate(3.5,-5);
      for(const [ring] of city.buildings)fill(g,ring,'#b6a78d');
      g.restore();
    }
    // Paint each road beyond its terminal tangent. Successive sections lose
    // contrast and sharpness; the undisturbed SUMO lanes are painted on top.
    for(const e of network.extensions){
      const [tip,end]=extensionPoints(e,195);
      for(let i=0;i<14;i++){
        const u=i/14,v=(i+1)/14;
        const point=t=>[tip[0]+(end[0]-tip[0])*t,tip[1]+(end[1]-tip[1])*t];
        g.save();g.globalAlpha=(1-u)**1.5;g.filter=u>.15?'blur('+Math.round(u*u*9*density)+'px)':'none';
        g.lineCap='butt';line(g,[point(u),point(v+.003)],'#4e5557',e.width+.18);g.restore();
      }
    }
    drawRoads(g);
    const tex=texture(c);
    return tex;
  }
  const groundMaps=[ground(false),ground(true)];
  const floorMaterial=new T.MeshBasicMaterial({map:groundMaps[1]});
  const floor=new T.Mesh(new T.PlaneGeometry(960,800),floorMaterial);floor.rotation.x=-Math.PI/2;scene.add(floor);
  const horizon=new T.Mesh(new T.PlaneGeometry(3200,3200),new T.MeshBasicMaterial({color:'#d8d5c7'}));
  horizon.rotation.x=-Math.PI/2;horizon.position.y=-.18;scene.add(horizon);
  const unitBox=new T.BoxGeometry(1,1,1);
  const lamp=(color)=>new T.MeshLambertMaterial({color});
  function put(group,geom,material,x,y,z,sx=1,sy=1,sz=1){
    const o=new T.Mesh(geom,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);group.add(o);return o;
  }
  function batch(group,geometry,material,items) {
    if(!items.length)return;
    const m=new T.InstancedMesh(geometry,material,items.length);
    items.forEach(([x,y,z,sx,sy,sz,angle,color],i)=>{
      temp.position.set(x,y,z);temp.rotation.set(0,angle||0,0);temp.scale.set(sx,sy,sz);temp.updateMatrix();
      m.setMatrixAt(i,temp.matrix);if(color)m.setColorAt(i,new T.Color(color));
    });
    group.add(m);return m;
  }
  function facade(style){
    const c=document.createElement('canvas');c.width=160;c.height=192;
    const g=c.getContext('2d'),p=buildingStyles[style];
    g.fillStyle=p[0];g.fillRect(0,0,160,192);
    for(let level=0;level<6;level++)for(let bay=0;bay<5;bay++){
      const x=bay*32,y=level*32;
      g.fillStyle=p[1];g.fillRect(x+3,y+4,25,22);
      g.fillStyle=(bay+level)%4?'#52686b':'#647777';g.fillRect(x+5,y+5,21,17);
      g.fillStyle='#9daaa1';g.fillRect(x+14,y+5,1.8,17);
      g.fillStyle=p[2];g.fillRect(x+3,y+22,25,4);
      if((level+bay+style)%3===0){g.fillStyle=p[4];g.fillRect(x+2,y+5,26,3)}
      g.fillStyle=p[1];g.fillRect(x,y+29,32,3);
    }
    return texture(c);
  }
  const roofs=[],tanks=[],plants=[],trunks=[],leaves=[],palmTrunks=[];
  const walls=buildingStyles.map(()=>({positions:[],uvs:[]})), tops=buildingStyles.map(()=>[]);
  function triangle(store,a,b,c){store.push(...a,...b,...c)}
  city.buildings.forEach(([closed,x,y,area],index)=>{
    const ring=closed.slice(0,-1);
    if(ring.length<3)return;
    const style=index%buildingStyles.length;
    const height=area<150?4+index%5:Math.min(39,9+Math.sqrt(area)*.28+index%8);
    const wall=walls[style], points=ring.map(([a,b])=>new T.Vector2(a,b));
    const faces=T.ShapeUtils.triangulateShape(points,[]);
    for(const face of faces){
      const [a,b,c]=face.map(i=>[ring[i][0],height+.2,-ring[i][1]]);
      triangle(tops[style],a,b,c);
    }
    for(let i=0;i<ring.length;i++){
      const [ax,ay]=ring[i],[bx,by]=ring[(i+1)%ring.length];
      const a=[ax,0,-ay],b=[bx,0,-by],c=[bx,height,-by],d=[ax,height,-ay];
      triangle(wall.positions,a,b,c);triangle(wall.positions,a,c,d);
      const u=Math.max(.2,Math.round(Math.hypot(ax-bx,ay-by)/3.5)/5),v=Math.max(1,Math.round(height/3.2))/6;
      wall.uvs.push(0,0,u,0,u,v,0,0,u,v,0,v);
    }
    if(area>160){
      const side=Math.min(4,Math.sqrt(area)*.13);
      roofs.push([x,height+.75,-y,side*1.55,1.45,side,index*.3,buildingStyles[style][0]]);
      tanks.push([x,height+2.55,-y,side*.7,2,side*.7,0,'#748a83']);
    }
  });
  for(let style=0;style<walls.length;style++){
    const w=walls[style],geo=new T.BufferGeometry(),tex=facade(style);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    geo.setAttribute('position',new T.Float32BufferAttribute(w.positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(w.uvs,2));geo.computeVertexNormals();
    nature.add(new T.Mesh(geo,new T.MeshLambertMaterial({map:tex,side:T.DoubleSide})));
    const cap=new T.BufferGeometry();cap.setAttribute('position',new T.Float32BufferAttribute(tops[style],3));cap.computeVertexNormals();
    nature.add(new T.Mesh(cap,new T.MeshLambertMaterial({color:buildingStyles[style][2],side:T.DoubleSide})));
  }
  batch(nature,unitBox,lamp('#ffffff'),roofs);
  batch(nature,new T.CylinderGeometry(.5,.52,1,9),lamp('#ffffff'),tanks);
  function palm(x,z,h){
    palmTrunks.push([x,h/2,z,.64,h,.64,0]);
    for(let i=0;i<8;i++)leaves.push([x,h,z,h*.52,h*.23,h*.52,i*Math.PI/4+x,i%2?'#428968':'#71a369']);
  }
  for(const t of city.trees){
    if(t.palm){palm(t.x,-t.y,4+t.r);continue}
    trunks.push([t.x,1.3,-t.y,.42,2.6,.42,0]);
    plants.push([t.x,2.4+t.r,-t.y,t.r,t.r*1.24,t.r,0,t.tone>.5?'#558e71':'#87a65e']);
  }
  for(const a of [.3,1.0,2.8,3.5,4.8,5.4])palm(27*Math.cos(a),27*Math.sin(a),6.8);
  batch(nature,unitBox,lamp('#89694b'),trunks);
  batch(nature,new T.IcosahedronGeometry(1,0),lamp('#ffffff'),plants);
  batch(nature,new T.CylinderGeometry(.55,.82,1,8),lamp('#997c59'),palmTrunks);
  const frond=new T.BufferGeometry();frond.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0,.45,.72,.19,.55,.85,0, 0,0,0,.55,.85,0,.45,.72,-.19,
    .45,.72,.19,1.12,-.26,0,.55,.85,0, .55,.85,0,1.12,-.26,0,.45,.72,-.19
  ],3));frond.computeVertexNormals();
  batch(nature,frond,new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide}),leaves);
  const disk=new T.CylinderGeometry(1,1,1,72);
  const stone=lamp('#d7c8a6'), cream=lamp('#eadab9'), lawn=lamp('#8e9f62');
  put(nature,disk,stone,0,.22,0,36.6,.46,36.6);put(nature,disk,lawn,0,.53,0,35.6,.27,35.6);
  for(const [x,z,r] of [[-12,10,6.3],[7,14,8.3],[-17,-2,4],[12,-8,4.1]]){
    put(nature,disk,cream,x,.83,z,r,.53,r);
    put(nature,disk,lamp('#65bdba'),x,1.13,z,r-.85,.22,r-.85);
  }
  put(nature,disk,cream,1,.98,-10,9.6,.9,8);
  put(nature,disk,stone,1,1.85,-10,5.4,1,4.6);
  put(nature,disk,cream,1,5.8,-10,1.15,7,1.15);
  put(nature,disk,stone,1,9.5,-10,1.8,.6,1.8);
  const curb=[],hedges=[],flowers=[],lampposts=[],bulbs=[];
  for(let i=0;i<114;i++){
    const a=i*2*Math.PI/114,x=Math.cos(a),z=Math.sin(a);
    curb.push([36.55*x,.32,36.55*z,2.04,.55,.58,Math.PI/2-a,i%2?'#e5b459':'#485350']);
    if(i%9>1){
      hedges.push([31*x,1.04,31*z,1.85,.75,.9,Math.PI/2-a,'#588452']);
      flowers.push([30.85*x,1.49,30.85*z,.58,.34,.48,0,i%3?'#f2a05b':'#efd188']);
    }
    if(i%15===0){lampposts.push([34*x,2.2,34*z,.16,4.4,.16,0]);bulbs.push([34*x,4.55,34*z,.45,.48,.45,0]);}
  }
  batch(nature,unitBox,lamp('#ffffff'),curb);
  batch(nature,new T.IcosahedronGeometry(1,0),lamp('#ffffff'),hedges);
  batch(nature,new T.IcosahedronGeometry(1,0),lamp('#ffffff'),flowers);
  batch(nature,unitBox,lamp('#3c4d49'),lampposts);
  batch(nature,new T.IcosahedronGeometry(1,1),lamp('#fff2bc'),bulbs);
  for(let i=0;i<4;i++)put(nature,disk,cream,1,2.5+i*.38,-10,4.4-i*.52,.45,4.4-i*.52);
  put(nature,new T.OctahedronGeometry(1),lamp('#bd744a'),1,11.2,-10,1.65,2.1,1.65);
  // Bridge parapets follow the outside edges of the two native carriageways.
  const beam=(a,b,height,width,material)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    const o=put(nature,unitBox,material,(a[0]+b[0])/2,height,-(a[1]+b[1])/2,Math.hypot(dx,dy),.48,width);
    o.rotation.y=Math.atan2(dy,dx);
  };
  for(const lane of network.lanes.filter(l=>['bridge_in_0','bridge_out_span_0'].includes(l.id))){
    const a=lane.shape[0],b=lane.shape.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy);
    const x=dy/n*(lane.width/2+.28),y=-dx/n*(lane.width/2+.28);
    const aa=[a[0]+x,a[1]+y],bb=[b[0]+x,b[1]+y];
    if(Math.min(aa[0],bb[0])<89){
      const t=(89-aa[0])/(bb[0]-aa[0]);const cut=[89,aa[1]+t*(bb[1]-aa[1])];
      if(aa[0]<bb[0])beam(cut,bb,.58,.5,stone);else beam(aa,cut,.58,.5,stone);
    }else beam(aa,bb,.58,.5,stone);
  }
  const signalLights=[],dark=lamp('#303b3c');
  const sphere=new T.SphereGeometry(.38,10,8);
  for(const [idx,pts] of network.signals){
    const [a,b]=pts,angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    put(nature,unitBox,dark,b[0],2.45,-b[1],.13,4.9,.13);
    const head=put(scene,unitBox,dark,b[0],4.65,-b[1],1.02,1.74,.62);head.rotation.y=angle;
    const bulb=put(scene,sphere,new T.MeshBasicMaterial({color:'#e45e51'}),b[0],5.08,-b[1],1,1,1);
    bulb.position.y=5.62;signalLights.push([idx,bulb.material]);
  }
  const carParts={body:[],roof:[],glass:[],wheels:[]};
  let capacity=0;
  const parts={};
  function allocate(count){
    if(count<=capacity)return;
    capacity=Math.max(count,capacity*2,96);
    for(const key of Object.keys(carParts)){
      if(parts[key]){scene.remove(parts[key]);parts[key].dispose?.()}
      const material=parts[key]?.material||lamp(key==='glass'?'#526f7b':key==='wheels'?'#323a3b':'#ffffff');
      const mesh=new T.InstancedMesh(unitBox,material,capacity*(key==='wheels'?2:1));
      mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;scene.add(mesh);parts[key]=mesh;
    }
  }
  const swatches=palette.map(v=>new T.Color(v)), taxiColor=new T.Color('#f6c456');
  const shade=(id,type)=>{if(/taxi/i.test(type))return taxiColor;let n=0;for(const c of id)n=(31*n+c.charCodeAt(0))>>>0;return swatches[n%swatches.length]};
  let driverPose=null;
  function cars(now){
    if(!state?.cars)return;
    allocate(state.cars.length||1);
    if(riding && !state.cars.some(c=>c[0]===tracked&&!c[7]))tracked=state.cars.find(c=>!c[7])?.[0];
    driverPose=null;
    let count=0;
    const k=Math.min(1,(now-arrival)/frameTime);
    for(const [id,x,y,a,len,width,type,under] of state.cars){
      if(under)continue;
      const old=previous.get(id);
      const interp=old&&!old[7]&&Math.hypot(old[1]-x,old[2]-y)<14;
      const angle=(interp?old[3]+(((a-old[3]+540)%360)-180)*k:a)*Math.PI/180;
      const px=interp?old[1]+(x-old[1])*k:x,py=interp?old[2]+(y-old[2])*k:y;
      const sx=Math.sin(angle),cy=Math.cos(angle),tall=len>6?1.65:.92;
      if(riding && tracked===id){driverPose={px,py,sx,cy};continue}
      const write=(name,index,back,level,w,h,l)=>{
        temp.position.set(px-back*sx,level,-py+back*cy);temp.rotation.set(0,-angle,0);temp.scale.set(w,h,l);temp.updateMatrix();parts[name].setMatrixAt(index,temp.matrix);
      };
      write('body',count,len*.50,tall*.58+.22,width,tall,len);
      write('glass',count,len*.55,tall+.31,width*.88,tall*.57,len*.60);
      write('roof',count,len*.55,tall*1.33+.32,width*.84,.19,len*.40);
      write('wheels',count*2,len*.22,.35,width*1.04,.54,.59);
      write('wheels',count*2+1,len*.78,.35,width*1.04,.54,.59);
      const color=shade(id,type);parts.body.setColorAt(count,color);parts.roof.setColorAt(count,color);count++;
    }
    for(const [key,mesh] of Object.entries(parts)){
      mesh.count=count*(key==='wheels'?2:1);mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
    for(const [idx,material] of signalLights)material.color.set(lightColor(state.lightString[idx]));
  }
  let lastW=0,lastH=0;
  function draw(now){
    if(gl.hidden)return;
    const W=map.clientWidth,H=map.clientHeight;if(!W||!H)return;
    if(W!==lastW||H!==lastH){renderer.setSize(W,H,false);camera.aspect=W/H;camera.updateProjectionMatrix();lastW=W;lastH=H}
    cars(now);updateCamera();renderer.render(scene,camera);
  }
  return {active:false,draw,zoom,reset,follow(enabled){riding=enabled;tracked=null},setScenery(show){nature.visible=show;floorMaterial.map=groundMaps[Number(show)]}};
}
