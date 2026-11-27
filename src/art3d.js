/* Shared, draw-call batched props. Geometry uses X along the vehicle, Y up. */
const Art3D=(()=>{
 const T=THREE, cube=new T.BoxGeometry(1,1,1), cylinder=new T.CylinderGeometry(.5,.5,1,16),ball=new T.IcosahedronGeometry(1,1),wheel=new T.CylinderGeometry(.5,.5,1,16), disc=new T.CylinderGeometry(.5,.5,1,44);
 wheel.rotateX(Math.PI/2);
 const palette=['#e9eddf','#137e78','#ce533e','#efbe57','#6c99aa','#b9bdcc','#54768a','#7d9f80','#764e68','#e5d1b2'];
 function loft(slices){
  const pos=[],idx=[];
  for(const [x,y,top,w,tw] of slices)pos.push(x,y,-w,x,y+.075,-w-.03,x,top-.07,-tw-.04,x,top,-tw,x,top,tw,x,top-.07,tw+.04,x,y+.075,w+.03,x,y,w);
  for(let i=0;i<slices.length-1;i++)for(let j=0;j<8;j++){let a=i*8+j,b=i*8+(j+1)%8;idx.push(a,b,b+8,a,b+8,a+8)}
  for(const i of [0,(slices.length-1)*8])for(let j=1;j<7;j++)idx.push(i,i+j,i+j+1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
 }
 const sedan=loft([[-.5,.02,.57,.43,.42],[-.47,0,.83,.49,.48],[-.27,0,.92,.5,.48],[.27,0,.88,.5,.48],[.48,.02,.68,.48,.46],[.5,.07,.50,.43,.43]]);
 const coach=loft([[-.5,.02,.79,.46,.44],[-.47,0,.98,.5,.48],[.44,0,.98,.5,.48],[.5,.04,.72,.46,.44]]);
 const cabin=loft([[-.5,0,.07,.49,.43],[-.31,0,.9,.48,.403],[-.2,0,1,.47,.394],[.16,0,.97,.47,.40],[.49,0,.10,.49,.44]]);
 // Glazing follows the canopy surface. Separate panes leave the painted roof pillars visible.
 function glazed(points){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();return g;
 }
 const glazing=[];
 for(const sign of [-1,1]){
  const at=(x,h,z)=>[x,h,sign*z];
  glazing.push(glazed([at(-.442,.14,.514),at(-.035,.16,.515),at(-.035,.863,.450),at(-.27,.797,.461)]));
  glazing.push(glazed([at(.005,.16,.515),at(.424,.14,.514),at(.171,.839,.455),at(.006,.863,.45)]));
 }
 glazing.push(glazed([[.217,.871,-.376],[.217,.871,.376],[.476,.138,.451],[.476,.138,-.451]]));
 glazing.push(glazed([[-.338,.842,.369],[-.338,.842,-.369],[-.488,.122,-.449],[-.488,.122,.449]]));
 const glass=new T.MeshPhysicalMaterial({roughness:.25,metalness:.17,clearcoat:.7,side:T.DoubleSide});
 const M=new T.MeshStandardMaterial({color:0xffffff,roughness:.77,metalness:.04,side:T.DoubleSide});
 const gloss=new T.MeshStandardMaterial({color:0xffffff,roughness:.34,metalness:.18,side:T.DoubleSide});
 const fakeShadow=new T.MeshBasicMaterial({color:0x503c32,opacity:.17,transparent:true,depthWrite:false});
 const scratch=new T.Object3D(),color=new T.Color();
 class Batch{
  constructor(scene,dynamic=false){this.scene=scene;this.dynamic=dynamic;this.sets=new Map()}
  put(geo,mat,colorValue,matrix){const key=geo.uuid+mat.uuid;let b=this.sets.get(key);if(!b){b={geo,mat,items:[],mesh:null,count:0};this.sets.set(key,b)}
   if(this.dynamic&&b.mesh){if(b.count>=b.mesh.instanceMatrix.count)throw Error('vehicle instance capacity');b.mesh.setMatrixAt(b.count,matrix);b.mesh.setColorAt(b.count++,color.set(colorValue));}
   else b.items.push([matrix.clone(),colorValue]);
  }
  finish(){
   for(const b of this.sets.values()){
    if(!b.mesh){b.mesh=new T.InstancedMesh(b.geo,b.mat,this.dynamic?Math.max(2048,b.items.length):b.items.length);b.mesh.frustumCulled=!this.dynamic;b.mesh.castShadow=b.mat!==fakeShadow;b.mesh.receiveShadow=true;this.scene.add(b.mesh);
     for(const [m,c] of b.items){b.mesh.setMatrixAt(b.count,m);b.mesh.setColorAt(b.count++,color.set(c))}b.items.length=0;
    }
    b.mesh.count=b.count;b.mesh.instanceMatrix.needsUpdate=true;if(b.mesh.instanceColor)b.mesh.instanceColor.needsUpdate=true;
   }
  }
  begin(){for(const b of this.sets.values())b.count=0;}
 }
 function part(geo,mat,tint,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){scratch.position.set(x,y,z);scratch.scale.set(sx,sy,sz);scratch.rotation.set(rx,ry,rz);scratch.updateMatrix();return [geo,mat,tint,scratch.matrix.clone()]}
 function vehicle(c){
  const type=c.model,l=c.length,w=[1.78,1.64,1.84,1.98,2.42,1.78,1.95,1.86][type],isBus=type===4||type===3,truck=type===6;
  const trim=c.design%5,series=Math.floor(c.design/5)%2;
  const paint=c.hero==='g'?'#268d83':c.hero==='s'?'#eab647':type===5?'#eee7d2':palette[(c.design*7+Math.floor(c.design/10))%palette.length];
  const p=[],box=(t,x,y,z,a,b,d,mat=M)=>p.push(part(cube,mat,t,x,y,z,a,b,d));
  const add=(g,t,x,y,z,a,b,d,mat=M)=>p.push(part(g,mat,t,x,y,z,a,b,d));
  const radius=isBus?.43:truck?.36:.31,axles=[-.31*l,.32*l];
  p.push(part(disc,fakeShadow,'#ffffff',0,.065,0,l*1.04,.015,w*1.24));
  if(isBus){
   const h=type===4?2.72:2.13;
   add(coach,paint,0,.40,0,l,h,w,gloss);box('#eee8d8',-.02*l,h+.39,0,l*.86,.09,w*.89);
   for(const side of [-1,1]){
    const count=type===4?8:5;
    for(let j=0;j<count;j++)box(j%3?'#355362':'#486979',(-.43+(j+.5)*.85/count)*l,h*.72+.34,side*w*.536,l*.8/count,h*.32,.045,glass);
    box('#e5ca76',0,1.04,side*w*.54,l*.90,.105,.04);
   }
   box('#476271',l*.504,h*.66+.38,0,.045,h*.39,w*.81,glass);box('#46606a',-l*.501,h*.66+.4,0,.075,h*.34,w*.77,gloss);
   box('#3a4550',l*.499,.84,0,.055,.19,w*.57);
   for(let j=0;j<3;j++)box('#b6b9ab',l*.504,.79+j*.055,0,.036,.018,w*.55);
   box('#e0d2a9',-l*.504,1.16,0,.036,.09,w*.54);
   for(const side of [-1,1]){box('#263d43',l*.39,1.65,side*w*.54,l*.125,1.74,.045);
    box('#6c8a92',l*.39,1.87,side*w*.553,l*.089,.63,.025);
    if(trim%2)box('#e8e2c8',-.05*l,1.18,side*w*.54,l*.75,.15,.035)}
   
   box('#e8dece',-.13*l,h+.49,0,l*.3,.15,w*.51);
  }else if(truck){
   box('#5c6463',0,.58,0,l*.94,.27,w*.8);add(coach,paint,l*.26,.58,0,l*.39,1.37,w,gloss);
   box('#537387',l*.457,1.58,0,.1,.5,w*.82);for(const side of [-1,1]){
    box('#49626b',l*.25,1.57,side*w*.536,l*.23,.55,.035);box(paint,-l*.18,1.14,side*w*.47,l*.61,.58,.085);
    box('#d0c6a9',-l*.18,1.44,side*w*.47,l*.62,.05,.10)}
   box('#88715b',-l*.18,.85,0,l*.60,.12,w*.9);box(paint,-l*.475,1.12,0,.09,.56,w*.91);
  }else{
   const tall=type===2?1.12:type===1?.98:.88,cl=l*((type===2?.69:type===1?.7:.59)+.026*(trim-2));
   add(sedan,paint,0,.38,0,l,tall,w,gloss);add(cabin,paint,-.035*l,.38+tall*.80,0,cl,.64,w*.90,gloss);
   for(const [i,g] of glazing.entries())add(g,i<4?'#688391':'#6d8b9a',-.035*l,.39+tall*.80,0,cl,.65,w*.93,glass);
   box(paint,-.065*l,.38+tall*.80+.635,0,cl*.39,.065,w*.72,gloss);
   for(const side of [-1,1]){
    box(paint,-.045*l,1.31+(tall-.88)*.8,side*w*.397,.085,.50,.07);
    box('#a9aaa0',-.10*l,.94,side*w*.536,.16,.04,.035);
    box(paint,l*.16,1.12,side*w*.547,.21,.13,.17,gloss);
    if(type===5)box('#313c3c',0,.82,side*w*.50,l*.64,.10,.035);
   }
   if(type!==5&&trim===3){box('#28383b',l*.43,.85,0,.29,.13,w*.75);box('#e4d9c1',-l*.28,1.04,0,l*.2,.06,w*.75)}
   for(const side of [-1,1]){box('#b6b8ad',-.075*l,.99,side*w*.532,l*.6,.032,.026);
    box('#485354',-.024*l,.77,side*w*.532,.014,.33,.021);
    box('#6a7372',-.30*l,.55,side*w*.526,l*.29,.057,.022)}
   if(type===0){box('#354349',l*.505,.72,0,.034,.28,w*.53);
    for(let k=0;k<6;k++)box('#c2c1af',l*.515,.62+k*.041,0,.026,.014,w*.51);
    for(let side of [-1,1]){box('#e1d5b5',l*.49,.42,side*w*.31,.16,.09,w*.30);
     add(wheel,'#e4d7b4',l*.32,radius+.08,side*w*.591,radius*.77,radius*.77,.027,gloss)}
   }
   if(trim===1&&type!==5){for(const side of [-1,1])box('#59676a',-.06*l,.36+tall*.80+.69,side*w*.27,cl*.46,.054,.045)}
   if(series===1&&type===7){box('#434e54',-l*.41,1.08,0,.28,.10,w*.81)}
   if(type===0)box('#dbd6bd',-.065*l,.38+tall*.80+.668,0,cl*.39,.042,w*.72,gloss);
   if(type===5)box('#f6c65c',-.07*l,1.79,0,.46,.17,.33);
   if(type===2&&c.design%2===0)for(let side of [-1,1])box('#576163',-.055*l,1.97,side*w*.31,cl*.55,.06,.06);
  }
  for(const side of [-1,1]){
   for(const ax of axles){add(wheel,'#273035',ax,radius+.08,side*w*.508,radius*2,radius*2,.20);
    add(wheel,'#aaa99c',ax,radius+.08,side*w*.559,radius*1.23,radius*1.23,.07,gloss);
    add(wheel,'#58616a',ax,radius+.08,side*w*.58,radius*.54,radius*.54,.032)}
   box('#fff4c8',l*.503,.79,side*w*.31,.10,.15,w*.20);box('#b7342e',-l*.505,.80,side*w*.35,.10,.18,w*.14);
  }
  box('#485359',l*.501,.53,0,.11,.10,w*.79);box('#efe5c8',-l*.506,.66,0,.025,.14,.43);
  return p;
 }
 return {cube,cylinder,ball,disc,M,gloss,fakeShadow,Batch,part,vehicle};
})();

