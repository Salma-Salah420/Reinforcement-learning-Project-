import {useMemo, useEffect} from 'react';
import * as THREE from 'three';
import {Line} from '@react-three/drei';
import {network, type Road} from '../data/network';
import {pointAlong} from '../model';
function Ramp({road}: {road:Road}) {
  const resources = useMemo(() => {
    const start = road.points[0], end = road.points.at(-1)!;
    const portalAtEnd = Math.hypot(...end) < Math.hypot(...start);
    const count = Math.ceil(road.length/3);
    const samples = Array.from({length:count+1},(_,i) => {
      const p=pointAlong(road.points,road.length*i/count), f=portalAtEnd?i/count:1-i/count;
      return {...p,y:.1-5.5*f*f*(3-2*f)};
    });
    const strip = (side:number, wall:boolean) => {
      const vertices:number[]=[], uvs:number[]=[], indices:number[]=[], colors:number[]=[];
      samples.forEach((p,i) => {
        const rightX=Math.cos(p.angle),rightZ=-Math.sin(p.angle);
        for (let j=0;j<2;j++) {
          const offset=wall?side*(road.width/2+.06):(j?1:-1)*road.width/2;
          const height=wall&&j?.3:p.y;
          vertices.push(p.x+rightX*offset,height,p.z+rightZ*offset); uvs.push(offset,i*3);
          const shade=THREE.MathUtils.lerp(.30,1,THREE.MathUtils.smoothstep(height,-5.5,.42));
          colors.push(shade,shade,shade);

        }
        if(i<count){const n=i*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}
      });
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
    };
    return {samples,geometries:[strip(0,false),strip(-1,true),strip(1,true)],portal:samples[portalAtEnd?count:0]};
  },[road]);
  useEffect(()=>()=>resources.geometries.forEach(g=>g.dispose()),[resources]);
  const p=resources.portal;
  return <group>
    <mesh geometry={resources.geometries[0]} receiveShadow><meshStandardMaterial color="#555953" vertexColors roughness={.98} side={THREE.DoubleSide}/></mesh>
    {resources.geometries.slice(1).map((g,i)=><mesh key={i} geometry={g} receiveShadow><meshStandardMaterial color="#b7ad99" vertexColors roughness={.97} side={THREE.DoubleSide}/></mesh>)}
    {[-1,1].map(side=><group key={side}>
      <Line points={resources.samples.map(s=>[s.x+Math.cos(s.angle)*side*(road.width/2+.13),.3,s.z-Math.sin(s.angle)*side*(road.width/2+.13)])} color="#d0c5af" lineWidth={3}/>
      <Line points={resources.samples.map(s=>[s.x+Math.cos(s.angle)*side*(road.width/2-.2),s.y+.04,s.z-Math.sin(s.angle)*side*(road.width/2-.2)])} color="#d5cfae" lineWidth={1}/>
    </group>)}
    <Line points={resources.samples.map(s=>[s.x,s.y+.04,s.z])} color="#ddd6bd" lineWidth={.8} dashed dashSize={3} gapSize={5}/>
    <group position={[p.x,p.y,p.z]} rotation-y={p.angle}>
      <mesh position-y={2.35}><planeGeometry args={[road.width,4.7]}/><meshStandardMaterial color="#0e1418" roughness={1} side={THREE.DoubleSide}/></mesh>
      <mesh position={[0,5.05,0]} receiveShadow><boxGeometry args={[road.width+.5,.7,1.1]}/><meshStandardMaterial color="#c4b9a5" roughness={1}/></mesh>
      {[-1,1].map(side=><mesh key={side} position={[side*(road.width/2-.15),1.5,-.05]}><boxGeometry args={[.12,.25,.18]}/><meshStandardMaterial color="#f8dc98" emissive="#e5b86e" emissiveIntensity={.5}/></mesh>)}
    </group>
  </group>;
}
export default function TunnelRamps(){return <group>{network.roads.filter(r=>r.tags.cutting==='yes').map(r=><Ramp key={r.id} road={r}/>)}</group>;}
