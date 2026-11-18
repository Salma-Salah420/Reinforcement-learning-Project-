import {Suspense, useEffect, useMemo, useRef, useState} from 'react';
import {Canvas, useThree} from '@react-three/fiber';
import {OrbitControls} from '@react-three/drei';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {PMREMGenerator} from 'three';
import {useDisplayVehicle, normalizedVehicle, vehicleCatalog} from '../scenes/VehicleAssets';

export function VehicleLighting({intensity=.7}: {intensity?: number}) {
  const {gl, scene} = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl), room = new RoomEnvironment();
    const environment = generator.fromScene(room, .04);
    const previous = scene.environment; scene.environment = environment.texture;
    const previousIntensity = scene.environmentIntensity; scene.environmentIntensity = intensity;
    return () => {scene.environment = previous; scene.environmentIntensity = previousIntensity; environment.dispose(); room.dispose(); generator.dispose();};
  }, [gl, scene, intensity]);
  return null;
}
function Preview({index}: {index: number}) {
  const asset = useDisplayVehicle(index);
  const {gl} = useThree();
  const model = useMemo(() => normalizedVehicle(asset, vehicleCatalog[index].id), [asset, index]);
  useEffect(() => {
    gl.domElement.dataset.previewModel = vehicleCatalog[index].id;
    return () => {
      delete gl.domElement.dataset.previewModel;
      model.parts.forEach(p => p.geometry.dispose());
    };
  }, [gl, index, model]);
  return <group scale={5}>{model.parts.map((p,i) => <mesh key={i} geometry={p.geometry} material={p.material} dispose={null}/>)}</group>;
}
export default function VehicleLibrary() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false), [index, setIndex] = useState(0);
  const car = vehicleCatalog[index];
  return <>
    <button className="secondary-button" onClick={() => {setOpen(true); dialog.current?.showModal();}}>3D vehicle library</button>
    <dialog ref={dialog} className="vehicle-dialog" aria-labelledby="vehicle-library-title" onClose={() => setOpen(false)}>
      <header><div><small>{vehicleCatalog.length} 3D MODELS</small><h2 id="vehicle-library-title">Egyptian street fleet</h2></div><button aria-label="Close vehicle library" onClick={() => dialog.current?.close()}>×</button></header>
      <div className="vehicle-library-body">
        <nav aria-label="Vehicle models">{vehicleCatalog.map((c,i) => <button key={c.id} aria-pressed={index===i} onClick={() => setIndex(i)}><b>{c.brand}</b> {c.model}</button>)}</nav>
        <section><div className="vehicle-preview">{open && <Canvas fallback={<p className="scene-loading">WebGL is unavailable on this device.</p>} dpr={[1,1.5]} camera={{position:[5,3.5,6],fov:38}}><color attach="background" args={['#142331']}/><ambientLight intensity={1}/><directionalLight position={[4,8,5]} intensity={3}/><VehicleLighting/><Suspense fallback={null}><Preview index={index}/></Suspense><gridHelper args={[14,14,'#355365','#263b49']}/><OrbitControls target={[0,.85,0]} minDistance={3} maxDistance={18}/></Canvas>}</div>
          <div className="vehicle-caption"><h3>{car.credit.sourceName}</h3><p>Drag to orbit · Scroll to zoom</p><p>Model by <a href={car.credit.authorUrl} target="_blank" rel="noreferrer">{car.credit.author}</a> · <a href={car.credit.sourceUrl} target="_blank" rel="noreferrer">Source</a> · {car.category==='bus'?'Project reconstruction':<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>}</p><small>Selected road vehicles. Some models have adapted materials and repaired wheel placement.</small></div>
        </section>
      </div>
      <footer><a href="/models/CREDITS.md" target="_blank">All model credits</a><span>The MCV C120 is a reconstruction from photos. The <a href="https://3dwarehouse.sketchup.com/model/77093a75-9577-488b-b5e9-a75a50e1a863/Cairo-CTA-bus-line-26" target="_blank" rel="noreferrer">Arch.R.Kee model</a> could not be downloaded.</span></footer>
    </dialog>
  </>;
}
