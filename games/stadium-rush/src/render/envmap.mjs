// Image-based lighting for a stadium at night, built in the browser (no download): banks of
// floodlights high on both sides, dark sky, green bounce from the pitch. Gives the ball, skin,
// kits and coins real reflections and soft fill light.
import * as THREE from "three";

export function stadiumEnvironment(renderer) {
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec3 vP; void main(){ float h = normalize(vP).y;
      vec3 c = mix(vec3(0.05,0.12,0.05), vec3(0.06,0.07,0.14), smoothstep(-0.2, 0.05, h));   // pitch bounce → stands
      c = mix(c, vec3(0.015,0.02,0.05), smoothstep(0.1, 0.6, h));                          // night sky
      gl_FragColor = vec4(c, 1.0); }`,
  }));
  env.add(sky);
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.95, 0.85).multiplyScalar(14) });
  for (const side of [-1, 1]) for (let i = -3; i <= 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), lamp);
    p.position.set(side * 26, 22, i * 13); p.lookAt(0, 0, i * 13); env.add(p);
  }
  // LED boards: a faint warm strip low on both sides
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.8, 0.1).multiplyScalar(1.5) });
  for (const side of [-1, 1]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(90, 1), led); s.position.set(side * 20, 1, 0); s.lookAt(0, 1, 0); env.add(s); }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.02);
  pmrem.dispose();
  return rt.texture;
}
