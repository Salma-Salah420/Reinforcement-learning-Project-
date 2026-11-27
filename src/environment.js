/* Meter-scale scene; x is east, z is south. All road, lane and roof geometry is registered. */
function buildDistrict(scene,net,media){
 const T=THREE,A=Art3D,props=new A.Batch(scene),rand=Midan.rng(21968),sheets=new Map(),signalMeshes={};
 const colorMat=(color,settings={})=>new T.MeshStandardMaterial({color,roughness:.86,side:T.DoubleSide,...settings});
 const loader=new T.TextureLoader();
 function texture(url){const t=loader.load(url);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
 function paintCanvas(w,h,paint,repeat=true){const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t}
 function addTri(mat,verts,uv){
  if(!sheets.has(mat))sheets.set(mat,{v:[],u:[]});const s=sheets.get(mat);s.v.push(...verts.flat());s.u.push(...(uv||[[0,0],[1,0],[1,1]]).flat());
 }
 function quad(mat,a,b,c,d,uv=[[0,0],[1,0],[1,1],[0,1]]){addTri(mat,[a,b,c],uv.slice(0,3));addTri(mat,[a,c,d],[uv[0],uv[2],uv[3]])}
 const flat=(pts,h,mat,uv=(x,z)=>[x/6,-z/6])=>{
  const poly=pts.map(p=>new T.Vector2(...p));for(const triangle of T.ShapeUtils.triangulateShape(poly,[])){const tri=triangle.map(i=>pts[i]);addTri(mat,tri.map(p=>[p[0],h,p[1]]),tri.map(p=>uv(...p)))}
 };
 function ribbon(points,width,h,mat){
  let last=null;for(let i=0;i<points.length;i++){
   const p=points[i],a=points[Math.max(i-1,0)],b=points[Math.min(i+1,points.length-1)],dx=b[0]-a[0],dz=b[1]-a[1],q=width*.5/(Math.hypot(dx,dz)||1);
   const edge=[[p[0]-dz*q,h,p[1]+dx*q],[p[0]+dz*q,h,p[1]-dx*q]];
   if(last)quad(mat,last[0],edge[0],edge[1],last[1],[last[0],edge[0],edge[1],last[1]].map(v=>[v[0]/4,-v[2]/4]));last=edge;
  }
 }
 function instance(...args){const [g,m,c,p]=A.part(...args);props.put(g,m,c,p)}
 const box=(c,x,y,z,a,b,d,yaw=0)=>instance(A.cube,A.M,c,x,y,z,a,b,d,0,yaw);
 function rail(a,b,y,w,h,col){const dx=b[0]-a[0],dz=b[1]-a[1];box(col,(a[0]+b[0])/2,y,(a[1]+b[1])/2,Math.hypot(dx,dz),h,w,-Math.atan2(dz,dx))}
 const pavement=colorMat('#ffffff',{map:paintCanvas(128,128,c=>{c.fillStyle='#d1bba3';c.fillRect(0,0,128,128);for(let y=0;y<8;y++)for(let x=-1;x<5;x++){c.fillStyle=['#e0cbb2','#d8c5af','#e4d1bb','#d9c2aa'][Math.floor(rand()*4)];c.fillRect(x*32+(y%2)*16+1,y*16+1,30.8,14.8)}})});
 flat([[-360,-250],[360,-250],[360,250],[-360,250]],-.07,pavement);
 const water=colorMat('#ffffff',{map:paintCanvas(256,256,c=>{const g=c.createLinearGradient(0,0,0,256);g.addColorStop(0,'#619b9f');g.addColorStop(.5,'#74afb1');g.addColorStop(1,'#619b9f');c.fillStyle=g;c.fillRect(0,0,256,256);for(let i=0;i<290;i++){c.fillStyle=i%3?'#8cbbbb':'#569599';c.globalAlpha=.35;c.fillRect(rand()*256,rand()*256,rand()*29+2,1.3)}}),roughness:.45});
 for(const p of net.water)flat(p,-.04,water,(x,z)=>[x/40,z/25]);
 const asphalt=colorMat('#ffffff',{map:paintCanvas(96,96,c=>{c.fillStyle='#565965';c.fillRect(0,0,96,96);for(let i=0;i<3200;i++){c.fillStyle=i%2?'rgba(226,220,195,.065)':'rgba(38,37,43,.085)';c.fillRect(rand()*96,rand()*96,1.5,1.5)}})});
 const curb=colorMat('#dfcfb4'), lines=colorMat('#f6e8c8'),contextRoad=colorMat('#69696d');
 flat(net.bridgeDeck,.005,curb);
 for(const surface of net.roadSurface){
  const shell=surface.shell.map(p=>new T.Vector2(...p)),holes=surface.holes.map(r=>r.map(p=>new T.Vector2(...p)));
  const indices=T.ShapeUtils.triangulateShape(shell,holes),points=[...shell,...holes.flat()];
  for(const ids of indices){const tri=ids.map(i=>points[i]);addTri(asphalt,tri.map(p=>[p.x,.051,p.y]),tri.map(p=>[p.x/4,-p.y/4]))}
 }
 for(const r of net.context)ribbon(r.points,r.width,.008,contextRoad);
 for(const r of Object.values(net.roads))ribbon(r.points,r.width*r.count+1.4,.012,curb);
 for(const r of Object.values(net.roads))ribbon(r.points,r.width*r.count+.6,.035,asphalt);
 // Connected curve surfaces also cover the seam where two cut road segments meet.
 for(const [k,l] of Object.entries(net.lanes))if(!l.road)ribbon(l.points,3.15,.039,asphalt);
 for(const [id,r] of Object.entries(net.roads)){
  const center={points:r.points};Midan.prep({lanes:{center}});
  for(let j=1;j<r.count;j++)for(let s=1;s<center.length-2;s+=6.8){
   const a=Midan.sample(center,s),b=Midan.sample(center,Math.min(s+2.9,center.length));const o=(j-r.count/2)*r.width;
   ribbon([a,b].map(p=>[p.x-Math.sin(p.angle)*o,p.z+Math.cos(p.angle)*o]),.13,.054,lines);
  }
  if(r.way===50219750||r.way===24749354){
   // The two bridge carriageways share an interior edge; only use the waterside edge.
   for(let s=1;s<center.length-4;s+=4){const a=Midan.sample(center,s),b=Midan.sample(center,s+4),d=Math.max(4.35,r.width*r.count/2+1);
    const edge=p=>[p.x-Math.sin(p.angle)*d,p.z+Math.cos(p.angle)*d],u=edge(a),v=edge(b);
    rail(u,v,.65,.24,.17,'#b7a580');rail(u,v,1.13,.17,.15,'#d5c5a1');box('#a19175',u[0],.53,u[1],.31,1.06,.31);
   }
  }
 }
 const grass=colorMat('#59814c'),grass2=colorMat('#96a966');flat(net.islandDisplay,.17,grass);
 const outline=net.islandDisplay;for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length];rail(a,b,.27,.53,.48,i%2?'#443e3a':'#e3bb56')}
 const islandPath=outline.map(p=>p.map(v=>v*.86));ribbon([...islandPath,islandPath[0]],1.6,.19,curb);
 for(const [x,z,r] of [[1.25,-4.5,5.25],[-8.5,3.75,3.5],[.25,9,2.5],[6,7.25,1.75]]){
  instance(A.disc,A.M,'#d8bc90',x,.42,z,2*r,.55,2*r);instance(A.disc,A.M,'#9ea58c',x,.73,z,1.71*r,.13,1.71*r);
 }
 // Stylized, deliberately approximate cultural monument and pen form inside the photographed island.
 instance(A.disc,A.M,'#dbbd95',1.25,1,-4.5,4.1,.55,4.1);
 instance(A.cylinder,A.M,'#b9906f',1.25,2.8,-4.5,.89,3.2,.89);
 instance(A.ball,A.M,'#856e57',1.25,4.4,-4.5,.52,.65,.46);
 instance(A.cylinder,A.M,'#aa8357',-8.5,2.64,3.75,.36,3.9,.36,0,0,-.16);
 // Low clipped hedges, clustered flowering borders and a paved path through the four circular beds.
 const flowerShades=['#d07768','#f0cf7c','#e8c0a4','#9d5360'];
 for(let i=0;i<220;i++){const a=i/220*Math.PI*2,r=17.9+.55*Math.sin(3*a),x=Math.cos(a)*r,z=Math.sin(a)*r;
  if(Math.abs(Math.sin(2*a+.45))<.13)continue;
  instance(A.ball,A.M,i%3?'#547640':'#77994e',x,.44,z,.60,.39,.65);
  if(i%3===0)for(let f=0;f<4;f++)instance(A.ball,A.M,flowerShades[(i>>4)%4],x+rand()*.32,.76+rand()*.1,z+rand()*.4,.13,.10,.13);
 }
 for(const [x,z,r] of [[1.25,-4.5,5.25],[-8.5,3.75,3.5],[.25,9,2.5],[6,7.25,1.75]]){
  for(let j=0;j<22;j++){const a=j*Math.PI/11;instance(A.ball,A.M,'#85944c',x+Math.cos(a)*r*1.05,.35,z+Math.sin(a)*r*1.05,.46,.24,.45)}
 }
 for(let j=0;j<12;j++){const a=j*Math.PI/6,x=Math.cos(a)*19.8,z=Math.sin(a)*19.8;box('#707569',x,.48,z,.13,.62,.13);instance(A.ball,A.M,'#e9d5a5',x,.84,z,.15,.12,.15)}
 const roofMap=texture(media.roofs), roof=colorMat('#fff1d6',{map:roofMap});
 const plainRoof=colorMat('#ffffff',{map:paintCanvas(128,128,c=>{c.fillStyle='#cdbcaa';c.fillRect(0,0,128,128);for(let i=0;i<350;i++){c.fillStyle=i%2?'#c6b49f':'#d7c7b5';c.globalAlpha=.4;c.fillRect(rand()*128,rand()*128,rand()*6+.5,1.2)}})});

 const hotel=colorMat('white',{map:paintCanvas(256,144,c=>{
  c.fillStyle='#d2c2af';c.fillRect(0,0,256,144);c.fillStyle='#979080';c.fillRect(0,0,256,19);
  c.fillStyle='#445965';c.fillRect(17,23,220,91);
  for(let i=0;i<4;i++){c.fillStyle=i%2?'#526571':'#6c8087';c.fillRect(20+i*54,27,49,70);c.fillStyle='#dbcbbb';c.fillRect(22+i*54,25,3,78)}
  c.fillStyle='#897c70';c.fillRect(0,109,256,12);c.fillStyle='#e1d3bf';c.fillRect(0,115,256,22);c.fillStyle='#b9a995';c.fillRect(0,136,256,8);
  c.fillStyle='#e7d7c3';c.fillRect(3,0,12,144);c.fillRect(239,0,12,144)
 })});
 const bank=colorMat('#fff4e5',{map:texture(media['bank-front'])});
 const wallMats=['#dfc4a6','#e3cdb8','#c7ab91','#ddb99c','#d5c4b2','#d2b89b'].map((base,i)=>colorMat('white',{map:paintCanvas(256,160,c=>{
  c.fillStyle=base;c.fillRect(0,0,256,160);
  c.fillStyle='rgba(84,61,47,.11)';c.fillRect(0,1,256,12);c.fillRect(0,0,5,160);c.fillRect(245,0,4,160);
  for(let j=0;j<2;j++){const x=18+j*126;c.fillStyle='#ad9786';c.fillRect(x-4,34,83,95);
   c.fillStyle='#f5dfc3';c.fillRect(x-2,30,81,91);c.fillStyle=['#536878','#576369','#596e73'][i%3];c.fillRect(x+2,34,73,80);
   c.fillStyle='#8f9b9a';c.fillRect(x+6,37,30,64);c.fillStyle='#cdb398';c.fillRect(x+38,33,3,83);
   if((j+i)%3===1){c.fillStyle='#b8ac98';c.fillRect(x+2,34,73,36);c.fillStyle='#9d907e';for(let n=36;n<70;n+=5)c.fillRect(x+2,n,72,1)}
   c.fillStyle='#efd9be';c.fillRect(x-5,115,86,5);
   if(j===i%2){c.fillStyle='#9d8c78';c.fillRect(x+83,87,22,18);c.fillStyle='#e4ddc9';c.fillRect(x+82,84,23,17);c.fillStyle='#8a897d';for(let n=0;n<5;n++)c.fillRect(x+85,87+n*2,16,1)}
  }
  c.fillStyle='rgba(82,61,48,.25)';c.fillRect(0,151,256,7);c.fillStyle='#efdbc0';c.fillRect(0,146,256,5);
 })}));
 for(let i=0;i<net.buildings.length;i++){
  const b=net.buildings[i],h=b.height;for(const pts of b.display){
   if(b.roofPoint){
    const [x,z]=b.roofPoint,w=b.roofSpan;box('#c6ad92',x,h+.67,z,w*1.4,1.30,w*.91);
    box('#e3d1b7',x,h+1.39,z,w*1.48,.18,w);
    if(w>2&&b.feature!=='tower'){
     instance(A.cylinder,A.M,'#65706a',x+w*.31,h+1.91,z,w*.43,1.0,w*.43);
     instance(A.cylinder,A.M,'#86918a',x+w*.31,h+2.44,z,w*.47,.14,w*.47);
     instance(A.ball,A.M,'#e4dbcc',x-w*.61,h+1.63,z+.24,.54,.23,.50,.58,0,0)
    }
   }
   const main=pts.map((a,j)=>{const d=pts[(j+1)%pts.length];return Math.hypot(a[0]-d[0],a[1]-d[1])});
   for(let j=0;j<pts.length;j++){
    const a=pts[j],d=pts[(j+1)%pts.length],len=main[j];if(len<.18)continue;
    const isHotel=b.style==='hotel',isTower=b.feature==='tower',isBank=b.name==='Faisal Islamic Bank'&&Math.abs(a[1]-d[1])<len*.35&&len>10;
    const top=[d[0],h,d[1]],bottom=[d[0],.12,d[1]],u=Math.max(1,Math.round(len/6.4)),v=Number(b.levels)||Math.max(2,Math.round(h/3.15));
    quad(isHotel?hotel:isBank?bank:wallMats[(b.style+i)%wallMats.length],[a[0],.12,a[1]],bottom,top,[a[0],h,a[1]],[[0,0],[isBank?1:u,0],[isBank?1:u,isBank?1:v],[0,isBank?1:v]]);
    rail(a,d,h+.13,.28,.44,'#e0c7a9');
    if(isTower&&len>5){for(let floor=1;floor<=v;floor++)rail(a,d,floor*h/v-.2,.84,.35,'#cec6b5');}
    if(len<7||isBank||isTower||b.feature==='context')continue;
    // Physical balcony slabs, shopfront glazing and awnings stay on the footprint edges.
    const dx=(d[0]-a[0])/len,dz=(d[1]-a[1])/len,yaw=-Math.atan2(dz,dx);
    if(h>9&&i%4!==1){for(let floor=1;floor<v;floor++)for(let col=0;col<u;col+=3){
     const f=(col+.50)/u;if(f>.98)continue;const x=a[0]+(d[0]-a[0])*f,z=a[1]+(d[1]-a[1])*f;
     box('#c2aa91',x,floor*h/v-.12,z,Math.min(4.9,len/u*.92),.31,1.42,yaw);
     const bw=Math.min(4.7,len/u*.9);
     box('#ddd0b7',x,floor*h/v+.19,z,bw,.35,1.13,yaw);
     box('#8b8b7e',x,floor*h/v+.76,z,bw,.07,1.12,yaw);
     for(const end of [-1,0,1])box('#8d8b80',x+end*dx*bw*.45,floor*h/v+.5,z+end*dz*bw*.45,.055,.5,1.10,yaw);
    }}
    for(let col=0;col<u;col++){const f=(col+.5)/u,x=a[0]+(d[0]-a[0])*f,z=a[1]+(d[1]-a[1])*f;
     box(col%4?'#52646c':'#807d72',x,1.24,z,len/u*.80,2.22,.12,yaw);
     if((i+col)%3===0)box(['#af6456','#b3aa78','#6a9886'][i%3],x,2.7,z,len/u*.87,.19,.96,yaw);
    }
   }
   flat(pts,h+.045,plainRoof,(x,z)=>[(x*4+690)/1400,1-(z*4+372)/765]);
  }
 }
 const palmLeaf=(()=>{const g=new T.BufferGeometry(),pos=[];
  const pt=(t,w=0,drop=0)=>[t,Math.sin(t*Math.PI)*.32-t*.13-drop,w];
  for(let j=1;j<18;j++){const t=j/18,prev=(j-1)/18;pos.push(...pt(prev,-.009),...pt(t,-.009),...pt(t,.009),...pt(prev,-.009),...pt(t,.009),...pt(prev,.009));
   const w=.12*Math.sin(Math.PI*t)+.038;for(const side of [-1,1])pos.push(...pt(t,0),...pt(t+.11,side*w,.07),...pt(t+.046,0),...pt(t+.046,0),...pt(t+.11,side*w,.07),...pt(t+.122,side*w*.64,.065));
  }g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g})();
 for(const [x,z,r] of net.trees){const palm=(Math.round((x+z)*3)%4===0),h=(palm?4.6:2.9)+r;
  instance(A.cylinder,A.M,palm?'#a79570':'#8b7156',x,h/2,z,.34,h,.34);
  if(palm){for(let j=0;j<10;j++)instance(palmLeaf,A.M,['#62864a','#779a52','#4c764a'][j%3],x,h,z,3.25+r,2.65,2.8,0,j*2.4,0)}
  else for(let j=0;j<12;j++){const a=j*2.399,level=(j%4)/3,reach=r*(1.20-level*.65),bx=x+Math.cos(a)*reach,bz=z+Math.sin(a)*reach,by=h+level*r*1.35;
   instance(A.ball,A.M,['#426e48','#628946','#72954e','#88a353'][Math.floor((level+.01)*3)],bx,by,bz,r*(.70+rand()*.25),r*(.7+rand()*.32),r*(.73+rand()*.28));
   if(j<3)instance(A.cylinder,A.M,'#826c56',(x+bx)*.5,by-1,(z+bz)*.5,.13,1.55,.13,Math.sin(a)*.6,0,-Math.cos(a)*.6)
  }
 }
 // Signals read the controller state; opposite lamp faces share a single material per group and colour.
 for(const [key,id] of Object.entries(net.gateRoad)){
  const r=net.roads[id],lane=net.lanes[id+':0'],q=Midan.sample(lane,Math.max(0,lane.length-1.5)),p=Midan.sample(lane,Math.max(0,lane.length-3.7));
  const dirs=[Math.cos(q.angle),Math.sin(q.angle)],nx=-dirs[1],nz=dirs[0]; // lane anchor determines stop line
  for(let i=0;i<r.count;i++){
   const l=net.lanes[id+':'+i],s=Midan.sample(l,Math.max(0,l.length-1.5));
   rail([s.x-nx*1.48,s.z-nz*1.48],[s.x+nx*1.48,s.z+nz*1.48],.073,.28,.025,'#f4e7cf');
   if(l.length>12){const y=Midan.sample(l,l.length-.5);for(let j=-1;j<=1;j++)box('#d3d0bc',y.x+nx*j,.073,y.z+nz*j,.72,.025,.38,-s.angle)}
  }
  const right=q,x=right.x+nx*2.45,z=right.z+nz*2.45;
  instance(A.cylinder,A.M,'#495653',x,2.55,z,.15,5.1,.15);rail([x,z],[right.x,right.z],4.86,.14,.14,'#59655d');
  box('#293d3b',right.x,4.33,right.z,.36,1.13,.50,-q.angle);
  signalMeshes[key]=[];
  for(const [j,tint] of ['#ee6352','#ffca58','#49d39a'].entries()){
   const mat=new T.MeshBasicMaterial({color:tint});const light=new T.Mesh(A.ball,mat);
   light.scale.set(.15,.145,.15);light.position.set(right.x-dirs[0]*.20,4.68-j*.35,right.z-dirs[1]*.20);
   scene.add(light);signalMeshes[key].push([mat,tint]);
  }
 }
 // Public-realm props grouped into a handful of instanced draw calls.
 for(const site of net.sites){
  const [x,z]=site.p,dx=site.target[0]-x,dz=site.target[1]-z,a=Math.atan2(dz,dx);
  for(let j=0;j<3;j++){const px=x-Math.sin(a)*(1.4+j*.63),pz=z+Math.cos(a)*(1.4+j*.63);
   instance(A.ball,A.M,['#9d7058','#d9a687','#ad8265'][j],px,1.60,pz,.14,.17,.15);
   box(['#799b99','#a16b58','#445d73'][j],px,1.13,pz,.36,.62,.25,-a);
   box('#4c5360',px,.49,pz,.27,.72,.22,-a);
  }
 }
 // Twin-arm street lighting along the public approaches, placed outside vehicle envelopes.
 for(const id of Object.values(net.gateRoad)){const r=net.roads[id],l=net.lanes[id+':0'];for(let s=8;s<l.length-10;s+=26){
  const q=Midan.sample(l,s),nx=-Math.sin(q.angle),nz=Math.cos(q.angle),x=q.x+nx*5.0,z=q.z+nz*5.0;
  if(net.buildings.some(b=>b.feature==='tower'&&b.foot.some(v=>Math.hypot(x-v[0],z-v[1])<3)))continue;
  instance(A.cylinder,A.M,'#546365',x,3.4,z,.115,6.8,.115);
  instance(A.cylinder,A.M,'#526260',x,.49,z,.24,.98,.24);
  for(let sign of [-1,1]){const ux=x+nx*sign*1.02,uz=z+nz*sign*1.02;rail([x,z],[ux,uz],6.73,.105,.10,'#667374');box('#eee6cb',ux,6.72,uz,.51,.15,.28,-q.angle)}
 }}
 props.finish();
 for(const [mat,s] of sheets){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(s.v,3));g.setAttribute('uv',new T.Float32BufferAttribute(s.u,2));g.computeVertexNormals();const mesh=new T.Mesh(g,mat);mesh.castShadow=wallMats.includes(mat)||mat===bank||mat===roof||mat===hotel||mat===plainRoof;mesh.receiveShadow=true;scene.add(mesh)}
 return {signals(sim){for(const [key,list] of Object.entries(signalMeshes))for(let i=0;i<3;i++)list[i][0].color.set(sim.light(key)===['red','yellow','green'][i]?list[i][1]:'#35413d')}};
}

