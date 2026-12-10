const cityBounds=[-465,-385,465,385];
const buildingStyles=[
 ['#e4af81','#916955','#fff0cb','#856349','#418b85'],
 ['#d79175','#946858','#ffe1b0','#ac6b51','#446771'],
 ['#a4c7b6','#758d81','#f8e5b4','#667d78','#cb794c'],
 ['#efc779','#b68b59','#fff0c0','#a16b4e','#497f82'],
 ['#c6b2bd','#897682','#f5d8bd','#8e737d','#467984']
];
function seedRandom(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
function extensionPoints({tip,near},length){
 const dx=tip[0]-near[0],dy=tip[1]-near[1],n=Math.hypot(dx,dy)||1;
 return [tip,[tip[0]+length*dx/n,tip[1]+length*dy/n]];
}
function segDist(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l));return Math.hypot(a[0]+dx*t-p[0],a[1]+dy*t-p[1])}
function buildCity(city,network){
 // Footprint slivers squeezed against the tunnel ramps (left over after clipping the OSM
 // export to the road reserve) would stand on the retaining walls: leave them out.
 const ramps=network.lanes.filter(l=>l.ramp);
 city.buildings=city.buildings.filter(([ring])=>!ring.some(p=>ramps.some(l=>l.shape.some((q,i)=>i&&segDist(p,l.shape[i-1],q)<l.width/2+4))));
 const mask=document.createElement('canvas');mask.width=930;mask.height=770;
 const g=mask.getContext('2d',{willReadFrequently:true});g.translate(465,385);
 for(const ring of city.water)fill(g,ring,'black');
 for(const [ring] of city.buildings){fill(g,ring,'black');line(g,ring,'black',5)}
 for(const j of network.junctions)fill(g,j,'black');
 for(const l of network.lanes)if(!l.tunnel)line(g,l.shape,'black',l.width+(l.ramp?11:7));
 for(const e of network.extensions)line(g,extensionPoints(e,225),'black',e.width+5);
 for(const [,pts] of city.streets)line(g,pts,'black',5);
 circ(g,0,0,41,'black');
 const pixels=g.getImageData(0,0,930,770).data,random=seedRandom(350),trees=[];
 for(let y=-360;y<360;y+=12)for(let x=-440;x<440;x+=14){
   const px=x+random()*10,py=y+random()*9;
   if(random()>.48||pixels[(Math.floor(py+385)*930+Math.floor(px+465))*4+3])continue;
   trees.push({x:px,y:py,r:1.5+random()*1.3,tone:random(),palm:random()<.18});
 }
 city.trees=trees;
}
// Overhead map in the realistic palette: river, lawns, rooftops and tree crowns as seen from above.
// Generated textures (PAVE, loaded by map.js) are used where present.
function drawRiver(g){
 const water=typeof paving==='function'?paving(g,'water','#2c5a5d',40):'#2c5a5d';
 for(const ring of district.water){fill(g,ring,water);line(g,ring,'#6f6a5e',1.6)}
}
function drawCity(g,city,bounds,scale){
 const tex=(k,c,m)=>typeof paving==='function'?paving(g,k,c,m):c;
 const grass=tex('grass','#5f7a43',6),asphalt=tex('asphalt','#55595a',7),roof=tex('concrete','#a19b8f',14);
 for(const ring of city.green)fill(g,ring,grass);
 for(const [kind,pts] of city.streets)line(g,pts,kind==='path'?'#b4ad9f':asphalt,kind==='major'?6:3);
 for(const [ring] of city.buildings){
  g.save();g.translate(2.2,-3.2);g.globalAlpha=.45;fill(g,ring,'#1d2124');g.restore();
  fill(g,ring,roof);line(g,ring,'#6d685f',.5);
 }
 for(const tree of city.trees){circ(g,tree.x+1,tree.y-1.4,tree.r*1.05,'rgba(20,24,20,.35)');circ(g,tree.x,tree.y,tree.r,tree.tone>.5?'#3d5a35':'#4e6a3a')}
}

// SUMO places the tunnel portals only ~1.3-1.6 m below grade (and the mid-tunnel at -5 m),
// which is shallower than a bus is tall. The renderer keeps SUMO's z profile but applies
// one monotone vertical mapping to roads, walls and vehicles alike, so the portal clears
// traffic and the covered section reads as a tunnel. See docs/hekawy/review.md.
const TUNNEL_DEPTH=6.8, TUNNEL_PORTAL_Z=1.27, TUNNEL_CEILING=-.85;
function renderDepth(z){
 const s=Math.max(0,Math.min(1,-(z||0)/TUNNEL_PORTAL_Z));
 return -TUNNEL_DEPTH*s*s*(3-2*s);
}
// Stable vehicle look from the SUMO ID: the same ID always maps to the same kind and colour.
function idHash(id){let n=2166136261;for(const c of id)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n}
const VEHICLE_KINDS={car:'سيارة ملاكي',taxi:'تاكسي',minibus:'ميكروباص',bus:'أتوبيس',pickup:'نص نقل'};
function vehicleKind(id,type){
 if(/bus/i.test(type))return 'bus';
 if(/truck/i.test(type))return 'pickup';
 const r=idHash(id)%100;
 return r<22?'taxi':r<34?'minibus':r<40?'pickup':'car';
}
const carPaints=['#f2f2ee','#f2f2ee','#c9cdcf','#c9cdcf','#9ea4a7','#2a2e31','#565d62','#7c2025','#25416b','#e7e2d4','#b5ae9f','#3e5646'];
function vehicleColor(id,kind){
 if(kind==='taxi')return '#f4f1e8';
 if(kind==='minibus')return ['#f2efe6','#e9e4d6','#dfe7ea'][idHash(id)%3];
 if(kind==='bus')return '#f0ebde';
 if(kind==='pickup')return ['#e4ddc9','#6d7f86','#b6533f','#f1ede2'][idHash(id+'p')%4];
 return carPaints[(idHash(id)>>>3)%carPaints.length];
}
const lampState=c=>({G:'green',g:'green',y:'amber',Y:'amber',u:'redamber',r:'red',s:'red',o:'off',O:'off'})[c]||'off';
const lampLabel={green:'أخضر',amber:'أصفر',redamber:'أحمر وأصفر',red:'أحمر',off:'مطفأة'};
