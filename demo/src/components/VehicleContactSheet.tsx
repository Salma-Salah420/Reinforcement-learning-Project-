import {Suspense, useMemo, useEffect} from 'react';
import {Canvas} from '@react-three/fiber';
import {Html} from '@react-three/drei';
import {useVehicleAssets, normalizedVehicle, vehicleCatalog} from '../scenes/VehicleAssets';
import {VehicleLighting} from './VehicleLibrary';
function Sheet({page}:{page:number}) {
  const assets=useVehicleAssets();
  const models=useMemo(()=>assets.slice(page*6,page*6+6).map((a,i)=>normalizedVehicle(a,vehicleCatalog[page*6+i].id)),[assets,page]);
  useEffect(()=>()=>models.forEach(m=>m.parts.forEach(p=>p.geometry.dispose())),[models]);
  return <group>{models.map((m,i)=><group key={i} position={[(i%3-1)*8,0,(Math.floor(i/3)-.5)*10]}>
    <group rotation-y={.55} scale={5}>{m.parts.map((p,j)=><mesh key={j} geometry={p.geometry} material={p.material} dispose={null}/>)}</group>
    <Html position={[0,0,3.7]} center><div style={{whiteSpace:'nowrap',color:'#e0e8ec',fontSize:13}}>{vehicleCatalog[page*6+i].id}</div></Html>
  </group>)}</group>;
}
export default function VehicleContactSheet(){const page=Math.max(0,Math.min(5,Number(new URLSearchParams(location.search).get('fleet-sheet'))||0));return <main style={{height:'100vh',padding:0,background:'#142331'}}><header style={{position:'absolute',zIndex:2,padding:20}}>Fleet inspection · {page+1}/6 · Camera faces the front (+Z) <nav style={{display:'flex',gap:20}}>{[0,1,2,3,4,5].map(n=><a key={n} href={`?fleet-sheet=${n}`}>Page {n+1}</a>)}<a href="/">Dashboard</a></nav></header><Canvas dpr={1} camera={{position:[0,19,22],fov:58}}><color attach="background" args={['#142331']}/><ambientLight intensity={1}/><directionalLight position={[4,15,10]} intensity={3}/><VehicleLighting/><Suspense fallback={null}><Sheet page={page}/></Suspense></Canvas></main>;}
