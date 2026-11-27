const inkModels = ['ملاكي كلاسيك','ملاكي صغيرة','ملاكي عائلية','ميكروباص','أتوبيس','تاكسي','نص نقل','ملاكي حديثة'];
const inkLengths=[19,16,21,27,38,20,25,21], inkWidths=[9,8.8,9,11,12,9,10.5,9.3];
const indexOfModel=id=>(Math.floor(id/20)%2)*4+Math.floor(id%20/5);
const spriteKey=id=>'batch'+Math.floor(id/20)+'-'+Math.floor(id%20/5)+'-'+id%5;
function trafficDesign(i){
 if(i===12)return 0;
 if(i===0)return 12;
 if(i===16)return 6;
 if(i===6)return 16;
 return i%80;
}
const images=new Map(),materials=new Map();
function pic(key){
 if(!images.has(key)){const im=new Image();im.src=artworks[key];images.set(key,im)}
 return images.get(key);
}
function material(design,view){
 const key=design+'/'+view;if(materials.has(key))return materials.get(key);
 const model=indexOfModel(design), original=pic((model<4?'turnA':'turnB')+'-'+view+'-'+model%4);
 const top=pic(spriteKey(design));
 if(!original.naturalWidth||!top.naturalWidth)return null;
 const canvas=document.createElement('canvas');canvas.width=original.naturalWidth;canvas.height=original.naturalHeight;
 const c=canvas.getContext('2d');c.drawImage(original,0,0);
 const sample=document.createElement('canvas');sample.width=60;sample.height=36;const t=sample.getContext('2d');t.drawImage(top,0,0,60,36);
 const px=t.getImageData(0,0,60,36).data;let candidates=[];
 for(let i=0;i<px.length;i+=4){const rgb=[px[i],px[i+1],px[i+2]],lo=Math.min(...rgb),hi=Math.max(...rgb);
  if(px[i+3]>240&&hi-lo>34&&lo>23&&hi<245)candidates.push(rgb)
 }
 if(candidates.length&&model!==5){
  const weights=new Map();for(const rgb of candidates){const k=rgb.map(x=>x>>5).join();weights.set(k,(weights.get(k)||0)+1)}
  const winner=[...weights].sort((a,b)=>b[1]-a[1])[0][0];
  candidates=candidates.filter(rgb=>rgb.map(x=>x>>5).join()===winner);
  const target=[0,1,2].map(k=>candidates.reduce((a,r)=>a+r[k],0)/candidates.length);
  const buffer=c.getImageData(0,0,canvas.width,canvas.height),q=buffer.data;
  for(let i=0;i<q.length;i+=4){const [r,g,b]=q.subarray(i,i+3);
   const paint=[g>r*1.13&&b>r*1.1,r>g*1.08&&g>b*1.48,r>g*1.45&&r>b*1.4,b>r*1.15&&g<r*1.2,g>r*1.22&&g>b*1.06,false,r>g*1.45&&r>b*1.4,b>g*1.15&&r>g*1.1][model];
   if(!paint||Math.max(r,g,b)<62)continue;
   const shade=Math.min(1.5,Math.max(.38,(r*.30+g*.56+b*.14)/[136,172,127,105,100,190,155,85][model]));
   for(let j=0;j<3;j++)q[i+j]=target[j]*shade;
  }
  c.putImageData(buffer,0,0);
 }
 materials.set(key,canvas);return canvas;
}
