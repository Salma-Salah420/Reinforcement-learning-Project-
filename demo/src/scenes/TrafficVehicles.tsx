import {memo, useMemo, useRef, useEffect} from 'react';
import {useFrame, useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {traffic} from '../traffic';
import {MAX_VEHICLES} from '../traffic/engine';
import {useVehicleAssets, normalizedVehicle, vehicleCatalog, fleetIndex} from './VehicleAssets';

function fadeMaterial(source: THREE.Material) {
  const material = source.clone();
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float vehicleOpacity; varying float vVehicleOpacity;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvVehicleOpacity=vehicleOpacity;');
    shader.fragmentShader = 'varying float vVehicleOpacity;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(vVehicleOpacity < fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)) discard;');
  };
  material.customProgramCacheKey = () => 'imported-vehicle-fade-v1';
  return material;
}
export default memo(function TrafficVehicles() {
  const assets = useVehicleAssets();
  const {gl} = useThree();
  const refs = useRef<(THREE.InstancedMesh | null)[][]>([]);
  const models = useMemo(() => assets.map((asset, i) => {
    const model = normalizedVehicle(asset, vehicleCatalog[i].id);
    return {...model, parts: model.parts.map(part => {
      part.geometry.setAttribute('vehicleOpacity', new THREE.InstancedBufferAttribute(new Float32Array(MAX_VEHICLES), 1));
      return {...part, material: Array.isArray(part.material) ? part.material.map(fadeMaterial) : fadeMaterial(part.material)};
    })};
  }), [assets]);
  const counts = useMemo(() => new Uint16Array(models.length), [models.length]);
  const scratch = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    gl.domElement.dataset.vehicleAssets = String(models.length);
    return () => {for (const m of models) for (const p of m.parts) {p.geometry.dispose(); (Array.isArray(p.material) ? p.material : [p.material]).forEach(mat => mat.dispose());}};
  }, [models, gl]);
  useFrame(() => {
    counts.fill(0);
    for (const vehicle of traffic.vehicles) {
      const index = fleetIndex(vehicle.id, vehicle.length), model = models[index], n = counts[index]++;
      const scale = Math.min(vehicle.length, (vehicle.width ?? 2.32) / model.width);
      scratch.position.set(vehicle.pose.x, .17, vehicle.pose.z);
      scratch.rotation.set(0, vehicle.pose.angle, 0); scratch.scale.setScalar(scale); scratch.updateMatrix();
      model.parts.forEach((part, p) => {
        refs.current[index]?.[p]?.setMatrixAt(n, scratch.matrix);
        part.geometry.attributes.vehicleOpacity.setX(n, vehicle.opacity);
      });
    }
    models.forEach((model, i) => model.parts.forEach((part, p) => {
      const mesh = refs.current[i]?.[p]; if (!mesh) return;
      mesh.count = counts[i];
      mesh.visible = counts[i] > 0;
      if (!mesh.visible) return;
      mesh.instanceMatrix.needsUpdate = true;
      part.geometry.attributes.vehicleOpacity.needsUpdate = true;
    }));
  });
  return <group>{models.map((m, i) => <group key={vehicleCatalog[i].id}>{m.parts.map((p, n) =>
    <instancedMesh key={n} ref={mesh => {refs.current[i] ??= []; refs.current[i][n] = mesh;}}
      args={[p.geometry, p.material, MAX_VEHICLES]} frustumCulled={false} dispose={null}/>
  )}</group>)}</group>;
});
