// The horizontal plane uses SUMO metres: (x, y) maps to (x, 0, -y). Heights come from
// SUMO z through renderDepth() (district.js), for roads and vehicles alike.
function createSquare3D(network, city, assets={}) {
  const T=THREE, gl=el('gl');
  const renderer=new T.WebGLRenderer({canvas:gl,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
  if('outputColorSpace' in renderer) renderer.outputColorSpace=T.SRGBColorSpace;
  // Photographic look: filmic tone mapping, a warm low sun with soft shadows, sky light, haze.
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(), sky='#c8d6dc';
  scene.background=new T.Color(sky);scene.fog=new T.Fog('#cdd6d8',380,1500);
  scene.add(new T.HemisphereLight(0xd6e6f2,0x6f675a,1.25));
  const sun=new T.DirectionalLight(0xffe2c2,3.1);sun.position.set(-150,140,95);
  sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);
  Object.assign(sun.shadow.camera,{left:-260,right:260,top:260,bottom:-260,near:10,far:600});
  sun.shadow.bias=-.0004;sun.shadow.normalBias=.35;scene.add(sun,sun.target);
  if(assets.sky){ // generated equirectangular sky: background and image-based reflections
    new T.TextureLoader().load(assets.sky,tex=>{
      tex.mapping=T.EquirectangularReflectionMapping;if('colorSpace' in tex)tex.colorSpace=T.SRGBColorSpace;
      scene.background=tex;scene.environment=new T.PMREMGenerator(renderer).fromEquirectangular(tex).texture;
      if('environmentIntensity' in scene)scene.environment&&(scene.environmentIntensity=.55);
    });
  }
  const camera=new T.PerspectiveCamera(41,1,.3,1900);
  const center=new T.Vector3(), temp=new T.Object3D(), cameraState={};
  // Default orbit: from the south-west, looking north-east over the island to the bridge
  // and the Nile, with both tunnel approaches on screen and no roof in front of the island.
  function reset(){center.set(6,0,2);Object.assign(cameraState,{yaw:-.95,pitch:.92,distance:250})}
  reset();
  function zoom(f){cameraState.distance=Math.max(30,Math.min(560,cameraState.distance/f))}
  const pointers=new Map();let pan=false;
  gl.oncontextmenu=e=>e.preventDefault();
  gl.onpointerdown=e=>{gl.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);pan=e.button===2||e.shiftKey};
  gl.onpointermove=e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
    const x=e.clientX-old[0],y=e.clientY-old[1];
    if(other){
      const last=Math.hypot(old[0]-other[0],old[1]-other[1]),current=Math.hypot(e.clientX-other[0],e.clientY-other[1]);
      if(last>2&&current>2)zoom(current/last);
    }else if(pan){
      const k=cameraState.distance*.0016,yaw=cameraState.yaw;
      center.x=Math.max(-220,Math.min(220,center.x-k*(x*Math.cos(yaw)+y*Math.sin(yaw))));
      center.z=Math.max(-230,Math.min(230,center.z+k*(x*Math.sin(yaw)-y*Math.cos(yaw))));
    }else{
      cameraState.yaw-=x*.006;
      cameraState.pitch=Math.max(.2,Math.min(1.53,cameraState.pitch+y*.005));
    }
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
  };
  gl.onlostpointercapture=gl.onpointercancel=gl.onpointerup=e=>pointers.delete(e.pointerId);

  const nature=new T.Group();scene.add(nature);
  const unitBox=new T.BoxGeometry(1,1,1);
  const lamp=color=>new T.MeshStandardMaterial({color,roughness:.82,metalness:0});
  function texture(canvas){
    const tex=new T.CanvasTexture(canvas);
    if('colorSpace' in tex)tex.colorSpace=T.SRGBColorSpace;else tex.encoding=T.sRGBEncoding;
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tex;
  }
  function put(group,geom,material,x,y,z,sx=1,sy=1,sz=1){
    const o=new T.Mesh(geom,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=o.receiveShadow=true;group.add(o);return o;
  }
  function batch(group,geometry,material,items){
    if(!items.length)return;
    const m=new T.InstancedMesh(geometry,material,items.length);
    items.forEach(([x,y,z,sx,sy,sz,angle,color],i)=>{
      temp.position.set(x,y,z);temp.rotation.set(0,angle||0,0);temp.scale.set(sx,sy,sz);temp.updateMatrix();
      m.setMatrixAt(i,temp.matrix);if(color)m.setColorAt(i,new T.Color(color));
    });
    m.castShadow=m.receiveShadow=true;group.add(m);return m;
  }
  function meshFrom(positions,material,group=scene){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;
  }

  // ---------- Ground, cut open over the tunnel ramps ----------
  function groundCanvas(withScenery){
    const c=document.createElement('canvas');const density=Math.min(4.2,renderer.capabilities.maxTextureSize/960);
    c.width=Math.floor(960*density);c.height=Math.floor(800*density);
    const g=c.getContext('2d');g.setTransform(density,0,0,-density,c.width/2,c.height/2);
    g.fillStyle=withScenery?'#8a857a':'#d9d6cc';g.fillRect(-480,-400,960,800);
    if(withScenery){
      const dirt=paving(g,'concrete',null,9);
      if(dirt){g.save();g.globalAlpha=.7;g.fillStyle=dirt;g.fillRect(-480,-400,960,800);g.restore()}
      for(const ring of city.water)fill(g,ring,'#2c5658');
      const grass=paving(g,'grass','#6f8a4e',6),path=paving(g,'paving','#b9b2a3',3),road=paving(g,'asphalt','#55595a',7);
      for(const ring of city.green)fill(g,ring,grass);
      for(const [kind,pts] of city.streets)line(g,pts,kind==='path'?path:road,kind==='major'?6:3);
      for(const [ring] of city.buildings)fill(g,ring,'#8f897e');
    }
    for(const e of network.extensions){
      const [tip,end]=extensionPoints(e,195);
      for(let i=0;i<14;i++){
        const u=i/14,v=(i+1)/14,point=t=>[tip[0]+(end[0]-tip[0])*t,tip[1]+(end[1]-tip[1])*t];
        g.save();g.globalAlpha=(1-u)**1.5;g.filter=u>.15?'blur('+Math.round(u*u*9*density)+'px)':'none';
        g.lineCap='butt';line(g,[point(u),point(v+.003)],'#4e5557',e.width+.18);g.restore();
      }
    }
    drawRoads(g,{skipRamps:true});
    drawTunnelRoute(g,.35);
    return texture(c);
  }
  const groundMaps=[groundCanvas(false),groundCanvas(true)];
  const floorMaterial=new T.MeshStandardMaterial({map:groundMaps[1],roughness:.95,metalness:0});
  {
    const shape=new T.Shape([[-480,-400],[480,-400],[480,400],[-480,400]].map(([x,y])=>new T.Vector2(x,y)));
    for(const t of network.tunnel.trenches)shape.holes.push(new T.Path(t.ring.map(([x,y])=>new T.Vector2(x,y))));
    const geo=new T.ShapeGeometry(shape);
    const pos=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)+480)/960,(pos.getY(i)+400)/800);
    const floor=new T.Mesh(geo,floorMaterial);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
    const outer=new T.Shape([[-1600,-1600],[1600,-1600],[1600,1600],[-1600,1600]].map(([x,y])=>new T.Vector2(x,y)));
    outer.holes.push(new T.Path([[-479,-399],[-479,399],[479,399],[479,-399]].map(([x,y])=>new T.Vector2(x,y))));
    const horizon=new T.Mesh(new T.ShapeGeometry(outer),new T.MeshStandardMaterial({color:'#9c978b',roughness:1}));
    horizon.rotation.x=-Math.PI/2;horizon.position.y=-.05;scene.add(horizon);
  }

  // ---------- The Nile: a reflective water surface over the river polygons ----------
  const waterTex=assets.materials?.water?new T.TextureLoader().load(assets.materials.water):null;
  if(waterTex){waterTex.wrapS=waterTex.wrapT=T.RepeatWrapping;if('colorSpace' in waterTex)waterTex.colorSpace=T.SRGBColorSpace}
  const waterMat=new T.MeshStandardMaterial({color:waterTex?'#ffffff':'#2f6466',map:waterTex,roughness:.12,metalness:.25,transparent:true,opacity:.96});
  for(const ring of city.water||[]){
    const geo=new T.ShapeGeometry(new T.Shape(ring.map(([x,y])=>new T.Vector2(x,y))));
    const pos=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/40,pos.getY(i)/40);
    const w=new T.Mesh(geo,waterMat);w.rotation.x=-Math.PI/2;w.position.y=.06;w.receiveShadow=true;scene.add(w);
  }

  // Bridge deck: the bridge lanes (and their extension east) are lifted above the water surface and
  // sample the same ground texture, so their lane markings stay continuous with the square.
  {
    const pos=[],uv=[],deckY=.16;
    const quad=(a,b,w)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1,ox=-dy/n*w/2,oy=dx/n*w/2;
      const P=[[a[0]+ox,a[1]+oy],[b[0]+ox,b[1]+oy],[b[0]-ox,b[1]-oy],[a[0]-ox,a[1]-oy]];
      for(const i of [0,1,2,0,2,3]){pos.push(P[i][0],deckY,-P[i][1]);uv.push((P[i][0]+480)/960,(P[i][1]+400)/800)}
    };
    for(const l of network.lanes.filter(l=>/^bridge_/.test(l.edge)))
      for(let i=1;i<l.shape.length;i++)quad(l.shape[i-1],l.shape[i],l.width+.5);
    for(const e of network.extensions.filter(e=>e.tip[0]>150)){ // the bridge carries on east over the Nile
      const [tip,end]=extensionPoints(e,195);quad(tip,end,e.width+.6);
    }
    if(pos.length){
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
      const deck=new T.Mesh(geo,floorMaterial);deck.receiveShadow=true;scene.add(deck);
    }
  }

  // ---------- Tunnel: ramps, retaining walls, portals, covered tube ----------
  const lanePts=l=>l.shape.map(([x,y,z])=>[x,y,renderDepth(z)]);
  function offsetPts(pts,d){
    return pts.map(([x,y,h],i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],sx=b[0]-a[0],sy=b[1]-a[1],n=Math.hypot(sx,sy)||1;return [x-sy*d/n,y+sx*d/n,h]});
  }
  const V=(p,dy=0,abs)=>[p[0],abs===undefined?p[2]+dy:abs,-p[1]];
  function strip(store,A,B){ // A,B: matching arrays of [X,Y,Z]
    for(let i=0;i<A.length-1;i++){store.push(...A[i],...B[i],...B[i+1],...A[i],...B[i+1],...A[i+1])}
  }
  const asphalt=lamp('#3f4344'),tubeWall=lamp('#8b8a84'),tubeRoof=lamp('#55585a'),retaining=lamp('#b9b4a8'),
        parapetMat=lamp('#9d9a92'),laneMark=new T.MeshBasicMaterial({color:'#e8e6dc'});
  const roadTris=[],markTris=[],wallTris=[],parapetTris=[],tubeWallTris=[],tubeRoofTris=[],tubeLights=[];
  const tunnelLanes=network.lanes.filter(l=>l.ramp||l.tunnel);
  for(const l of tunnelLanes){
    const p=lanePts(l);
    strip(roadTris,offsetPts(p,-l.width/2-.05).map(q=>V(q,.03)),offsetPts(p,l.width/2+.05).map(q=>V(q,.03)));
    if(l.index<l.count-1){ // dashed divider on the left of every lane but the leftmost
      const m=offsetPts(p,l.width/2);
      for(let i=0;i<m.length-1;i+=2){strip(markTris,offsetPts([m[i],m[i+1]],-.07).map(q=>V(q,.05)),offsetPts([m[i],m[i+1]],.07).map(q=>V(q,.05)))}
    }
  }
  const byEdge={};for(const l of tunnelLanes)(byEdge[l.edge]=byEdge[l.edge]||[]).push(l);
  for(const [edge,lanes] of Object.entries(byEdge)){
    lanes.sort((a,b)=>a.index-b.index);
    const right=lanePts(lanes[0]),left=lanePts(lanes.at(-1));
    const R=offsetPts(right,-lanes[0].width/2-.35),L=offsetPts(left,lanes.at(-1).width/2+.35);
    if(lanes[0].ramp){
      for(const side of [R,L]){
        strip(wallTris,side.map(q=>V(q)),side.map(q=>V(q,0,.85)));
        const outward=offsetPts(side,side===R?-.45:.45);
        strip(parapetTris,side.map(q=>V(q,0,.86)),outward.map(q=>V(q,0,.86)));
        strip(parapetTris,outward.map(q=>V(q,0,.86)),outward.map(q=>V(q,0,0)));
      }
      // Portal at the end that meets the covered section.
      const approach=/approach/.test(edge),i=approach?R.length-1:0,j=approach?R.length-2:1;
      const a=R[i],b=L[i],dir=[R[i][0]-R[j][0],R[i][1]-R[j][1]];
      const cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,width=Math.hypot(a[0]-b[0],a[1]-b[1])+1.4;
      const heading=Math.atan2(dir[1],dir[0]);
      const top=1.25,bottom=TUNNEL_CEILING;
      const face=put(scene,unitBox,retaining,cx,(top+bottom)/2,-cy,.9,top-bottom,width);face.rotation.y=heading;
      const band=put(scene,unitBox,parapetMat,cx,top-.2,-cy,1.1,.45,width+.3);band.rotation.y=heading;
      const lip=put(scene,unitBox,lamp('#3a3f40'),cx,bottom+.12,-cy,1.0,.24,width-.9);lip.rotation.y=heading;
      for(const s of [-1,1]){ // pylons framing the opening
        const off=width/2-.2,px=cx+s*off*Math.sin(heading),py=cy-s*off*Math.cos(heading);
        const pylon=put(scene,unitBox,parapetMat,px,top+.35,-py,1.2,1.0,.7);pylon.rotation.y=heading;
      }
    }else{
      strip(tubeWallTris,R.map(q=>V(q)),R.map(q=>V(q,0,TUNNEL_CEILING)));
      strip(tubeWallTris,L.map(q=>V(q,0,TUNNEL_CEILING)),L.map(q=>V(q)));
      strip(tubeRoofTris,R.map(q=>V(q,0,TUNNEL_CEILING)),L.map(q=>V(q,0,TUNNEL_CEILING)));
      const mid=offsetPts(right,(lanes.length-1)*lanes[0].width/2);
      let run=0;
      for(let i=1;i<mid.length;i++){
        run+=Math.hypot(mid[i][0]-mid[i-1][0],mid[i][1]-mid[i-1][1]);
        if(run>7){run=0;tubeLights.push([mid[i][0],TUNNEL_CEILING-.08,-mid[i][1],1.2,.08,.5,Math.atan2(mid[i][1]-mid[i-1][1],mid[i][0]-mid[i-1][0])])}
      }
    }
  }
  meshFrom(roadTris,new T.MeshStandardMaterial({color:'#3f4344',roughness:.9,side:T.DoubleSide}));
  meshFrom(markTris,laneMark);
  meshFrom(wallTris,new T.MeshStandardMaterial({color:'#b9b4a8',roughness:.9,side:T.DoubleSide}));
  meshFrom(parapetTris,new T.MeshStandardMaterial({color:'#a8a49a',roughness:.85,side:T.DoubleSide}));
  meshFrom(tubeWallTris,new T.MeshStandardMaterial({color:'#9a978f',roughness:.9,side:T.DoubleSide}));
  meshFrom(tubeRoofTris,new T.MeshStandardMaterial({color:'#4f5452',roughness:.9,side:T.DoubleSide}));
  batch(scene,unitBox,new T.MeshBasicMaterial({color:'#fff1c4'}),tubeLights);

  // Height lookup along tunnel lanes: used for vehicle pitch on the ramps.
  const segs=[];
  for(const l of tunnelLanes){const p=lanePts(l);for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len>1e-3)segs.push([a,b,len])}}
  function slopeAt(x,y){
    let best=1e9,slope=0;
    for(const [a,b,len] of segs){
      const t=Math.max(0,Math.min(1,((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/(len*len)));
      const d=Math.hypot(a[0]+(b[0]-a[0])*t-x,a[1]+(b[1]-a[1])*t-y);
      if(d<best){best=d;slope=(b[2]-a[2])/len}
    }
    return best<4?slope:0;
  }

  // ---------- Buildings: Egyptian facade set on the geographic footprints ----------
  // Procedural placeholders until the Higgsfield facade sheets exist (assets/manifest.json).
  function shopCanvas(style){
    const c=document.createElement('canvas');c.width=320;c.height=84;const g=c.getContext('2d'),p=buildingStyles[style];
    g.fillStyle=p[3];g.fillRect(0,0,320,84);
    const awnings=['#c8553d','#2f6f8f','#e9b44c','#5d8a5a','#9c4b5a'];
    for(let bay=0;bay<5;bay++){
      const x=bay*64;
      g.fillStyle='#3c4a4d';g.fillRect(x+6,22,52,60);                 // shop opening
      g.fillStyle=(bay+style)%3?'#7d9aa0':'#b9a27a';g.fillRect(x+9,30,46,52); // glass / half-raised shutter
      g.fillStyle='rgba(60,60,55,.35)';for(let k=0;k<6;k++)g.fillRect(x+9,30+k*4,46,1.5);
      g.fillStyle=awnings[(bay*3+style)%awnings.length];g.fillRect(x+3,10,58,13);   // signboard band (no text)
      g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x+3,10,58,3);
    }
    return texture(c);
  }
  function upperCanvas(style){
    const c=document.createElement('canvas');c.width=320;c.height=384;const g=c.getContext('2d'),p=buildingStyles[style];
    g.fillStyle=p[0];g.fillRect(0,0,320,384);
    for(let level=0;level<6;level++)for(let bay=0;bay<5;bay++){
      const x=bay*64,y=level*64,seed=(level*7+bay*3+style)%11;
      g.fillStyle='rgba(0,0,0,.06)';g.fillRect(x,y+60,64,4);              // floor slab line
      g.fillStyle=p[1];g.fillRect(x+12,y+10,40,40);                        // window reveal
      const shut=seed%3===0;
      if(shut){g.fillStyle=['#7a5a3c','#4f7262','#8a6a4a'][seed%3===0?style%3:0];g.fillRect(x+14,y+12,36,36);
        g.fillStyle='rgba(0,0,0,.18)';for(let k=0;k<9;k++)g.fillRect(x+14,y+14+k*4,36,1.4);}
      else{g.fillStyle='#4e6669';g.fillRect(x+15,y+13,34,34);g.fillStyle='#9fb3ad';g.fillRect(x+31,y+13,2,34);g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x+15,y+13,34,8)}
      if((bay+level+style)%2===0){                                          // balcony slab + railing
        g.fillStyle=p[2];g.fillRect(x+6,y+46,52,6);
        g.fillStyle='#3d4446';for(let k=0;k<9;k++)g.fillRect(x+8+k*6,y+38,1.6,9);g.fillRect(x+7,y+37,50,2);
      }
      if(seed===4||seed===8){g.fillStyle='#e8e6de';g.fillRect(x+44,y+30,16,12);g.fillStyle='#9aa0a0';g.fillRect(x+47,y+33,10,6)} // AC unit
    }
    return texture(c);
  }
  const loader=new T.TextureLoader();
  function facadeTex(kind,style,fallback){
    const file=assets.facades?.[kind]?.[style];
    if(!file)return fallback();
    const tex=loader.load(file);if('colorSpace' in tex)tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tex;
  }
  const SHOP=4.4,FLOOR=3.2;
  const walls=buildingStyles.map(()=>({shop:[],shopUv:[],up:[],upUv:[]})), tops=buildingStyles.map(()=>[]);
  const roofs=[],tanks=[],dishes=[];
  function triangle(store,a,b,c){store.push(...a,...b,...c)}
  function quad(pos,uvs,a,b,h0,h1,u,v0,v1){
    const A=[a[0],h0,-a[1]],B=[b[0],h0,-b[1]],C=[b[0],h1,-b[1]],D=[a[0],h1,-a[1]];
    triangle(pos,A,B,C);triangle(pos,A,C,D);uvs.push(0,v0,u,v0,u,v1,0,v0,u,v1,0,v1);
  }
  // 3D facade detail near the square: balconies with railings on the painted window bays, split AC units,
  // shop awnings over the ground floor and a roof parapet. Bays follow the facade texture
  // (round(edge/3.3) bays per edge, one storey per FLOOR above the SHOP band), so slabs sit under windows.
  const slabs=[],rails=[],acs=[],awnings=[],parapets=[];
  const paintedUpper=!!assets.facades?.upper,paintedShop=!!assets.facades?.shop;
  const AWNING=['#c8553d','#2f6f8f','#e3a63c','#3f7a5a','#8c4a5e'];
  function facadeDetail(ring,height,floors,index,style){
    let area2=0;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];area2+=a[0]*b[1]-b[0]*a[1]}
    const sgn=area2>0?1:-1,trim=buildingStyles[style][2],wall=buildingStyles[style][1];
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);
      if(L<1.2)continue;
      const tx=dx/L,ty=dy/L,nx=ty*sgn,ny=-tx*sgn,rot=Math.atan2(dy,dx);
      const at=(t,out)=>[a[0]+tx*t+nx*out,a[1]+ty*t+ny*out];
      const m=at(L/2,.12);parapets.push([m[0],height+.4,-m[1],L+.25,.8,.25,rot,trim]);
      if(height<=SHOP+.7||L<4)continue;
      const bays=Math.max(1,Math.round(L/3.3)),bw=L/bays;
      const aw=at(L/2,.75);if(!paintedShop)awnings.push([aw[0],SHOP-.55,-aw[1],L*.92,.14,1.5,rot,AWNING[(index+i)%AWNING.length]]);
      for(let k=1;k<floors;k++)for(let j=0;j<bays;j++){
        const h=idHash(index+':'+i+':'+j+':'+k)%10,base=SHOP+(k-1)*FLOOR,t=(j+.5)*bw;
        if(paintedUpper)continue; // generated facades already show balconies and AC units
        if((j+index)%2===0&&h<7){
          const c=at(t,.5),f=at(t,.95);
          slabs.push([c[0],base+.06,-c[1],Math.min(2.6,bw*.82),.16,1.0,rot,trim]);
          rails.push([f[0],base+.6,-f[1],Math.min(2.6,bw*.82),.9,.06,rot,wall]);
        }else if(h<3){
          const c=at(t+bw*.28,.22);acs.push([c[0],base+.75,-c[1],.8,.55,.32,rot,'#ecebe5']);
        }
      }
    }
  }
  city.buildings.forEach(([closed,x,y,area],index)=>{
    const ring=closed.slice(0,-1);if(ring.length<3)return;
    const style=index%buildingStyles.length;
    // Approximate heights: footprint-derived, 4-12 storeys; no surveyed heights are available.
    const floors=area<150?1+index%2:Math.min(12,3+Math.round(Math.sqrt(area)*.09)+index%4);
    const height=area<150?floors*FLOOR+.6:SHOP+(floors-1)*FLOOR;
    const w=walls[style];
    for(const face of T.ShapeUtils.triangulateShape(ring.map(([a,b])=>new T.Vector2(a,b)),[]))
      triangle(tops[style],...face.map(i=>[ring[i][0],height+.05,-ring[i][1]]));
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],u=Math.max(.2,Math.round(Math.hypot(a[0]-b[0],a[1]-b[1])/3.3)/5);
      if(height<=SHOP+.7){quad(w.up,w.upUv,a,b,0,height,u,0,Math.max(1,Math.round(height/FLOOR))/6);continue}
      quad(w.shop,w.shopUv,a,b,0,SHOP,u,0,1);
      quad(w.up,w.upUv,a,b,SHOP,height,u,0,(floors-1)/6);
    }
    facadeDetail(ring,height,floors,index,style);
    if(area>160){
      const side=Math.min(4,Math.sqrt(area)*.13);
      roofs.push([x,height+1.2,-y,side*1.4,2.4,side,index*.3,buildingStyles[style][1]]);           // stair room
      tanks.push([x+side*1.2,height+.75,-y+side*.6,1.1,1.5,1.1,0,index%3?'#2c3133':'#d9cfb4']);    // water tanks
      tanks.push([x+side*1.2+1.5,height+.75,-y+side*.6,1.1,1.5,1.1,0,'#2c3133']);
      if(index%3===0)dishes.push([x-side,height+.7,-y-side*.4,1.2,.25,1.2,0]);
    }
  });
  const roofTex=assets.materials?.concrete?new T.TextureLoader().load(assets.materials.concrete):null;
  if(roofTex){roofTex.wrapS=roofTex.wrapT=T.RepeatWrapping;roofTex.repeat.set(.08,.08);if('colorSpace' in roofTex)roofTex.colorSpace=T.SRGBColorSpace}
  const roofMat=new T.MeshStandardMaterial({color:roofTex?'#ffffff':'#b8b3a8',map:roofTex,roughness:.95,side:T.DoubleSide});
  for(let style=0;style<walls.length;style++){
    const w=walls[style];
    const up=facadeTex('upper',style,()=>upperCanvas(style)),shop=facadeTex('shop',style,()=>shopCanvas(style));
    for(const t of [up,shop])t.wrapS=t.wrapT=T.RepeatWrapping;
    for(const [pos,uvs,map] of [[w.up,w.upUv,up],[w.shop,w.shopUv,shop]]){
      if(!pos.length)continue;
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.computeVertexNormals();
      {const b=new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.88,metalness:0,side:T.DoubleSide}));b.castShadow=b.receiveShadow=true;nature.add(b)}
    }
    meshFrom(tops[style],roofMat,nature);
  }
  batch(nature,unitBox,lamp('#ffffff'),roofs);
  for(const items of [slabs,rails,acs,awnings,parapets])batch(nature,unitBox,lamp('#ffffff'),items);
  batch(nature,new T.CylinderGeometry(.5,.5,1,12),lamp('#ffffff'),tanks);
  batch(nature,new T.CylinderGeometry(.5,.1,1,12),lamp('#e7e3d8'),dishes);

  // ---------- Trees, central island, bridge parapets ----------
  // Trees are photographic cut-outs (assets.trees.tree / .palm, transparent PNG) on two crossed planes,
  // with alpha-tested shadows. Without them, simple trunks and crowns stand in.
  const treePlanes=new T.BufferGeometry();{
    const q=(ax,az)=>[-.5*ax,0,-.5*az, .5*ax,0,.5*az, .5*ax,1,.5*az, -.5*ax,0,-.5*az, .5*ax,1,.5*az, -.5*ax,1,-.5*az];
    treePlanes.setAttribute('position',new T.Float32BufferAttribute([...q(1,0),...q(0,1)],3));
    const u=[0,0,1,0,1,1,0,0,1,1,0,1];treePlanes.setAttribute('uv',new T.Float32BufferAttribute([...u,...u],2));
    treePlanes.computeVertexNormals();
  }
  function cutout(file){
    const map=new T.TextureLoader().load(file);if('colorSpace' in map)map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshStandardMaterial({map,alphaTest:.55,side:T.DoubleSide,roughness:.9});
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:.55});
    return [mat,depth];
  }
  const leafy=[],palms=[];
  for(const t of city.trees){
    if(t.palm)palms.push([t.x,0,-t.y,4.5+t.r*1.6,9+t.r*2.2,4.5+t.r*1.6,t.x*7.3]);
    else leafy.push([t.x,0,-t.y,t.r*3.4,t.r*3.6+2.5,t.r*3.4,t.y*5.1]);
  }
  for(const a of [.3,1.0,2.8,3.5,4.8,5.4])palms.push([27*Math.cos(a),.5,27*Math.sin(a),6,11,6,a*3]);
  if(assets.trees?.tree&&assets.trees?.palm){
    for(const [file,items] of [[assets.trees.tree,leafy],[assets.trees.palm,palms]]){
      const [mat,depth]=cutout(file),m=batch(nature,treePlanes,mat,items);
      if(m){m.customDepthMaterial=depth;m.receiveShadow=false}
    }
  }else{
    batch(nature,unitBox,lamp('#6b5440'),leafy.map(([x,,z,w,h])=>[x,h*.2,z,.35,h*.4,.35,0]));
    batch(nature,new T.IcosahedronGeometry(1,1),lamp('#4f6b3c'),leafy.map(([x,,z,w,h])=>[x,h*.62,z,w*.42,h*.38,w*.42,0]));
    batch(nature,new T.CylinderGeometry(.3,.42,1,8),lamp('#7c6650'),palms.map(([x,y,z,w,h])=>[x,y+h*.42,z,1,h*.84,1,0]));
    batch(nature,new T.IcosahedronGeometry(1,0),lamp('#4c6a3a'),palms.map(([x,y,z,w,h])=>[x,y+h*.88,z,w*.42,h*.14,w*.42,0]));
  }
  const disk=new T.CylinderGeometry(1,1,1,72);
  const stone=lamp('#c9bfae'), cream=lamp('#d8cfbf');
  const grassTex=assets.materials?.grass?new T.TextureLoader().load(assets.materials.grass):null;
  if(grassTex){grassTex.wrapS=grassTex.wrapT=T.RepeatWrapping;grassTex.repeat.set(9,9);if('colorSpace' in grassTex)grassTex.colorSpace=T.SRGBColorSpace}
  const lawn=new T.MeshStandardMaterial({color:grassTex?'#b9c2a2':'#5e7a3e',map:grassTex,roughness:1});
  put(scene,disk,stone,0,.22,0,36.6,.46,36.6);put(scene,disk,lawn,0,.53,0,35.6,.27,35.6);
  for(const [x,z,r] of [[-12,10,6.3],[7,14,8.3],[-17,-2,4],[12,-8,4.1]]){
    put(scene,disk,cream,x,.83,z,r,.53,r);put(scene,disk,waterMat,x,1.13,z,r-.85,.22,r-.85);
  }
  put(scene,disk,cream,1,.98,-10,9.6,.9,8);put(scene,disk,stone,1,1.85,-10,5.4,1,4.6);
  put(scene,disk,cream,1,5.8,-10,1.15,7,1.15);put(scene,disk,stone,1,9.5,-10,1.8,.6,1.8);
  const curb=[],hedges=[],flowers=[],lampposts=[],bulbs=[];
  for(let i=0;i<114;i++){
    const a=i*2*Math.PI/114,x=Math.cos(a),z=Math.sin(a);
    curb.push([36.55*x,.32,36.55*z,2.04,.55,.58,Math.PI/2-a,i%2?'#d9b45a':'#2f3334']);
    if(i%9>1)hedges.push([31*x,1.0,31*z,1.95,.7,.95,Math.PI/2-a,'#3f5a33']);
    if(i%15===0){lampposts.push([34*x,2.2,34*z,.16,4.4,.16,0]);bulbs.push([34*x,4.55,34*z,.45,.48,.45,0])}
  }
  batch(scene,unitBox,lamp('#ffffff'),curb);
  batch(scene,new T.BoxGeometry(1,1,1,1,1,1),new T.MeshStandardMaterial({color:'#ffffff',roughness:1}),hedges);
  batch(scene,unitBox,lamp('#3c4d49'),lampposts);
  batch(scene,new T.IcosahedronGeometry(1,1),lamp('#fff2bc'),bulbs);
  for(let i=0;i<4;i++)put(scene,disk,cream,1,2.5+i*.38,-10,4.4-i*.52,.45,4.4-i*.52);
  put(scene,new T.ConeGeometry(1,2.2,4),lamp('#b9ad97'),1,11.4,-10,1.1,1.6,1.1);
  const beam=(a,b,height,width,material)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    const o=put(scene,unitBox,material,(a[0]+b[0])/2,height,-(a[1]+b[1])/2,Math.hypot(dx,dy),.9,width);
    o.rotation.y=Math.atan2(dy,dx);
  };
  for(const lane of network.lanes.filter(l=>['bridge_in_0','bridge_out_span_0'].includes(l.id))){
    const a=lane.shape[0],b=lane.shape.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy);
    const x=dy/n*(lane.width/2+.28),y=-dx/n*(lane.width/2+.28);
    const aa=[a[0]+x,a[1]+y],bb=[b[0]+x,b[1]+y];
    if(Math.min(aa[0],bb[0])<89){
      const t=(89-aa[0])/(bb[0]-aa[0]);const cut=[89,aa[1]+t*(bb[1]-aa[1])];
      if(aa[0]<bb[0])beam(cut,bb,.45,.5,parapetMat);else beam(aa,cut,.45,.5,parapetMat);
    }else beam(aa,bb,.45,.5,parapetMat);
  }

  // ---------- Traffic signals: one pole per physical approach, on the right-hand curb ----------
  // Housing modelled on Cairo heads: black three-aspect body, hoods over each lamp, black back plate
  // with a white border, on a grey pole with black/yellow bands at the base.
  const signalBulbs=[],housing=lamp('#15191a'),pole=lamp('#6d7577'),band=[lamp('#1b1f20'),lamp('#e9b73d')];
  const bulbGeo=new T.CylinderGeometry(.15,.15,.05,18);bulbGeo.rotateX(Math.PI/2);
  const hoodGeo=new T.CylinderGeometry(.2,.2,.3,16,1,true,Math.PI/2,Math.PI);hoodGeo.rotateX(Math.PI/2);
  const hoodMat=new T.MeshLambertMaterial({color:'#15191a',side:T.DoubleSide});
  const ON={red:'#ff3b30',amber:'#ffb11f',green:'#2cf07f'},OFF={red:'#3b1d1b',amber:'#3d2f17',green:'#163225'};
  for(const ap of network.approaches){
    const [x,y]=ap.pole,h=ap.heading*Math.PI/180;
    const g=new T.Group();g.position.set(x,0,-y);g.rotation.y=-h;scene.add(g);
    put(g,new T.CylinderGeometry(.08,.1,4.6,10),pole,0,2.3,0);
    for(let i=0;i<4;i++)put(g,new T.CylinderGeometry(.115,.115,.25,10),band[i%2],0,.15+i*.25,0);
    put(g,new T.CylinderGeometry(.14,.16,.08,10),pole,0,.02,0);
    ap.heads.forEach((head,i)=>{
      const lx=(i-(ap.heads.length-1)/2)*.66;
      put(g,unitBox,lamp('#f2f0ea'),lx,3.6,.06,.68,1.58,.04);        // white border
      put(g,unitBox,housing,lx,3.6,.085,.6,1.5,.03);                // black back plate
      put(g,unitBox,housing,lx,3.6,.2,.42,1.3,.22);                 // body
      put(g,unitBox,pole,lx,4.32,.12,.08,.16,.08);                  // bracket
      for(const [k,color] of [[0,'red'],[1,'amber'],[2,'green']]){
        const yy=4.02-k*.42;
        const m=new T.MeshBasicMaterial({color:OFF[color]});
        put(g,bulbGeo,m,lx,yy,.325);
        put(g,hoodGeo,hoodMat,lx,yy+.02,.46);
        signalBulbs.push([head.links[0],color,m]);
      }
    });
  }
  function updateSignals(){
    if(!state?.lightString)return;
    for(const [link,color,m] of signalBulbs){
      const st=lampState(state.lightString[link]);
      const on=color==='red'?(st==='red'||st==='redamber'):color==='amber'?(st==='amber'||st==='redamber'):st==='green';
      m.color.set(on?ON[color]:OFF[color]);
    }
  }

  // ---------- Galal on duty (placeholder figure until the character sheets exist) ----------
  {
    const ap=network.approaches.find(a=>a.id==='tahrir_in_near')||network.approaches[0];
    const h=ap.heading*Math.PI/180,[x,y]=ap.pole;
    const gx=x-2.2*Math.sin(h)+.9*Math.cos(h),gy=y-2.2*Math.cos(h)-.9*Math.sin(h);
    const g=new T.Group();g.position.set(gx,.15,-gy);g.rotation.y=-h;scene.add(g);
    const uniform=lamp('#1f2a33'),skin=lamp('#c58f68'),hair=lamp('#231a15');
    put(g,unitBox,uniform,-.12,.45,0,.18,.9,.2);put(g,unitBox,uniform,.12,.45,0,.18,.9,.2);  // legs
    put(g,unitBox,uniform,0,1.25,0,.56,.75,.32);                                             // jacket
    put(g,unitBox,lamp('#f3efe4'),0,1.3,.17,.12,.5,.02);                                     // shirt
    put(g,unitBox,uniform,-.36,1.32,0,.14,.65,.16);put(g,unitBox,uniform,.36,1.5,.12,.14,.6,.16).rotation.x=-1.2; // arms, one raised
    put(g,new T.SphereGeometry(.2,14,10),skin,0,1.83,0);
    put(g,unitBox,hair,0,1.95,-.03,.36,.12,.34);                                              // hair
    put(g,unitBox,hair,0,1.76,.19,.16,.04,.03);                                               // moustache
    put(g,new T.CylinderGeometry(.21,.21,.12,14),uniform,0,2.04,0);put(g,unitBox,lamp('#e9c46a'),0,2.04,.2,.18,.06,.04);
    put(g,new T.CylinderGeometry(.22,.22,.08,14),lamp('#c7a35a'),0,.04,0);
  }

  // ---------- Vehicles ----------
  // Bodies are extruded side profiles. Profile x is the fraction of the vehicle length from the front
  // bumper (local z=0) to the rear (local z=len); profile y is metres above the road. Local -z is forward.
  // Each kind: nominal length L, wheel radius r, wheel stations, lower body, glasshouse (width fraction),
  // and detail boxes [station, y, x (width fraction), w (width fraction), h (m), l (length fraction), key].
  const lights=(y,x,w,h,ty=y,tx=x)=>[[.004,y,x,w,h,.02,'head'],[.004,y,-x,w,h,.02,'head'],[.996,ty,tx,w*.9,h,.02,'tail'],[.996,ty,-tx,w*.9,h,.02,'tail']];
  const PROFILES={
    car:{L:4.5,r:.31,wheels:[.17,.79],
      body:[[0,.3],[0,.62],[.025,.73],[.08,.8],[.3,.86],[.75,.88],[.95,.85],[1,.73],[1,.3]],
      glass:[[.29,.85],[.43,1.36],[.69,1.37],[.84,.87]],gw:.86,
      parts:[[.56,1.4,0,.8,.07,.25,'paint'],[.006,.42,0,1.02,.16,.03,'trim'],[.994,.42,0,1.02,.16,.03,'trim'],
        [.006,.6,0,.34,.1,.02,'grille'],[.33,.95,.53,.08,.08,.03,'paint'],[.33,.95,-.53,.08,.08,.03,'paint'],
        ...lights(.68,.34,.2,.1,.74,.36)]},
    minibus:{L:5.4,r:.34,wheels:[.17,.8],
      body:[[0,.32],[0,.92],[.05,1.06],[1,1.06],[1,.32]],
      glass:[[.04,1.02],[.17,1.74],[.985,1.74],[.985,1.02]],gw:.99,
      parts:[[.59,1.87,0,.97,.26,.81,'paint'],[.55,.86,0,1.02,.12,.9,'stripe'],[.006,.42,0,1.02,.18,.025,'trim'],
        [.994,.42,0,1.02,.18,.025,'trim'],[.006,.68,0,.4,.12,.02,'grille'],[.12,1.2,.53,.07,.1,.03,'paint'],[.12,1.2,-.53,.07,.1,.03,'paint'],
        ...lights(.74,.36,.18,.12,.95,.44)]},
    bus:{L:12,r:.5,wheels:[.17,.74,.86],
      body:[[0,.4],[0,1.32],[1,1.32],[1,.4]],
      glass:[[.004,1.28],[.012,2.52],[.998,2.52],[.998,1.28]],gw:1.012,
      parts:[[.5,2.76,0,1,.5,1,'paint'],[.5,1.12,0,1.02,.2,1,'stripe'],[.004,2.36,0,.62,.22,.01,'sign'],
        [.003,.55,0,1.02,.24,.012,'trim'],[.997,.55,0,1.02,.24,.012,'trim'],...lights(.8,.38,.14,.16,1.1,.42)]},
    pickup:{L:4.8,r:.34,wheels:[.17,.78],
      body:[[0,.34],[0,.8],[.035,.9],[.24,.96],[1,.96],[1,.34]],
      glass:[[.24,.95],[.32,1.55],[.5,1.55],[.53,.95]],gw:.86,
      parts:[[.42,1.58,0,.8,.07,.17,'paint'],[.775,1.13,.47,.06,.34,.44,'paint'],[.775,1.13,-.47,.06,.34,.44,'paint'],
        [.99,1.13,0,1,.34,.02,'paint'],[.77,.98,0,.88,.04,.44,'trim'],[.78,1.24,0,.66,.42,.3,'cargo'],
        [.006,.44,0,1.02,.16,.03,'trim'],[.994,.44,0,1.02,.16,.03,'trim'],[.006,.66,0,.38,.12,.02,'grille'],
        ...lights(.72,.35,.18,.12,.8,.44)]}
  };
  PROFILES.taxi={...PROFILES.car,parts:[...PROFILES.car.parts,
    [.53,.7,0,1.02,.1,.55,'checker'],[.56,1.52,0,.34,.15,.11,'sign']]};
  const FIXED={glass:'#2f444c',checker:'#1d2325',sign:'#f3c74e',stripe:'#2f6f8f',trim:'#2c3133',grille:'#1f2426',
    cargo:'#c9ad7d',head:'#fff6d8',tail:'#c8262b'};
  const STRIPE={minibus:'#2f6f8f',bus:'#c8553d'};
  function profileGeometry(points,base){
    const shape=new T.Shape();shape.moveTo(points[0][0],points[0][1]);
    for(const p of points.slice(1))shape.lineTo(p[0],p[1]);
    if(base){ // underside, rear to front, with an arch over each wheel
      const y0=points[0][1],ra=base.r+.08;
      for(const w of [...base.wheels].sort((a,b)=>b-a))
        for(let i=0;i<=10;i++){const t=i/10*Math.PI;shape.lineTo(w+Math.cos(t)*ra/base.L,y0+Math.sin(t)*(base.r+ra-y0))}
    }
    shape.lineTo(points[0][0],points[0][1]);
    const geo=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:1});
    geo.translate(0,0,-.5);geo.rotateY(-Math.PI/2); // profile x -> local z (front 0, rear 1); extrusion -> width
    return geo;
  }
  const paintMat=new T.MeshStandardMaterial({color:'#ffffff',roughness:.35,metalness:.15}),
        glassMat=new T.MeshStandardMaterial({color:'#1d2a30',roughness:.05,metalness:.4}),
        outline=new T.MeshBasicMaterial({color:'#1d2527',side:T.BackSide});
  // Generated side photos (assets.vehicleSides[kind] = {file, outline, wall}). The outline is the photo's
  // silhouette (u = fraction of length from the front bumper, v = fraction of height), so the body is
  // extruded from the photo itself and the photo covers both sides exactly; the extrusion's side caps
  // carry the profile coordinates as UVs. The roof, nose and tail take the photo's body colour.
  const SIDE_TOP={car:1.47,taxi:1.62,minibus:2.1,bus:3.1,pickup:1.85};
  const sideMat={},sideWall={};
  for(const [kind,spec] of Object.entries(assets.vehicleSides||{})){
    if(!PROFILES[kind]||!spec.outline)continue;
    const tex=new T.TextureLoader().load(spec.file);
    if('colorSpace' in tex)tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    tex.repeat.set(1,1/SIDE_TOP[kind]);tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
    sideMat[kind]=new T.MeshStandardMaterial({map:tex,roughness:.4,metalness:.05});
    sideWall[kind]=new T.MeshStandardMaterial({color:spec.wall||'#ffffff',roughness:.35,metalness:.15});
  }
  // With a photo, only the parts on the nose and tail faces stay (lights, bumpers, grille).
  const PHOTO_PARTS=new Set(['head','tail','trim','grille']);
  const bodyGeo={},glassGeo={};
  for(const [kind,p] of Object.entries(PROFILES)){
    bodyGeo[kind]=sideMat[kind]?profileGeometry(assets.vehicleSides[kind].outline.map(([u,v])=>[u,v*SIDE_TOP[kind]])):profileGeometry(p.body,p);
    glassGeo[kind]=profileGeometry(p.glass);
  }
  const wheelGeo=new T.CylinderGeometry(.5,.5,1,16);wheelGeo.rotateZ(Math.PI/2);
  let capacity=0;const meshes={};
  function instanced(key,geo,mat,count,colored){
    if(meshes[key]){scene.remove(meshes[key]);meshes[key].dispose?.()}
    const m=new T.InstancedMesh(geo,mat,count);m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.count=0;
    if(colored)m.setColorAt(0,new T.Color('#fff'));m.castShadow=!/^line_/.test(key);m.receiveShadow=true;scene.add(m);meshes[key]=m;m._n=0;
  }
  function allocate(count){
    if(count<=capacity)return;
    capacity=Math.max(count,capacity*2,256);
    for(const kind of Object.keys(PROFILES)){
      instanced('body_'+kind,bodyGeo[kind],sideMat[kind]?[sideMat[kind],sideWall[kind]]:paintMat,capacity,true);
      instanced('glass_'+kind,glassGeo[kind],glassMat,capacity);
      instanced('line_'+kind,bodyGeo[kind],outline,capacity);
    }
    instanced('parts',unitBox,paintMat,capacity*18,true);
    instanced('tyres',wheelGeo,lamp('#1f2325'),capacity*3);
    instanced('hubs',wheelGeo,lamp('#b9bec0'),capacity*3);
    for(const keys of Object.values(models))for(const key of keys){const o=meshes[key];instanced(key,o.geometry,o.material,capacity,true)}
  }
  function push(key,matrix,color){
    const m=meshes[key];m.setMatrixAt(m._n,matrix);if(color)m.setColorAt(m._n,color);m._n++;
  }


  // ---------- Generated vehicle models (GLB) ----------
  // A small GLB reader (three.min.js ships without GLTFLoader): static meshes, node transforms,
  // base colour factor and embedded base colour texture. Each model is normalised to the vehicle frame
  // used above: x across (unit width), y up in metres, z from the front bumper (0) to the rear (1).
  const MODEL_SIZE={car:[1.78,1.45,4.5],taxi:[1.78,1.45,4.5],minibus:[1.95,2.05,5.4],bus:[2.5,3.05,12],pickup:[1.8,1.75,4.8]};
  const models={};
  async function readGlb(url){
    const buf=await (await fetch(url)).arrayBuffer(),dv=new DataView(buf);
    if(dv.getUint32(0,true)!==0x46546C67)throw Error('not a GLB');
    let off=12,json=null,bin=null;
    while(off<dv.byteLength){
      const len=dv.getUint32(off,true),type=dv.getUint32(off+4,true);
      if(type===0x4E4F534A)json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,off+8,len)));
      else if(type===0x004E4942)bin=buf.slice(off+8,off+8+len);
      off+=8+len;
    }
    const COMP={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
    const SIZE={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
    function accessor(i){
      const a=json.accessors[i],v=json.bufferViews[a.bufferView],C=COMP[a.componentType],n=SIZE[a.type];
      const start=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||0,el=C.BYTES_PER_ELEMENT;
      let out;
      if(!stride||stride===n*el)out=new C(bin,start,a.count*n);
      else{out=new C(a.count*n);const src=new DataView(bin);
        const get={1:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType]||'getFloat32';
        for(let k=0;k<a.count;k++)for(let c=0;c<n;c++)out[k*n+c]=src[get](start+k*stride+c*el,true)}
      if(a.normalized&&C!==Float32Array){const f=new Float32Array(out.length),m=C===Uint8Array?255:C===Uint16Array?65535:C===Int8Array?127:32767;for(let k=0;k<out.length;k++)f[k]=out[k]/m;return [f,n]}
      return [C===Float32Array?out:Float32Array.from(out),n];
    }
    const textures=new Map();
    async function texture(index){
      if(textures.has(index))return textures.get(index);
      const img=json.images[json.textures[index].source],v=json.bufferViews[img.bufferView];
      const blob=new Blob([new Uint8Array(bin,v.byteOffset||0,v.byteLength)],{type:img.mimeType||'image/png'});
      const bmp=await createImageBitmap(blob);
      const t=new T.Texture(bmp);t.flipY=false;t.needsUpdate=true;
      if('colorSpace' in t)t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      textures.set(index,t);return t;
    }
    const parts=[];
    async function visit(ni,parent){
      const node=json.nodes[ni],m=new T.Matrix4();
      if(node.matrix)m.fromArray(node.matrix);
      else m.compose(new T.Vector3(...(node.translation||[0,0,0])),new T.Quaternion(...(node.rotation||[0,0,0,1])),new T.Vector3(...(node.scale||[1,1,1])));
      m.premultiply(parent);
      if(node.mesh!==undefined)for(const prim of json.meshes[node.mesh].primitives){
        if(prim.mode!==undefined&&prim.mode!==4)continue;
        const g=new T.BufferGeometry();
        const [pos]=accessor(prim.attributes.POSITION);g.setAttribute('position',new T.BufferAttribute(pos,3));
        if(prim.attributes.NORMAL!==undefined)g.setAttribute('normal',new T.BufferAttribute(accessor(prim.attributes.NORMAL)[0],3));
        if(prim.attributes.TEXCOORD_0!==undefined)g.setAttribute('uv',new T.BufferAttribute(accessor(prim.attributes.TEXCOORD_0)[0],2));
        if(prim.indices!==undefined){const a=json.accessors[prim.indices],v=json.bufferViews[a.bufferView],C=COMP[a.componentType];
          g.setIndex(new T.BufferAttribute(C===Uint8Array?Uint16Array.from(new C(bin,(v.byteOffset||0)+(a.byteOffset||0),a.count)):new C(bin,(v.byteOffset||0)+(a.byteOffset||0),a.count).slice(),1))}
        g.applyMatrix4(m);if(!g.attributes.normal)g.computeVertexNormals();
        const mat=json.materials?.[prim.material]?.pbrMetallicRoughness||{};
        const map=mat.baseColorTexture?await texture(mat.baseColorTexture.index):null;
        parts.push({g,map,color:mat.baseColorFactor||[1,1,1,1]});
      }
      for(const c of node.children||[])await visit(c,m);
    }
    for(const ni of json.scenes[json.scene||0].nodes)await visit(ni,new T.Matrix4());
    return parts;
  }
  async function loadModel(kind,spec){
    const parts=await readGlb(spec.file);
    const box=new T.Box3();for(const p of parts){p.g.computeBoundingBox();box.union(p.g.boundingBox)}
    const size=box.getSize(new T.Vector3());
    // Length runs along the longer horizontal axis; `forward` names the model axis the nose points to.
    const alongX=size.x>size.z,fwd=spec.forward||(alongX?'-x':'-z');
    const turn=new T.Matrix4().makeRotationY({'-z':0,'+z':Math.PI,'-x':-Math.PI/2,'+x':Math.PI/2}[fwd]);
    const c=box.getCenter(new T.Vector3());
    const [W,H,L]=MODEL_SIZE[kind],len=alongX?size.x:size.z,wid=alongX?size.z:size.x;
    const fit=new T.Matrix4().makeTranslation(-c.x,-box.min.y,-c.z).premultiply(turn)
      .premultiply(new T.Matrix4().makeScale(1/wid,(H/size.y),1/len)).premultiply(new T.Matrix4().makeTranslation(0,0,.5));
    models[kind]=parts.map((p,i)=>{
      p.g.applyMatrix4(fit);p.g.computeVertexNormals();
      const mat=new T.MeshLambertMaterial({map:p.map,color:new T.Color(p.color[0],p.color[1],p.color[2])});
      const m=new T.InstancedMesh(p.g,mat,Math.max(capacity,256));m.frustumCulled=false;m.count=0;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,new T.Color('#fff'));scene.add(m);m._n=0;
      meshes['glb_'+kind+'_'+i]=m;return 'glb_'+kind+'_'+i;
    });
  }
  for(const [kind,spec] of Object.entries(assets.vehicles||{}))
    loadModel(kind,typeof spec==='string'?{file:spec}:spec).catch(e=>console.warn('vehicle model',kind,e));

  // Egyptian plates: white plate, coloured top band (light blue private, orange taxi and microbus,
  // red goods, grey bus) with EGYPT and مصر, Eastern Arabic digits on the left, Arabic letters on the right.
  const PLATE_LETTERS='أبجدرسصطعفقلمنهوى',DIGITS='٠١٢٣٤٥٦٧٨٩';
  const BAND={car:'#62b3ea',taxi:'#f08a24',minibus:'#f08a24',pickup:'#d8433a',bus:'#8e989b'};
  function plateText(id){
    let h=idHash(id+'plate');const pick=(set)=>{const c=set[h%set.length];h=Math.floor(h/set.length)+7919;return c};
    const giza=h%2===0;h=Math.floor(h/2);
    const letters=Array.from({length:giza?2:3},()=>pick(PLATE_LETTERS));
    const digits=Array.from({length:giza?4:3},(_,i)=>i===0?pick(DIGITS.slice(1)):pick(DIGITS));
    return {letters:letters.join(' '),digits:digits.join(' ')};
  }
  const plateTextures=new Map();
  function plateTexture(id,kind){
    let tex=plateTextures.get(id);if(tex)return tex;
    if(plateTextures.size>260){const [old,t]=plateTextures.entries().next().value;t.dispose();plateTextures.delete(old)}
    const cv=document.createElement('canvas');cv.width=320;cv.height=140;const g=cv.getContext('2d');
    g.fillStyle='#202426';g.fillRect(0,0,320,140);
    g.fillStyle='#f8f8f3';g.fillRect(5,5,310,130);
    g.fillStyle=BAND[kind]||BAND.car;g.fillRect(5,5,310,40);
    g.fillStyle='#111';g.textBaseline='middle';
    g.font='bold 25px Arial, sans-serif';g.textAlign='left';g.fillText('EGYPT',16,26);
    g.font='bold 30px Tahoma, Arial, sans-serif';g.textAlign='right';g.fillText('مصر',304,24);
    g.fillRect(158,52,4,76);
    const {letters,digits}=plateText(id);
    g.textAlign='center';g.font='bold 52px Tahoma, Arial, sans-serif';
    g.fillText(digits,82,92,140);g.fillText(letters,240,90,140);
    tex=texture(cv);plateTextures.set(id,tex);return tex;
  }
  const PLATE_SLOTS=30,plateGeo=new T.PlaneGeometry(.46,.2),plates=[];
  const blankPlate=texture(Object.assign(document.createElement('canvas'),{width:4,height:2}));
  for(let i=0;i<PLATE_SLOTS*2;i++){
    const m=new T.Mesh(plateGeo,new T.MeshBasicMaterial({map:blankPlate}));
    m.matrixAutoUpdate=false;m.visible=false;scene.add(m);plates.push(m);
  }
  const PLATE_Y={car:[.5,.56],taxi:[.5,.56],minibus:[.55,.62],bus:[.72,.95],pickup:[.52,.6]};
  const flip=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);
  let near=[];
  function placePlates(){
    near.sort((a,b)=>a.d-b.d);
    let slot=0;
    for(const c of near.slice(0,PLATE_SLOTS)){
      const tex=plateTexture(c.id,c.kind),[fy,ry]=PLATE_Y[c.kind];
      for(const [y,z,rot] of [[fy,-.07,flip],[ry,c.len+.07,qi]]){
        const m=plates[slot++];
        if(m.material.map!==tex){m.material.map=tex;m.material.needsUpdate=true}
        pv.set(0,y,z);m.matrix.compose(pv,rot,one).premultiply(c.matrix);m.visible=true;
      }
    }
    for(;slot<plates.length;slot++)plates[slot].visible=false;
    near=[];
  }

  const colorCache=new Map();const C=v=>{let c=colorCache.get(v);if(!c){c=new T.Color(v);colorCache.set(v,c)}return c};
  const carMatrix=new T.Matrix4(),partMatrix=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ'),
        pv=new T.Vector3(),sv=new T.Vector3(),one=new T.Vector3(1,1,1),qi=new T.Quaternion();
  let riding=false,tracked=null,followTunnel=false,driverPose=null,onRide=null;
  const smoothPitch=new Map();
  function pickTracked(){
    const cars=state.cars,lane=c=>c[10]||'';
    if(followTunnel){
      const before=c=>/^(main_(degaulle|corniche)_in|degaulle_in|corniche_in|tun_\w+_approach|:(degaulle|corniche)_in)/.test(lane(c));
      const c=cars.find(c=>c[9]&&/^tun_\w+_approach/.test(lane(c)))||cars.find(c=>c[9]&&before(c));
      return c?c[0]:null;
    }
    let best=null,bd=1e9;for(const c of cars){const d=Math.hypot(c[1],c[2]);if(d<bd&&d>20){bd=d;best=c[0]}}
    return best;
  }
  // Also called from the network poll, so the followed ID stays correct while the tab is hidden.
  function retarget(){
    if(!riding||!state?.cars)return;
    const cur=tracked&&state.cars.find(c=>c[0]===tracked);
    if(!cur||followTunnel&&!cur[9])tracked=pickTracked()||cur?.[0]||null;
  }
  function cars(now){
    if(!state?.cars)return;
    allocate(state.cars.length+8);
    retarget();
    driverPose=null;
    for(const m of Object.values(meshes))m._n=0;
    const k=Math.min(1,(now-arrival)/frameTime),cam=camera.position;
    for(const c of state.cars){
      const [id,x,y,a,len,width,type,under,z]=c;
      const old=previous.get(id);
      const interp=old&&Math.hypot(old[1]-x,old[2]-y)<14;
      const angle=(interp?old[3]+(((a-old[3]+540)%360)-180)*k:a)*Math.PI/180;
      const px=interp?old[1]+(x-old[1])*k:x,py=interp?old[2]+(y-old[2])*k:y;
      const zz=interp&&old[8]!==undefined?old[8]+((z||0)-old[8])*k:(z||0);
      const h=renderDepth(zz);
      let pitch=0;
      if(zz<-.005){ // on a ramp: nose follows the road (forward = SUMO heading)
        const target=Math.atan(slopeAt(px-Math.sin(angle)*len/2,py-Math.cos(angle)*len/2));
        pitch=(smoothPitch.get(id)??target)*.8+target*.2;smoothPitch.set(id,pitch);
      }else smoothPitch.delete(id);
      e.set(pitch,-angle,0,'YXZ');q.setFromEuler(e);
      pv.set(px,h+.03,-py);carMatrix.compose(pv,q,one);
      const kind=vehicleKind(id,type);
      if(riding&&tracked===id){
        driverPose={matrix:carMatrix.clone(),kind,len,id,lane:c[10],under,trip:c[9],z:zz};continue;
      }
      const p=PROFILES[kind],paint=C(vehicleColor(id,kind));
      if(models[kind]){ // generated model: tinted per car only where the model was made white (private cars)
        pv.set(0,0,0);sv.set(width,1,len);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);
        for(const key of models[kind])push(key,partMatrix,kind==='car'?paint:C('#ffffff'));
        const d=Math.hypot(px-cam.x,-py-cam.z,h-cam.y);
        if(d<75)near.push({d,id,kind,len,matrix:carMatrix.clone()});
        continue;
      }
      pv.set(0,0,0);sv.set(width,1,len);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);
      const photo=!!sideMat[kind];
      push('body_'+kind,partMatrix,photo&&kind!=='car'?C('#ffffff'):paint);
      if(!photo){sv.set(width*p.gw,1,len);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);push('glass_'+kind,partMatrix)}
      pv.set(0,-.03,-.06);sv.set(width+.1,1.05,len+.12);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);

      for(const [s,cy,cx,w,hh,l,key] of p.parts){
        if(photo&&!PHOTO_PARTS.has(key))continue;
        pv.set(cx*width,cy,s*len);sv.set(w*width,hh,l*len);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);
        push('parts',partMatrix,key==='paint'?paint:C(key==='stripe'?STRIPE[kind]||FIXED.stripe:FIXED[key]));
      }
      const wheels=photo?[]:len>9||kind!=='bus'?p.wheels:p.wheels.slice(0,2);
      for(const f of wheels){
        pv.set(0,p.r,f*len);sv.set(width*.97,2*p.r,2*p.r);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);push('tyres',partMatrix);
        sv.set(width*.985,1.1*p.r,1.1*p.r);partMatrix.compose(pv,qi,sv).premultiply(carMatrix);push('hubs',partMatrix);
      }
      const d=Math.hypot(px-cam.x,-py-cam.z,h-cam.y);
      if(d<75)near.push({d,id,kind,len,matrix:carMatrix.clone()});
    }
    for(const m of Object.values(meshes)){
      m.count=m._n;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
    }
    placePlates();
    updateSignals();
  }
  const eye=new T.Vector3(),look=new T.Vector3();
  function updateCamera(){
    if(riding&&driverPose){
      const {matrix,kind,len}=driverPose;
      const big=kind==='bus',van=kind==='minibus'||kind==='pickup';
      eye.set(-.35,big?2.55:van?1.85:1.42,big?1.0:van?1.5:2.0).applyMatrix4(matrix);
      look.set(-.35,big?2.2:van?1.6:1.25,-40).applyMatrix4(matrix);
      camera.position.copy(eye);camera.lookAt(look);
      onRide?.(driverPose);return;
    }
    if(riding)onRide?.(null);
    const {yaw,pitch,distance}=cameraState;
    const horizontal=distance*Math.cos(pitch);
    camera.position.set(center.x+horizontal*Math.sin(yaw),distance*Math.sin(pitch),center.z+horizontal*Math.cos(yaw));
    camera.lookAt(center);
  }
  let lastW=0,lastH=0;
  function draw(now){
    if(gl.hidden)return;
    const W=map.clientWidth,H=map.clientHeight;if(!W||!H)return;
    if(W!==lastW||H!==lastH){renderer.setSize(W,H,false);camera.aspect=W/H;camera.updateProjectionMatrix();lastW=W;lastH=H}
    cars(now);updateCamera();
    camera.near=riding?.15:.6;camera.fov=riding&&driverPose?60:41;camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  return {active:false,draw,zoom,reset,camera:cameraState,center,
    follow(enabled,opts={}){riding=enabled;followTunnel=!!opts.tunnel;tracked=opts.id||null},
    nextCar(tunnel){followTunnel=!!tunnel;tracked=null},retarget,
    get tracked(){return tracked},
    set onRide(f){onRide=f},
    setScenery(show){nature.visible=show;floorMaterial.map=groundMaps[Number(show)];floorMaterial.needsUpdate=true}};
}
