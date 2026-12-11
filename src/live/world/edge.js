// A continuous fog bank hides road transitions along the network perimeter.
import * as THREE from 'three';

export const EDGE = {extend: 135};
const uniforms = {
  uTime: {value: 0},
  uBox: {value: new THREE.Vector4()},
  uFogBox: {value: new THREE.Vector4()},
};
export const edgeUniforms = uniforms;

const fog = /* glsl */`
uniform float uTime;
uniform vec4 uBox;
uniform vec4 uFogBox;
varying vec3 vEdgeWorld;

float edgeHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float cloudNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(edgeHash(i), edgeHash(i + vec2(1., 0.)), f.x),
    mix(edgeHash(i + vec2(0., 1.)), edgeHash(i + vec2(1., 1.)), f.x), f.y);
}

float signedEdge(vec2 p, vec4 bounds) {
  vec2 delta = max(bounds.xy - p, p - bounds.zw);
  return max(delta.x, delta.y);
}

float fogAmount(vec2 p) {
  return smoothstep(-30., 0., signedEdge(p, uFogBox));
}
`;

export function addBoundaryFog(scene, net) {
  const [x0, y0, x1, y1] = net.bounds;
  const pad = EDGE.extend + 135;
  uniforms.uBox.value.set(...net.bounds);
  // Shift each straight edge just inside the earliest road end facing that side.
  const fogBox = [...net.bounds];
  for (const {tip, near} of net.extensions) {
    const dx = tip[0] - near[0], dy = tip[1] - near[1];
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx < 0) fogBox[0] = Math.max(fogBox[0], tip[0] + 5);
      else fogBox[2] = Math.min(fogBox[2], tip[0] - 5);
    } else if (dy < 0) {
      fogBox[1] = Math.max(fogBox[1], tip[1] + 5);
    } else {
      fogBox[3] = Math.min(fogBox[3], tip[1] - 5);
    }
  }
  uniforms.uFogBox.value.set(...fogBox);

  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      #include <common>
      varying vec3 vEdgeWorld;
      #include <logdepthbuf_pars_vertex>
      void main() {
        vEdgeWorld = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      ${fog}
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vec2(vEdgeWorld.x, -vEdgeWorld.z);
        float strength = fogAmount(p);
        float farFade = 1. - smoothstep(160., 260., signedEdge(p, uBox));
        float alpha = strength * strength * farFade * .74;
        if (alpha < .008) discard;
        vec2 drift = vec2(uTime * .065, vEdgeWorld.y * .047 - uTime * .035);
        float variation = cloudNoise(p * .036 + drift);
        gl_FragColor = vec4(mix(vec3(.70,.76,.78), vec3(.85,.88,.88), variation), alpha);
      }
    `,
  });
  const geometry = new THREE.PlaneGeometry(x1 - x0 + pad * 2, y1 - y0 + pad * 2);
  geometry.rotateX(-Math.PI / 2);
  for (const height of [3, 12, 23, 38, 56]) {
    const layer = new THREE.Mesh(geometry, material);
    layer.position.set((x0 + x1) / 2, height, -(y0 + y1) / 2);
    scene.add(layer);
  }
}

/** Blend surfaces and vehicles into the same fog used by the clouds. */
export function edgeFade(material) {
  if (material.userData.edge) return material;
  material.userData.edge = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEdgeWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 edgeWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    edgeWorld = instanceMatrix * edgeWorld;
  #endif
  vEdgeWorld = (modelMatrix * edgeWorld).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + fog)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  vec2 p = vec2(vEdgeWorld.x, -vEdgeWorld.z);
  if (signedEdge(p, uBox) > ${EDGE.extend.toFixed(1)}) discard;
  float mist = fogAmount(p);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.77,.81,.82), min(1.0,mist*1.12));`);
  };
  material.customProgramCacheKey = () => 'boundary-fog-' + material.type;
  return material;
}
