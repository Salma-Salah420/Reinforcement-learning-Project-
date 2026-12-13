// حكاوي الميدان: the 3D world of Galaa Square. SUMO is the source of truth for every road,
// lane, junction, tunnel and signal. Scene models are built in, with optional local packs.
import * as THREE from 'three';
import {OrbitControls} from './vendor/jsm/controls/OrbitControls.js';
import {edgeUniforms, addBoundaryFog} from './edge.js';
import {buildRoads} from './roads.js';
import {loadVehicles, Traffic} from './traffic.js';
import {builtInVehicles, builtInBuildings, builtInTrees} from './built-in-models.js';
import {loadCity, placeBuildings, placeTrees} from './city.js';
import {createDashboard} from './dashboard.js';

const $ = id => document.getElementById(id);
const panel = $('signalList') ? createDashboard(dashboard, $('signalList')) : null;
const sceneTools = document.querySelectorAll('[data-scene-tools]');
const speedInput = $('speed');
const scenarioInput = $('liveScenario');
const experimentSelect = $('liveExperiment');
const experimentButtons = [...document.querySelectorAll('[data-experiment]')];
let changingExperiment=false;
async function switchExperiment(id) {
  if(changingExperiment)return;
  changingExperiment=true;
  const controls=experimentSelect ? [experimentSelect] : experimentButtons;
  controls.forEach(control=>control.disabled=true);
  try{
    await sendCommand('/experiment/'+id);
  }catch(error){connectionStatus(error.message)}
  finally{
    changingExperiment=false;
    controls.forEach(control=>control.disabled=false);
  }
}
for(const button of experimentButtons)button.onclick=()=>switchExperiment(button.dataset.experiment);
if(experimentSelect)experimentSelect.onchange=()=>switchExperiment(experimentSelect.value);
let showSceneTools = false;
let speedEditing = false;
let pendingScenario = false;
const status = (t) => { $('loading').querySelector('span').textContent = t; };
const json = url => fetch(url, {cache: 'no-store'}).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
const image = url => new Promise(res => new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => res(null)));

// ---------- Renderer, sky, light ----------
const canvas = $('world');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true, logarithmicDepthBuffer: true});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const HORIZON = new THREE.Color('#0c1824');
scene.background = skyTexture();
scene.fog = new THREE.Fog(HORIZON, 520, 1100);
scene.add(new THREE.HemisphereLight(0xdcecff, 0x5a5246, 1.35));
const sun = new THREE.DirectionalLight(0xffe6c8, 2.6);
sun.position.set(-180, 220, 120); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, {left: -330, right: 330, top: 330, bottom: -330, near: 20, far: 800});
sun.shadow.bias = -.0005; sun.shadow.normalBias = .4;
scene.add(sun, sun.target);

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#0a1420'); grd.addColorStop(.45, '#163248'); grd.addColorStop(.62, '#3b6a86'); grd.addColorStop(.7, '#0c1824'); grd.addColorStop(1, '#071018');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

const camera = new THREE.PerspectiveCamera(42, 1, .5, 2400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = .08;
controls.maxPolarAngle = Math.PI * .47; controls.minDistance = 12; controls.maxDistance = 900;
const VIEWS = {
  orbit: {pos: [-230, 210, 250], target: [10, 0, -10]},
  top: {pos: [0, 640, 0.01], target: [0, 0, 0]},
};
function view(name) {
  const v = VIEWS[name];
  camera.position.set(...v.pos); controls.target.set(...v.target); controls.update();
  follow = null; setMode(name);
}
let follow = null; // id of the vehicle the camera rides behind
let cameraMode = 'orbit';
function setMode(name) {
  cameraMode = name;
  for (const button of document.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === name));
  }
  $('next').hidden = name !== 'follow';
}

// ---------- Build ----------
let traffic = null, state = null, cityGroup = null;
async function build() {
  status('بنقرا شبكة SUMO…');
  const [net, surf, district] = await Promise.all([json('/geometry'), json('/world-geometry'), json('/city.json').catch(() => null)]);
  addBoundaryFog(scene, net);
  panel?.setNetwork(net);
  status('بنجهّز الطرق…');
  const textures = {};
  const manifest = await json('/assets/manifest.json').catch(() => null);
  const mats = manifest?.runtime?.materials || {};
  await Promise.all(['asphalt', 'sidewalk', 'grass', 'paving', 'water'].map(async k => { if (mats[k]) textures[k] = await image(mats[k]); }));
  const water = district?.water || [];
  const roads = buildRoads(scene, net, surf, water, textures, renderer);

  // One colour atlas is shared by the car pack and the city pack.
  const packs = surf.modelPacks;
  const atlas = packs.atlas ? await image('/world/models/textures/color_1024x1024.jpg') : null;
  if (surf.requireOriginalArt && !atlas) throw new Error('تعذّر تحميل خامات عرض علي.');
  if (atlas) atlas.anisotropy = 8;
  status('بنحمّل العربيات…');
  const vehicleProgress = e => e.total && status(`بنحمّل العربيات… ${Math.round(100 * e.loaded / e.total)}%`);
  const vehicles = packs.cars ? await loadVehicles('/world/models/cars/cars.fbx', atlas, vehicleProgress,
    {requireOriginal: surf.requireOriginalArt}).catch(error => {
    if (surf.requireOriginalArt) throw error;
    console.warn("Vehicle pack unavailable:", error);
    return builtInVehicles();
  }) : builtInVehicles();
  traffic = new Traffic(scene, vehicles, net);

  status('بنحمّل المباني…');
  let city;
  if (packs.city) {
    try {
      city = await loadCity('/world/models/city/city.fbx', atlas, e => e.total && status(`بنحمّل المباني… ${Math.round(100 * e.loaded / e.total)}%`));
    } catch (error) {
      if (surf.requireOriginalArt) throw error;
      console.warn('City pack unavailable:', error);
    }
  }
  if (surf.requireOriginalArt && (!city?.buildings.length || !city.trees.length)) {
    throw new Error('تعذّر تحميل مباني وشجر عرض علي.');
  }
  const protos = city?.buildings.length ? city.buildings : builtInBuildings();
  const trees = city?.trees.length ? city.trees : builtInTrees();
  status('بنوزّع المباني على البلوكات…');
  cityGroup = placeBuildings(scene, net, surf, roads.keepout, water, protos);
  const treeGroup = placeTrees(scene, net, surf, roads.treeLines, cityGroup.userData.grid, trees);
  if (treeGroup) cityGroup.add(treeGroup);
  cityGroup.visible = $('buildings').checked;
  console.log('WORLD buildings', cityGroup.userData.count, 'models', protos.length, 'trees', treeGroup?.userData.count);
  view('orbit');
  $('loading').hidden = true;
  window.WORLD_READY = true;
}

// ---------- Live state ----------
function connectionStatus(message) {
  $('live').textContent = message || (state?.paused ? '' : 'مباشر');
  if (panel) $('live').hidden = !message;
}

async function poll() {
  try {
    const s = await json('/state');
    if (!speedEditing) {
      speedInput.value = String(s.speed);
      $('speedValue').textContent = speedInput.value + '×';
    }
    if (!pendingScenario) scenarioInput.value = s.scenario;
    if(!changingExperiment){
      if(experimentSelect)experimentSelect.value=String(s.experiment);
      for(const b of experimentButtons){
        const active=String(s.experiment)===b.dataset.experiment;
        if (b.getAttribute('aria-pressed')!==String(active)) b.setAttribute('aria-pressed',String(active));
      }
    }

    if (s.loading) {
      state = {...s, cars: [], lightString: ''};
      $('clock').textContent = '--:--';
      $('active').textContent = $('arrived').textContent = '—';
      $('play').disabled = true;
      connectionStatus('جاري تحميل سيناريو المرور…');
    } else if (s.error) {
      $('play').disabled = true;
      connectionStatus('المحاكاة وقفت: ' + s.error);
    } else {
      state = s;
      const t = Math.floor(s.time);
      $('clock').textContent = [Math.floor(t / 60), t % 60].map(n => String(n).padStart(2, '0')).join(':');
      $('active').textContent = s.active;
      $('arrived').textContent = s.arrived;
      $('play').disabled = false;
      $('play').textContent = s.paused ? 'تشغيل' : 'إيقاف مؤقت';
      connectionStatus('');
    }
    if (!s.error) panel?.update(s);
  } catch {
    connectionStatus('مفيش اتصال بالسيرفر');
  }
  setTimeout(poll, 100);
}

// ---------- Controls ----------
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => {
  if (b.dataset.view === 'follow') { follow = pickCar(); setMode('follow'); } else view(b.dataset.view);
};
$('next').onclick = () => { follow = pickCar(true); setMode('follow'); };
$('play').onclick = () => fetch(state?.paused ? '/play' : '/pause', {method: 'POST'});
async function sendCommand(path) {
  const response = await fetch(path, {method: 'POST'});
  if (!response.ok) throw new Error('تعذّر تغيير إعدادات المحاكاة.');
}
speedInput.oninput = () => {
  speedEditing = true;
  $('speedValue').textContent = speedInput.value + '×';
};
speedInput.onchange = async () => {
  try {
    await sendCommand('/speed/' + speedInput.value);
  } catch (error) {
    connectionStatus(error.message);
  } finally {
    speedEditing = false;
  }
};
scenarioInput.onchange = async () => {
  pendingScenario = true;
  scenarioInput.disabled = true;
  try {
    await sendCommand('/scenario/' + scenarioInput.value);
  } catch (error) {
    connectionStatus(error.message);
  } finally {
    pendingScenario = false;
    scenarioInput.disabled = false;
  }
};
$('buildings').onchange = e => { if (cityGroup) cityGroup.visible = e.target.checked; };
if (panel) {
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('map').requestFullscreen();
  $('reset').onclick = () => view('orbit');
  const zoom = factor => {
    const offset = camera.position.clone().sub(controls.target);
    if (cameraMode === 'follow') return;
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(offset);
    controls.update();
  };
  $('plus').onclick = () => zoom(.8);
  $('minus').onclick = () => zoom(1.25);
}
function pickCar(other) {
  const ids = [...(traffic?.poses.keys() || [])];
  if (!ids.length) return null;
  const pool = ids.filter(id => id !== follow);
  return (other ? pool : ids)[Math.floor(Math.random() * (other ? pool : ids).length)] || ids[0];
}

// ---------- Frame loop ----------
const clock = new THREE.Clock();
const eye = new THREE.Vector3(), look = new THREE.Vector3();
function frame(now) {
  edgeUniforms.uTime.value = clock.getElapsedTime();
  if (traffic && state) traffic.update(state, now);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.floor(W * renderer.getPixelRatio()) || canvas.height !== Math.floor(H * renderer.getPixelRatio())) {
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  if (cameraMode === 'follow' && !traffic?.poses.has(follow)) follow = pickCar();
  const pose = follow && traffic?.poses.get(follow);
  if (pose) {
    const fx = Math.sin(pose.ang), fy = Math.cos(pose.ang);
    eye.set(pose.x - fx * (pose.len + 9), pose.h + 4.5, -(pose.y - fy * (pose.len + 9)));
    look.set(pose.x + fx * 14, pose.h + 1, -(pose.y + fy * 14));
    camera.position.lerp(eye, .12); controls.target.lerp(look, .2); camera.lookAt(controls.target);
    $('rideInfo').hidden = !showSceneTools; $('rideInfo').textContent = follow;
  } else { $('rideInfo').hidden = true; controls.update(); }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

build().catch(err => { console.error(err); status('حصلت مشكلة: ' + err.message); });
poll();
requestAnimationFrame(frame);
window.WORLD = {camera, controls, scene, get traffic() { return traffic; }};
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') view('orbit');
  if (event.key !== '5' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable]')) return;
  showSceneTools = !showSceneTools;
  for (const group of sceneTools) group.hidden = !showSceneTools;
});
