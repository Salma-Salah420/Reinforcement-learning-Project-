import {memo,useEffect,useMemo,useRef} from 'react';
import * as THREE from 'three';
import {network} from '../data/network';

export function surfaceTexture(kind:'asphalt'|'paving'|'grass'|'ground'|'paint'){
 const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d')!;
 ctx.fillStyle=kind==='ground'?'#b9b2a2':kind==='paint'?'#d7d2be':kind==='asphalt'?'#777975':kind==='paving'?'#b4b0a2':'#728552';ctx.fillRect(0,0,256,256);
 let seed=19;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<14000;i++){ctx.fillStyle=`rgba(${random()>.5?'255,248,226':'34,39,28'},${random()*.13})`;ctx.fillRect(random()*256,random()*256,1+random()*2,1+random()*2);}
 if(kind==='paving'){ctx.strokeStyle='rgba(75,76,67,.2)';ctx.lineWidth=1;for(let y=0;y<256;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(256,y);ctx.stroke();for(let x=(y%64?32:0);x<256;x+=64){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+32);ctx.stroke();}}}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(kind==='asphalt'?1/9:1/5,kind==='asphalt'?1/9:1/5);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
export function facadeTexture(style=0){
 const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d')!;
 ctx.fillStyle=['#c9bda3','#d2c9b7','#aba698','#b5afa0'][style%4];ctx.fillRect(0,0,512,256);
 for(let floor=0;floor<2;floor++){const y=floor*128;ctx.fillStyle='#847f72';ctx.fillRect(0,y+119,512,7);ctx.fillStyle='#e2d9c4';ctx.fillRect(0,y+123,512,5);
  for(let col=0;col<4;col++){const x=col*128;ctx.fillStyle='#716f65';ctx.fillRect(x+19,y+19,90,87);ctx.fillStyle=col%3===0?'#737f7c':'#394c50';ctx.fillRect(x+23,y+22,82,74);ctx.fillStyle='#a5aaa0';ctx.fillRect(x+62,y+22,3,73);ctx.fillStyle='rgba(226,224,197,.25)';ctx.fillRect(x+26,y+25,32,55);
   if(style!==2){ctx.fillStyle='#6f746c';ctx.fillRect(x+12,y+87,104,24);ctx.fillStyle='#d0c8b3';ctx.fillRect(x+8,y+102,112,9);ctx.fillStyle='#4d5753';for(let k=0;k<7;k++)ctx.fillRect(x+18+k*14,y+88,2,16);}
   if((col+floor+style)%3===0){ctx.fillStyle='#ddd8c9';ctx.fillRect(x+89,y+62,24,19);ctx.strokeStyle='#6b736e';for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(x+92,y+65+k*4);ctx.lineTo(x+110,y+65+k*4);ctx.stroke();}}
  }
 }
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1/15,1/6.6);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
type Detail={p:[number,number,number];s:[number,number,number];a:number;color:string};
function Boxes({items}:{items:Detail[]}){
 const ref=useRef<THREE.InstancedMesh>(null);
 useEffect(()=>{const mesh=ref.current;if(!mesh)return;const o=new THREE.Object3D(),c=new THREE.Color();items.forEach((d,i)=>{o.position.set(...d.p);o.scale.set(...d.s);o.rotation.y=d.a;o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,c.set(d.color));});mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();},[items]);
 return <instancedMesh ref={ref} args={[undefined,undefined,items.length]} castShadow receiveShadow><boxGeometry/><meshStandardMaterial roughness={.85}/></instancedMesh>;
}
export default memo(function UrbanDetails(){
 const details=useMemo(()=>{const out:Detail[]=[];const add=(p:Detail['p'],s:Detail['s'],a:number,color:string)=>out.push({p,s,a,color});
  network.buildings.forEach((b,bi)=>{
   const [cx,cz]=b.roofPoint;
   const [west,north,east,south]=network.bounds;
   const hotel=b.id==='98248194'||b.id==='773665824';
   if(hotel){
    const angle=.19;
    add([cx,b.height+2.25,cz],[7.3,4.50,9.4],angle,'#c1bbac');
    for(let rail=-4.3;rail<4.6;rail+=.44)add([cx+3.62+Math.sin(angle)*rail,b.height+2.32,cz+Math.cos(angle)*rail],[.21,4.67,.105],angle,'#e1d8c4');
    add([cx,b.height+4.68,cz],[7.76,.36,9.8],angle,'#a7a494');
   }else if(bi%4!==0){
    const width=bi%3===1?2.15:3.10, h=bi%5===0?2.18:1.18;
    add([cx,b.height+h/2,cz],[width,h,2.50],0,bi%4===1?'#a8a093':'#baa990');
    if(bi%3===0)add([cx+.57,b.height+h+.37,cz-.28],[.84,.68,1.24],0,'#747d79');
    if(bi%5===0)add([cx-1.3,b.height+.48,cz+1.1],[.78,.81,1.19],0,'#8b9895');
   }
   for(let i=1;i<b.points.length;i++){
    const [ax,az]=b.points[i-1],[bx,bz]=b.points[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);if(len<3)continue;
    const mx=(ax+bx)/2,mz=(az+bz)/2,a=Math.atan2(dx,dz);
    add([mx,b.height+.42,mz],[.32,.85,len],a,'#b9af9c');
    const studyCut=[west,east].some(x=>Math.abs(ax-x)<.025&&Math.abs(bx-x)<.025)||
      [north,south].some(z=>Math.abs(az-z)<.025&&Math.abs(bz-z)<.025);
    if(studyCut) continue;
    if(hotel){
     const sign=Math.sign((mx-cx)*dz-(mz-cz)*dx)||1;
     const nx=sign*dz/len,nz=-sign*dx/len;
     const slab='#ded5c3',rail='#cfc4ad';
     if(len>=16){
      const bays=Math.max(2,Math.round(len/3.45)),bay=len/bays;
      add([mx+nx*.035,b.height-1.42,mz+nz*.035],[.13,2.85,len-.3],a,'#454f55');
      for(let floor=3;floor<25;floor++){
       const y=floor*b.height/25;
       add([mx+nx*.59,y,mz+nz*.59],[1.27,.22,len+.11],a,slab);
       add([mx+nx*1.15,y+.49,mz+nz*1.15],[.16,.72,len-.10],a,rail);
       for(let n=0;n<bays;n++){
        const offset=(n+.5)*bay/len;
        const x=ax+dx*offset,z=az+dz*offset;
        const glazing=(floor+n*3+bi)%7===0?'#647271':(floor+n+bi)%4===0?'#514f49':'#34454b';
        add([x+nx*.071,y+1.51,z+nz*.071],[.16,2.35,bay-.39],a,glazing);
        if(n+1<bays) add([x+dx*bay/(2*len)+nx*.82,y+1.55,z+dz*bay/(2*len)+nz*.82],[.47,2.77,.18],a,'#d1c9b8');
       }
      }
      for(let bayNo=0;bayNo<bays;bayNo++){
       const offset=(bayNo+.5)/bays,x=ax+dx*offset,z=az+dz*offset;
       add([x+nx*.062,3.05,z+nz*.062],[.135,4.8,bay-.47],a,'#425353');
      }
      add([mx+nx*.63,5.82,mz+nz*.63],[1.35,.37,len+.4],a,'#c9b99f');
     }else{
      // The short return walls are mostly limestone, with deep vertical ribs.
      for(let d=.7;d<len;d+=2.3){
       const x=ax+dx*d/len,z=az+dz*d/len;
       add([x+nx*.19,b.height*.51,z+nz*.19],[.49,b.height*.98,.16],a,'#e2d9c6');
      }
     }
    }

    // Balcony slabs remain on the mapped footprint edge; dimensions are illustrative.
    if(!b.tags['building:part']&&Math.hypot(mx,mz)<145&&len>7&&(mx-cx)*mx+(mz-cz)*mz<0){
     const nx=(mx-cx)/Math.max(.01,Math.hypot(mx-cx,mz-cz)),nz=(mz-cz)/Math.max(.01,Math.hypot(mx-cx,mz-cz));
     for(let y=3.3;y<b.height-2;y+=3.3)for(let j=2;j<len-2;j+=5){const x=ax+dx*j/len+nx*.45,z=az+dz*j/len+nz*.45;add([x,y,z],[.85,.18,2.8],a,'#c5bba6');if((j+bi)%3<1)add([x,y+.55,z],[.9,.7,.7],a,'#b2b5a9');}
    }
   }
  });return out;
 },[]);
 const sign=useMemo(()=>{const c=document.createElement('canvas');c.width=1024;c.height=128;const x=c.getContext('2d')!;x.fillStyle='#ddd7c4';x.fillRect(0,0,1024,128);x.fillStyle='#655447';x.font='600 74px Arial';x.textAlign='center';x.fillText('SHERATON CAIRO',512,91);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;},[]);
 useEffect(()=>()=>sign.dispose(),[sign]);
 return <><Boxes items={details}/><mesh position={[29.9,6.65,49.12]} rotation-y={Math.PI+.18}><planeGeometry args={[14.4,1.8]}/><meshStandardMaterial map={sign} side={THREE.DoubleSide} roughness={.8}/></mesh></>;
});
