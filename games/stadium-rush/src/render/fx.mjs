// Particles: one pooled Points system for sparkles, turf spray, confetti and boost streaks.
import * as THREE from "three";

export function createFx(max = 900) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("size", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("alpha", new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 300 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;
      void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d,d); if (r > 0.25) discard; gl_FragColor = vec4(vC, vA * (1.0 - r * 4.0)); }`,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;
  const P = Array.from({ length: max }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, s: 0.1 }));
  let cursor = 0;
  const c = new THREE.Color();

  function spawn(x, y, z, { n = 10, color = 0xffd400, speed = 3, up = 2, life = 0.6, size = 0.12, gravity = -6, spread = 1 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = cursor; cursor = (cursor + 1) % max;
      const p = P[i]; p.life = p.max = life * (0.6 + Math.random() * 0.6); p.g = gravity; p.s = size * (0.6 + Math.random() * 0.8);
      const a = Math.random() * Math.PI * 2, r = Math.random() * speed * spread;
      p.vx = Math.cos(a) * r; p.vz = Math.sin(a) * r; p.vy = up * (0.4 + Math.random());
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      c.set(Array.isArray(color) ? color[k % color.length] : color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
  }
  function update(dt) {
    for (let i = 0; i < max; i++) {
      const p = P[i];
      if (p.life <= 0) { alpha[i] = 0; continue; }
      p.life -= dt; p.vy += p.g * dt;
      pos[i * 3] += p.vx * dt; pos[i * 3 + 1] += p.vy * dt; pos[i * 3 + 2] += p.vz * dt;
      alpha[i] = Math.max(0, p.life / p.max); size[i] = p.s;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.alpha.needsUpdate = true; geo.attributes.size.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  }
  const setScale = (h) => { mat.uniforms.uScale.value = h * 0.5; };
  return { points, spawn, update, setScale };
}
