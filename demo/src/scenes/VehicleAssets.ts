import * as THREE from 'three';
import {useLoader} from '@react-three/fiber';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import catalog from '../data/vehicle-catalog.json';

export const vehicleCatalog = catalog;
const forwardCorrections: Record<string, number> = {
  'bmw-e39': Math.PI,
  'mercedes-benz-c180': Math.PI,
  'skoda-superb': Math.PI,
  'suzuki-carry': Math.PI / 4,
};
const correctedAssets = new Set(['fiat-tipo','suzuki-carry','nissan-march','renault-fluence','fiat-uno','mercedes-benz-c180']);
const busIndex = catalog.findIndex(c => c.category === 'bus');
const carryIndex = catalog.findIndex(c => c.id === 'suzuki-carry');
const carIndices = catalog.flatMap((c, index) => c.category !== 'bus' && index !== carryIndex ? [index] : []);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const trafficUrls = catalog.map(c => `/models/traffic/${c.file}`);
export function useDisplayVehicle(index: number) {
  const car = catalog[index];
  return useLoader(loader, correctedAssets.has(car.id) ? trafficUrls[index] : `/models/vehicles/${car.file}`);
}
export function useVehicleAssets() {
  return useLoader(loader, trafficUrls);
}
export function normalizedVehicle(gltf: GLTF, id: string) {
  const root = gltf.scene.clone(true);
  const lines: THREE.Object3D[] = [];
  root.traverse(object => {if (object instanceof THREE.Line || object instanceof THREE.Points) lines.push(object);});
  lines.forEach(object => object.removeFromParent());
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true), size = box.getSize(new THREE.Vector3());
  const wrapper = new THREE.Group();
  wrapper.add(root);
  wrapper.rotation.y = (size.x > size.z ? Math.PI / 2 : 0) + (forwardCorrections[id] ?? 0);
  wrapper.updateMatrixWorld(true);
  box.setFromObject(wrapper, true); box.getSize(size);
  const center = box.getCenter(new THREE.Vector3());
  const scale = 1 / size.z;
  const transform = new THREE.Matrix4().makeScale(scale, scale, scale)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));
  const parts: {geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]}[] = [];
  wrapper.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(transform, object.matrixWorld));
    parts.push({geometry, material: object.material});
  });
  return {parts, width: size.x / size.z, height: size.y / size.z};
}
export function fleetIndex(id: number, length: number) {
  if (length > 7) return busIndex;
  if (length > 5) return carryIndex;
  return carIndices[id % carIndices.length];
}
