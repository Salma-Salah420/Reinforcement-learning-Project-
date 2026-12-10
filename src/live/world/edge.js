// The edge of the world. Everything (ground, roads, buildings, water) stays solid inside
// the SUMO network box and for a fixed distance beyond it, then dissolves through a
// flickering glow band. Any material passed to edgeFade() gets the same frontier, so
// roads, blocks and the river all end together.
import * as THREE from 'three';

export const EDGE = {
  extend: 135,       // metres the roads carry on past the SUMO boundary before they are gone
  fadeFrom: 80,      // metres past the boundary where the dissolve starts
  color: new THREE.Color('#5ee7ff'),
};

export const edgeUniforms = {
  uTime: {value: 0},
  uBox: {value: new THREE.Vector4(-180, -200, 180, 200)}, // SUMO convBoundary: minX, minY, maxX, maxY
  uFade: {value: new THREE.Vector2(EDGE.fadeFrom, EDGE.extend)},
  uGlow: {value: EDGE.color},
};

export function setBoundary([x0, y0, x1, y1]) {
  edgeUniforms.uBox.value.set(x0, y0, x1, y1);
}

const header = /* glsl */`
uniform float uTime; uniform vec4 uBox; uniform vec2 uFade; uniform vec3 uGlow;
varying vec3 vEdgeWorld;
float edgeHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float edgeNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(edgeHash(i), edgeHash(i+vec2(1,0)), f.x), mix(edgeHash(i+vec2(0,1)), edgeHash(i+vec2(1,1)), f.x), f.y);
}
`;

// Distance (m) outside the boundary box, in SUMO x/y (three x / -z).
const distance = /* glsl */`
  vec2 sumoXY = vec2(vEdgeWorld.x, -vEdgeWorld.z);
  vec2 outside = max(vec2(uBox.x, uBox.y) - sumoXY, sumoXY - vec2(uBox.z, uBox.w));
  float dOut = length(max(outside, 0.0));
  float fade = smoothstep(uFade.x, uFade.y, dOut);
  // Ragged, slowly drifting frontier instead of a ruler-straight cut.
  float n = edgeNoise(sumoXY * 0.06 + vec2(uTime * 0.04, 0.0)) * 0.55 + edgeNoise(vec2(sumoXY.x * 0.9 + vEdgeWorld.y * 0.6, sumoXY.y * 0.9 - vEdgeWorld.y * 0.45 + uTime * 0.3)) * 0.45;
  float cut = fade * 1.12;
  if (cut > n + 0.02) discard;
  // Glow along the frontier, flickering: fast shimmer plus irregular drop-outs.
  float band = 1.0 - smoothstep(0.0, 0.045, n + 0.02 - cut);
  float flick = 0.55 + 0.45 * sin(uTime * 23.0 + sumoXY.x * 0.07) * sin(uTime * 7.3 + sumoXY.y * 0.05);
  flick *= step(0.18, edgeHash(vec2(floor(uTime * 9.0), floor(dOut * 0.2))));
  float edgeGlow = band * step(0.001, fade) * (0.35 + 0.65 * flick);
`;

/** Patch a built-in material so it dissolves and glows at the world edge. */
export function edgeFade(material) {
  if (material.userData.edge) return material;
  material.userData.edge = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, edgeUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEdgeWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 edgeWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    edgeWorld = instanceMatrix * edgeWorld;
  #endif
  vEdgeWorld = (modelMatrix * edgeWorld).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + header)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + distance)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uGlow * 1.8, clamp(edgeGlow, 0.0, 1.0) * 0.9);`);
  };
  material.customProgramCacheKey = () => 'edge-' + material.type;
  material.needsUpdate = true;
  return material;
}
