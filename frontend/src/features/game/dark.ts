import * as THREE from "three";
import { fuse } from "./fuse";
import { glow } from "./ultimate";
import type { World } from "./world";

/** Belah Cakrawala, in seconds: blade comes down, it lands, color returns, play resumes. */
export const RIFT = { swing: 1.5, land: 1.72, rise: 3.2, color: 5.2, end: 4.4 };
export const RAGE = { time: 8, curse: 5 };
const { smoothstep, smootherstep, clamp } = THREE.MathUtils;

const VIOLET = "vec3 violet(float h) { return mix(mix(vec3(0.05, 0.0, 0.12), vec3(0.32, 0.04, 0.85), smoothstep(0.0, 0.55, h)), vec3(0.93, 0.74, 1.0), smoothstep(0.6, 1.0, h)); }";
const dark = (body: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
  const m = glow(body, { blending: THREE.NormalBlending, ...extra });
  m.fragmentShader = m.fragmentShader.replace("void main()", `${VIOLET}\nvoid main()`);
  return m;
};
const N3 = /* glsl */ `
  float h31(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;

/** Turns a plain model into a body of dark violet fire. The returned uniforms are its clock and its rage. */
export function kindle(root: THREE.Object3D) {
  fuse(root, (name) => (name === "Ember" || name === "Steel" ? name : "core"));
  const uniforms = { uTime: { value: 0 }, uHot: { value: 0 } };
  const flame = (reach: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uReach: { value: reach } },
      transparent: reach > 0,
      depthWrite: reach === 0,
      side: reach > 0 ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: `varying vec3 vW, vN, vV; varying float vF; uniform float uTime, uHot, uReach; ${N3}
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal);
          float n = n3(w.xyz * 7.0 - vec3(0.0, uTime * 3.4, 0.0));
          float r = uReach * (1.0 + uHot * 0.35);
          w.xyz += vN * r * (0.35 + n); w.y += r * n * n * 2.6 * (0.6 + 0.4 * vN.y);
          vF = n; vW = w.xyz; vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `varying vec3 vW, vN, vV; varying float vF; uniform float uTime, uHot, uReach; ${N3} ${VIOLET}
        void main() {
          float n = n3(vW * 9.0 - vec3(0.0, uTime * 4.2, 0.0)) * 0.65 + n3(vW * 19.0 - vec3(0.0, uTime * 6.5, 0.0)) * 0.35;
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
          if (uReach <= 0.0) {
            gl_FragColor = vec4(violet(0.02 + rim * 0.24 + smoothstep(0.62, 0.88, n) * 0.26 + uHot * 0.03), 1.0);
          } else {
            float a = smoothstep(0.50, 0.70, n + rim * 0.20 + uHot * 0.02);
            gl_FragColor = vec4(violet(0.05 + rim * 0.16 + (n - 0.45) * 0.95 + uHot * 0.03), a * (0.85 - uReach * 4.0));
          }
          #include <colorspace_fragment>
        }`,
    });
  const core = flame(0);
  const shells = [flame(0.028), flame(0.07)];
  const ember = new THREE.MeshBasicMaterial({ color: "#e3bcff", transparent: true });
  const steel = new THREE.MeshToonMaterial({ color: "#231538", emissive: "#4a1a8c", emissiveIntensity: 0.45, side: THREE.DoubleSide });
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const name = (mesh.material as THREE.Material).name;
    mesh.castShadow = true;
    mesh.material = name === "Ember" ? ember : name === "Steel" ? steel : core;
    // drawn after the flames, so eyes and seams shine through them
    if (name === "Ember") mesh.renderOrder = 3;
    if (name === "Ember") continue;
    for (const shell of name === "Steel" ? shells.slice(0, 1) : shells) {
      const m = new THREE.Mesh(mesh.geometry, shell);
      m.frustumCulled = false;
      mesh.add(m);
    }
  }
  return uniforms;
}

/** Violet fire that clings to cursed enemies. */
export function createCurses(scene: THREE.Scene) {
  const mat = dark(
    `float a = vUv.x * 6.2832;
     float n = fbm(vec2(cos(a), sin(a)) * 2.2 + vec2(0.0, vUv.y * 2.4 - uT * 2.6));
     float f = smoothstep(vUv.y * 0.8, vUv.y * 0.8 + 0.25, n + 0.12) * smoothstep(0.0, 0.1, vUv.y);
     gl_FragColor = vec4(violet(0.95 - vUv.y * 0.75), f * 0.85);`,
  );
  const geo = new THREE.CylinderGeometry(0.42, 0.62, 1.5, 24, 1, true).translate(0, 0.7, 0);
  const pool = Array.from({ length: 10 }, () => {
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    scene.add(m);
    return m;
  });
  return (dt: number, cursed: { at: THREE.Vector3; size: number }[]) => {
    mat.uniforms.uT!.value += dt;
    pool.forEach((m, i) => {
      const c = cursed[i];
      m.visible = Boolean(c);
      if (c) {
        m.position.copy(c.at);
        m.scale.setScalar(c.size);
      }
    });
  };
}

/** Belah Cakrawala: a blade of dark fire splits the ground all the way to the horizon. */
export function createRift(scene: THREE.Scene, world: World, onLand: (at: THREE.Vector3, dir: THREE.Vector3) => void) {
  // two crossed sheets of flame, standing on the grip
  const blade = new THREE.Group();
  const bladeMat = dark(
    `float x = abs(vUv.x * 2.0 - 1.0), y = vUv.y;
     float n = fbm(vec2(vUv.x * 3.0, y * 7.0 - uT * 6.0));
     float edge = (1.0 - y * y * 0.85) * (0.62 + n * 0.55);
     float f = smoothstep(edge, edge - 0.3, x) * smoothstep(0.0, 0.04, y);
     gl_FragColor = vec4(violet(1.12 - x / max(edge, 0.05) * 0.95 + (n - 0.5) * 0.3), f * uA);`,
  );
  const sheet = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0);
  for (const turn of [0, Math.PI / 2]) {
    const m = new THREE.Mesh(sheet, bladeMat);
    m.rotation.y = turn;
    m.frustumCulled = false;
    blade.add(m);
  }

  const seal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.2, 5, 40, 1, true).translate(0, 2.5, 0),
    dark(
      `float a = vUv.x * 6.2832 - vUv.y * 2.5 + uT * 3.0;
       float n = fbm(vec2(cos(a), sin(a)) * 2.6 + vec2(0.0, vUv.y * 2.2 - uT * 3.2));
       float f = smoothstep(0.38 + vUv.y * 0.45, 0.9, n + 0.12);
       gl_FragColor = vec4(violet(0.3 + f * 0.6), f * uA);`,
    ),
  );

  // the inside of the chasm: a long V under the hole that world.ts cuts into land and sea
  const ROWS = 260;
  const WIDTH = 4.6;
  const geo = new THREE.BufferGeometry();
  const place = new Float32Array(ROWS * 3 * 3);
  const side = new Float32Array(ROWS * 3 * 2);
  const index: number[] = [];
  for (let i = 0; i < ROWS; i++) {
    for (let k = 0; k < 3; k++) side.set([k - 1, 0], (i * 3 + k) * 2);
    if (i) for (let k = 0; k < 2; k++) index.push((i - 1) * 3 + k, i * 3 + k, (i - 1) * 3 + k + 1, (i - 1) * 3 + k + 1, i * 3 + k, i * 3 + k + 1);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(place, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(side, 2));
  geo.setIndex(index);
  const pit = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...world.rift, uT: { value: 0 } },
      vertexShader: "varying vec3 vP; varying vec2 vUv; void main() { vP = position; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying vec2 vUv; uniform float uT; ${world.riftGlsl} ${VIOLET}
        void main() {
          float r = rift(vP.xz);
          if (r < -5.0) discard;
          float deep = 1.0 - abs(vUv.x);
          float layer = riftNoise(vec2(dot(vP.xz, uRiftDir) * 0.6, vP.y * 1.6)) * 0.6 + riftNoise(vec2(dot(vP.xz, uRiftDir) * 1.9, vP.y * 4.0)) * 0.4;
          float fire = riftNoise(vec2(dot(vP.xz, uRiftDir) * 0.8, vP.y * 0.5 - uT * 2.4));
          vec3 rock = mix(vec3(0.02, 0.012, 0.035), vec3(0.085, 0.055, 0.13), step(0.5, layer));
          vec3 color = mix(rock, violet(0.35 + fire * 0.75), smoothstep(0.62, 1.0, deep + fire * 0.22));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );

  // the cut itself, racing away
  const wave = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 11).rotateY(-Math.PI / 2).translate(0, 4.6, 0),
    dark(
      `vec2 p = vUv * 2.0 - 1.0; float r = length(p - vec2(-0.55, -0.1));
       float n = fbm(vUv * 6.0 + vec2(uT * 9.0, 0.0));
       float f = smoothstep(1.45, 1.25, r) * smoothstep(0.55, 1.35, r + (n - 0.5) * 0.7) * smoothstep(-1.0, -0.6, p.x + n * 0.5);
       gl_FragColor = vec4(violet(0.35 + smoothstep(1.0, 1.4, r) * 0.75), f * uA);`,
    ),
  );
  const ROCKS = 60;
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshToonMaterial({ color: "#4a3d5e", emissive: "#3a1070", emissiveIntensity: 0.5 }), ROCKS);
  const chunks = Array.from({ length: ROCKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, wait: 0 }));
  rocks.castShadow = true;
  for (const m of [blade, seal, pit, wave, rocks]) {
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
  }

  const from = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const right = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  let clock = 0;
  /** Seconds since the blade hit the ground, or -1. */
  let since = -1;

  const cut = () => {
    let far = 0;
    for (let i = 0; i < ROWS; i++) {
      const x = from.x + dir.x * far;
      const z = from.z + dir.z * far;
      const mid = Math.max(world.height(x, z), 0);
      for (let k = -1; k <= 1; k++) {
        const px = x + right.x * k * WIDTH;
        const pz = z + right.z * k * WIDTH;
        place.set([px, k ? Math.max(world.height(px, pz), 0) - 0.7 : mid - 15, pz], (i * 3 + k + 1) * 3);
      }
      far += i < 170 ? 1 : 1 + (i - 170) * 0.14;
    }
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  };

  return {
    begin(at: THREE.Vector3, yaw: number) {
      from.copy(at);
      dir.set(Math.sin(yaw), 0, Math.cos(yaw));
      right.set(dir.z, 0, -dir.x);
      since = -1;
      cut();
      world.rift.uRiftAt.value.set(at.x + dir.x * 1.2, at.z + dir.z * 1.2);
      world.rift.uRiftDir.value.set(dir.x, dir.z);
      world.rift.uRiftFar.value = 0;
      seal.position.copy(at).setY(at.y - 0.1);
    },
    /** How dark the sky is, 0..1. */
    night: (t: number) => (t >= 0 ? smoothstep(t, 0, 0.7) * (1 - smoothstep(t, RIFT.end - 0.7, RIFT.end)) * 0.8 : 0),
    /** Strength of the black-and-white moment; it outlasts the cutscene a little. */
    mono: () => (since < 0 ? 0 : smoothstep(since, 0, 0.05) * (1 - smoothstep(since, RIFT.color - RIFT.land - 0.5, RIFT.color - RIFT.land))),
    camera(t: number, calm: boolean, hero: THREE.Vector3, at: THREE.Vector3, look: THREE.Vector3) {
      if (t < RIFT.swing) {
        if (calm) return false;
        const k = smootherstep(t / RIFT.swing, 0, 1);
        const a = 0.75 - k * 0.45;
        const d = 2.7 + k * 2.6;
        at.copy(hero).addScaledVector(dir, Math.cos(a) * d).addScaledVector(right, Math.sin(a) * d);
        at.y += 1.15 - k * 0.1;
        look.copy(hero).setY(hero.y + 1.1 + k * 1.5);
      } else if (t < RIFT.land + 0.42 && !calm) {
        at.copy(hero).addScaledVector(right, 7.5).addScaledVector(dir, 2.2);
        at.y += 1.7;
        look.copy(hero).addScaledVector(dir, 3.2);
        look.y += 1.9;
      } else {
        // behind and above, looking down the cut to the horizon
        const k = calm ? 0.5 : smootherstep(t, RIFT.land + 0.42, RIFT.end);
        at.copy(hero).addScaledVector(dir, -4.6 - k * 3.2).addScaledVector(right, 1.7 - k * 0.5);
        at.y += 2.3 + k * 2.6;
        look.copy(hero).addScaledVector(dir, 16);
        look.y += 0.4 + k * 0.6;
      }
      return true;
    },
    cine(t: number) {
      const grow = smootherstep(t, 0.55, RIFT.swing - 0.1);
      const fall = clamp((t - RIFT.swing) / (RIFT.land - RIFT.swing), 0, 1) ** 2;
      const fade = 1 - smoothstep(t, RIFT.land + 0.25, RIFT.land + 0.75);
      blade.visible = grow > 0.01 && fade > 0;
      // pivots from straight up to flat ahead
      blade.position.copy(from).addScaledVector(dir, 0.35 + fall * 0.5);
      blade.position.y += 2.0 - fall * 1.5;
      blade.quaternion.setFromUnitVectors(tmp.set(0, 1, 0), scale.set(0, 1, 0).multiplyScalar(Math.cos((fall * Math.PI) / 2 - 0.12 * (1 - fall))).addScaledVector(dir, Math.sin((fall * Math.PI) / 2 - 0.12 * (1 - fall))).normalize());
      blade.scale.set(0.5 + grow * 1.5, 0.1 + grow * 14, 0.5 + grow * 1.5);
      bladeMat.uniforms.uA!.value = fade;
      seal.visible = t < RIFT.land + 0.2;
      seal.material.uniforms.uA!.value = smoothstep(t, 0.1, 0.6) * (1 - smoothstep(t, RIFT.land - 0.1, RIFT.land + 0.2));
      if (since < 0 && t >= RIFT.land) {
        since = 0;
        world.part(from, dir);
        chunks.forEach((c, i) => {
          const along = 1.5 + (i / ROCKS) ** 1.6 * 70;
          const s = Math.random() < 0.5 ? -1 : 1;
          c.wait = along / 130;
          c.p.copy(from).addScaledVector(dir, along).addScaledVector(right, s * (1 + Math.random()));
          c.p.y = Math.max(world.height(c.p.x, c.p.z), 0);
          c.v.copy(right).multiplyScalar(s * (2 + Math.random() * 6)).addScaledVector(dir, 2 + Math.random() * 5);
          c.v.y = 7 + Math.random() * 11;
          c.size = 0.14 + Math.random() ** 2 * 0.6;
        });
        onLand(from, dir);
      }
    },
    /** Runs every frame: the cut keeps racing and closes again during play. */
    step(dt: number) {
      clock += dt;
      for (const m of [bladeMat, seal.material, wave.material, pit.material]) m.uniforms.uT!.value = clock;
      if (since < 0) return;
      since += dt;
      const closing = RIFT.color - RIFT.land;
      const far = 14 + since * 150 + since * since * 160;
      world.rift.uRiftFar.value = Math.min(far, 690);
      const wide = smoothstep(since, 0, 0.35) * (1 - smootherstep(since, closing - 0.6, closing + 0.5));
      world.rift.uRiftWide.value = wide * 1.75;
      pit.visible = wide > 0.001;
      wave.visible = far < 600;
      wave.position.copy(from).addScaledVector(dir, far);
      wave.position.y = Math.max(world.height(wave.position.x, wave.position.z), 0);
      wave.quaternion.setFromUnitVectors(tmp.set(0, 0, 1), dir);
      wave.material.uniforms.uA!.value = 1;
      rocks.visible = since < 3;
      chunks.forEach((c, i) => {
        if ((c.wait -= dt) <= 0) {
          c.v.y -= 21 * dt;
          c.p.addScaledVector(c.v, dt);
          const floor = Math.max(world.height(c.p.x, c.p.z), 0) + c.size * 0.3;
          if (c.p.y < floor) {
            c.p.y = floor;
            c.v.set(c.v.x * 0.4, Math.abs(c.v.y) * 0.25, c.v.z * 0.4);
          }
        }
        rocks.setMatrixAt(i, m4.compose(c.p, quat.setFromAxisAngle(right, since * 6 + i), scale.setScalar(c.wait > 0 ? 0 : c.size * smoothstep(3 - since, 0, 1))));
      });
      rocks.instanceMatrix.needsUpdate = true;
      if (since > closing + 0.6) {
        since = -1;
        world.rift.uRiftWide.value = 0;
        world.part(null, dir);
        pit.visible = rocks.visible = wave.visible = false;
      }
    },
  };
}
