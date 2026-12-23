import * as THREE from "three";
import { drape, glow } from "./ultimate";

/** Party slot of Pelita, the light fairy. */
export const FAIRY = 3;
/** Peri Penjaga: she stays beside the active character and mends them once a second. */
export const AID = { time: 6, heal: 8, shield: 5, maxShield: 15, shieldFor: 10 };
/** Sayap Fajar, in seconds: wings start to open, the light goes out, play resumes. */
export const DAWN = { open: 0.5, bloom: 1.5, end: 3.1, heal: 60, rise: 10 };
/** How far above the ground she floats. */
export const HOVER = 0.42;
const { smoothstep, smootherstep } = THREE.MathUtils;
/** How far the ultimate lifts her at `t` seconds, and how far she has turned on the way up. */
export const soar = (t: number) => smootherstep(t, DAWN.open - 0.1, DAWN.bloom) * (1 - smootherstep(t, DAWN.end - 0.9, DAWN.end)) * 0.95;
export const twirl = (t: number) => smootherstep(t, DAWN.open - 0.1, DAWN.bloom - 0.05) * Math.PI * 4;

const GOLD = "vec3 gold(float h) { return mix(mix(vec3(0.80, 0.36, 0.03), vec3(1.0, 0.76, 0.22), smoothstep(0.0, 0.5, h)), vec3(1.0, 0.98, 0.86), smoothstep(0.5, 1.0, h)); }";
const warm = (body: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
  const m = glow(body, { blending: THREE.NormalBlending, ...extra });
  m.fragmentShader = m.fragmentShader.replace("void main()", `${GOLD}\nvoid main()`);
  return m;
};

/** One spell from the staff: a bright core, a gold star around it and a short tail. Flies along +Z. */
export function boltMaker() {
  const core = new THREE.IcosahedronGeometry(0.12, 2);
  const star = new THREE.OctahedronGeometry(0.25).scale(0.42, 1, 0.42);
  const tail = new THREE.ConeGeometry(0.15, 1.15, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.55);
  const white = new THREE.MeshBasicMaterial({ color: "#fffbe6" });
  const gold = new THREE.MeshBasicMaterial({ color: "#ffc93d", transparent: true, opacity: 0.85, depthWrite: false });
  const trail = new THREE.MeshBasicMaterial({ color: "#ffd86b", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  return () => {
    const node = new THREE.Group();
    const flat = new THREE.Mesh(star, gold);
    flat.rotation.z = Math.PI / 2;
    node.add(new THREE.Mesh(core, white), new THREE.Mesh(star, gold), flat, new THREE.Mesh(tail, trail));
    return node;
  };
}

/** Shield bubble, the ice around a frozen guardian, and everything the ultimate lights up. */
export function createLight(scene: THREE.Scene, height: (x: number, z: number) => number) {
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: "varying vec3 vP, vN, vV; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vV; uniform float uT, uA; ${GOLD}
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
          float band = smoothstep(0.93, 1.0, sin(vP.y * 5.0 - uT * 2.2));
          gl_FragColor = vec4(gold(0.45 + rim * 0.5), (rim * 0.85 + band * 0.16) * uA);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const ice = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), new THREE.MeshToonMaterial({ color: "#8fdcff", emissive: "#3f9fe0", emissiveIntensity: 0.45, transparent: true, opacity: 0.62, depthWrite: false }));

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.15, 14, 40, 1, true).translate(0, 7, 0),
    warm(
      `float a = vUv.x * 6.2832;
       float n = fbm(vec2(cos(a), sin(a)) * 3.0 + vec2(0.0, vUv.y * 1.2 - uT * 1.6));
       float ray = smoothstep(0.35, 0.8, n);
       gl_FragColor = vec4(gold(0.55 + ray * 0.45), (0.16 + ray * 0.6) * pow(1.0 - vUv.y, 1.4) * uA);`,
      // only the far half, so the light stands behind her
      { side: THREE.BackSide },
    ),
  );
  const sealGeo = new THREE.PlaneGeometry(2, 2, 28, 28).rotateX(-Math.PI / 2);
  const seal = new THREE.Mesh(
    sealGeo,
    warm(
      `vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
       float v = smoothstep(0.025, 0.0, abs(r - 0.94)) + smoothstep(0.015, 0.0, abs(r - 0.84));
       v += smoothstep(0.03, 0.0, abs(r - 0.52 - 0.24 * abs(cos(a * 4.0 + uT * 0.5))));
       v += step(0.84, r) * step(r, 0.94) * smoothstep(0.5, 0.8, sin(a * 32.0 - uT * 2.0)) * 0.7;
       v = (v + 0.25 * (1.0 - r)) * smoothstep(0.0, 0.12, uA * 1.12 - r) * step(r, 0.98);
       gl_FragColor = vec4(gold(0.5 + 0.4 * min(v, 1.0)), min(v, 1.0) * min(uA * 1.5, 1.0));`,
    ),
  );
  const wave = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 24),
    warm(
      `float n = fbm(vP.xz * 3.0 + vP.y * 2.0 + uT);
       gl_FragColor = vec4(gold(0.6 + n * 0.4), smoothstep(0.3, 0.8, n + 0.2) * (1.0 - uA) * 0.45);`,
    ),
  );
  for (const m of [bubble, ice, pillar, seal, wave]) {
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
  }

  let clock = 0;
  let strength = 0;
  let bloom = 1;
  return {
    begin(at: THREE.Vector3) {
      pillar.position.copy(at).setY(at.y - 0.2);
      wave.position.copy(at).setY(at.y + 1.2);
      drape(sealGeo, 28, at.x, at.z, 3.2, height, 0.16);
    },
    bloom: () => void (bloom = 0),
    /** `t` is seconds into the ultimate; -1 puts its lights out. */
    cine(t: number) {
      const fade = t < 0 ? 0 : 1 - smoothstep(t, DAWN.end - 0.5, DAWN.end);
      pillar.visible = seal.visible = fade > 0;
      seal.material.uniforms.uA!.value = smoothstep(t, 0, 0.9) * fade;
      pillar.material.uniforms.uA!.value = smoothstep(t, DAWN.open, DAWN.bloom) * fade;
    },
    /** Softens the daylight during the ultimate so the light reads, 0..1. */
    dusk: (t: number) => (t < 0 ? 0 : smoothstep(t, 0, 0.4) * (1 - smoothstep(t, DAWN.end - 0.6, DAWN.end)) * 0.4),
    camera(t: number, calm: boolean, hero: THREE.Vector3, facing: number, at: THREE.Vector3, look: THREE.Vector3) {
      if (calm) return false;
      const k = smootherstep(t, 0.1, DAWN.bloom);
      const late = smootherstep(t, DAWN.bloom, DAWN.end);
      const a = facing + 0.6 - k * 0.4 - late * 0.45;
      const d = 2.5 + k * 2.3 - late * 0.7;
      at.set(hero.x + Math.sin(a) * d, hero.y + 1.75 - k * 0.1, hero.z + Math.cos(a) * d);
      look.set(hero.x, hero.y + 1.4 + k * 0.45 + soar(t) * 0.55, hero.z);
      return true;
    },
    step(dt: number, hero: THREE.Vector3, shield: number, guardian: THREE.Vector3 | null) {
      clock += dt;
      strength += ((shield > 0 ? 0.45 + (0.55 * shield) / AID.maxShield : 0) - strength) * (1 - Math.exp(-dt * 9));
      bubble.visible = strength > 0.02;
      bubble.position.copy(hero).setY(hero.y + 0.9);
      bubble.scale.set(0.85, 1.12, 0.85);
      bubble.material.uniforms.uA!.value = strength;
      ice.visible = guardian !== null;
      if (guardian) ice.position.copy(guardian).setY(guardian.y + 0.8);
      for (const m of [bubble, pillar, seal, wave]) m.material.uniforms.uT!.value = clock;
      bloom = Math.min(1, bloom + dt / 0.9);
      wave.visible = bloom < 1;
      wave.scale.setScalar(0.5 + 8 * (1 - (1 - bloom) ** 3));
      wave.material.uniforms.uA!.value = bloom;
    },
  };
}
