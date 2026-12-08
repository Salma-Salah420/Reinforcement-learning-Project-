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
function buildCity(city,network){
 const mask=document.createElement('canvas');mask.width=930;mask.height=770;
 const g=mask.getContext('2d',{willReadFrequently:true});g.translate(465,385);
 for(const ring of city.water)fill(g,ring,'black');
 for(const [ring] of city.buildings){fill(g,ring,'black');line(g,ring,'black',5)}
 for(const j of network.junctions)fill(g,j,'black');
 for(const l of network.lanes)if(!l.tunnel)line(g,l.shape,'black',l.width+5);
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
function drawRiver(g){
 for(const ring of district.water){
  fill(g,ring,'#74bcbc');line(g,ring,'#bdc9a3',2.1);
  g.save();path(g,ring,true);g.clip();g.lineCap='round';
  for(let y=-380;y<385;y+=6)for(let x=30+(Math.abs(y*7)%22);x<465;x+=19)
    line(g,[[x,y],[x+2.5,y+.32],[x+5,y+.2]],'#a4d5c7',.35);
  g.restore();
 }
}
function drawCity(g,city,bounds,scale){
 for(const ring of city.green)fill(g,ring,'#a4bd82');
 for(const [kind,pts] of city.streets)line(g,pts,kind==='path'?'#d8c49b':'#ada69b',kind==='major'?6:3);
 for(const [ring,x,y,area] of city.buildings){
  g.save();g.translate(1.6,-2.6);fill(g,ring,'#ad9e84');g.restore();
  fill(g,ring,buildingStyles[Math.abs(Math.round(x+y))%5][0]);line(g,ring,'#b3997e',.55);
 }
 for(const tree of city.trees)circ(g,tree.x,tree.y,tree.r,tree.tone>.5?'#739b72':'#8da56b');
}
