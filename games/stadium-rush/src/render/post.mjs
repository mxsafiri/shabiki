// Film-style finish: floodlight bloom, colour grade, vignette, speed blur and grain.
// Tier 0 (budget phones) skips all of this and renders directly.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSpeed: { value: 0 }, uTime: { value: 0 }, uHit: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSpeed, uTime, uHit; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float r = length(c);
      // Radial speed blur toward the vanishing point (stronger at the edges)
      vec3 col = vec3(0.0); float k = uSpeed * 0.028 * smoothstep(0.15, 0.75, r);
      for (int i = 0; i < 6; i++) col += texture2D(tDiffuse, vUv - c * k * float(i) / 5.0).rgb;
      col /= 6.0;
      // Grade: cool, deep shadows; warm floodlit highlights; a touch more saturation
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * vec3(0.92, 0.98, 1.10), 1.0 - smoothstep(0.0, 0.35, l));
      col = mix(col, col * vec3(1.06, 1.02, 0.94), smoothstep(0.5, 1.5, l));
      col = mix(vec3(l), col, 1.12);
      // Vignette, impact flash, fine grain
      col *= mix(1.0, 0.62, smoothstep(0.35, 0.9, r));
      col = mix(col, col * vec3(1.25, 0.75, 0.75), uHit * smoothstep(0.2, 0.8, r));
      col += (hash(vUv * 900.0 + uTime) - 0.5) * 0.018;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createPost(renderer, scene, camera, quality) {
  if (quality.tier === 0) return null;
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.tier >= 2 ? 4 : 0 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.42, 0.4, 0.92);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);
  composer.addPass(new OutputPass());
  let fxaa = null;
  if (quality.tier < 2) { fxaa = new FXAAPass(); composer.addPass(fxaa); }
  return {
    render(dt, { speed = 0, hit = 0 } = {}) {
      grade.uniforms.uSpeed.value += (speed - grade.uniforms.uSpeed.value) * Math.min(1, dt * 4);
      grade.uniforms.uHit.value = hit; grade.uniforms.uTime.value = (grade.uniforms.uTime.value + dt) % 100;
      composer.render(dt);
    },
    setSize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); },
    dispose() { composer.dispose(); },
  };
}
