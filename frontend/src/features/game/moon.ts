import * as THREE from "three";
import { drape, glow } from "./ultimate";

/** Bulan Jatuh, in seconds: arrow leaves the bow, the camera turns to the wide view, the moon lands, play resumes. */
export const FALL = { shot: 1.3, wide: 2.4, land: 3.3, end: 4.6 };
/** Sinar Bulan, in seconds: charge, then burn until the end. */
export const LASER = { charge: 0.3, end: 1.3, reach: 22 };
const { smoothstep, smootherstep, clamp, lerp } = THREE.MathUtils;

const COLD = "vec3 cold(float h) { return mix(mix(vec3(0.05, 0.16, 0.6), vec3(0.3, 0.62, 1.0), smoothstep(0.0, 0.5, h)), vec3(0.96, 0.98, 1.0), smoothstep(0.5, 1.0, h)); }";
export const cold = (body: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
  const m = glow(body, extra);
  m.fragmentShader = m.fragmentShader.replace("void main()", `${COLD}\nvoid main()`);
  return m;
};
const Z = new THREE.Vector3(0, 0, 1);

/** Light arrows that bend a little toward their mark. `make` swaps the arrow for another shape flying along +Z. */
export function createArrows(scene: THREE.Scene, onFly: (from: THREE.Vector3, to: THREE.Vector3) => boolean, make?: () => THREE.Group, speed = 32) {
  const geo = new THREE.CylinderGeometry(0.004, 0.05, 1.7, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.75);
  const headGeo = new THREE.ConeGeometry(0.07, 0.3, 6).rotateX(Math.PI / 2);
  const tail = new THREE.MeshBasicMaterial({ color: "#8cc4ff", transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
  const tip = new THREE.MeshBasicMaterial({ color: "#f4faff" });
  const pool = Array.from({ length: 14 }, () => {
    const node = make?.() ?? new THREE.Group();
    if (!make) node.add(new THREE.Mesh(geo, tail), new THREE.Mesh(headGeo, tip));
    node.visible = false;
    scene.add(node);
    return { node, v: new THREE.Vector3(), life: 0, mark: null as (() => THREE.Vector3 | null) | null };
  });
  const old = new THREE.Vector3();
  const want = new THREE.Vector3();
  return {
    shoot(from: THREE.Vector3, dir: THREE.Vector3, mark: (() => THREE.Vector3 | null) | null) {
      const a = pool.find((q) => q.life <= 0);
      if (!a) return;
      a.node.position.copy(from);
      a.v.copy(dir).multiplyScalar(speed);
      a.life = 24 / speed;
      a.mark = mark;
      a.node.quaternion.setFromUnitVectors(Z, dir);
      a.node.visible = true;
    },
    step(dt: number) {
      for (const a of pool) {
        if (a.life <= 0) continue;
        a.life -= dt;
        const at = a.mark?.();
        if (at) a.v.lerp(want.copy(at).sub(a.node.position).setLength(speed), 1 - Math.exp(-dt * 9)).setLength(speed);
        old.copy(a.node.position);
        a.node.position.addScaledVector(a.v, dt);
        a.node.quaternion.setFromUnitVectors(Z, want.copy(a.v).normalize());
        if (onFly(old, a.node.position)) a.life = 0;
        a.node.visible = a.life > 0;
      }
    },
  };
}

export function createLaser(scene: THREE.Scene) {
  const tube = (r: number) => new THREE.CylinderGeometry(r, r, 1, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const core = new THREE.Mesh(tube(0.17), new THREE.MeshBasicMaterial({ color: "#f6fbff" }));
  const sheath = new THREE.Mesh(
    tube(0.58),
    cold(
      `float a = vUv.x * 6.2832;
       float n = fbm(vec2(cos(a), sin(a)) * 1.6 + vec2(vP.z * 9.0 + uT * 16.0, 0.0));
       float s = pow(0.5 + 0.5 * sin(a * 2.0 + vP.z * 26.0 + uT * 34.0), 6.0);
       gl_FragColor = vec4(cold(0.35 + n * 0.5 + s * 0.4), (0.22 + smoothstep(0.35, 0.8, n) * 0.4 + s * 0.6) * uA);`,
      { blending: THREE.NormalBlending },
    ),
  );
  // a crescent seal standing at the bow
  const seal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.7),
    cold(
      `vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x) + uT * 1.6;
       float v = smoothstep(0.03, 0.0, abs(r - 0.92)) + smoothstep(0.02, 0.0, abs(r - 0.78)) + step(0.8, r) * step(r, 0.9) * smoothstep(0.3, 0.6, sin(a * 16.0));
       vec2 q = vec2(cos(a), sin(a)) * r;
       v += smoothstep(0.62, 0.60, r) * smoothstep(0.50, 0.52, length(q - vec2(0.24, 0.0)));
       gl_FragColor = vec4(cold(0.75), min(v, 1.0) * uA);`,
      { blending: THREE.NormalBlending },
    ),
  );
  const flare = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), cold("float n = fbm(vP.xy * 3.0 + uT * 5.0); gl_FragColor = vec4(cold(0.55 + n * 0.6), smoothstep(0.25, 0.6, n) * uA);", { side: THREE.FrontSide }));
  const node = new THREE.Group();
  node.add(core, sheath, seal);
  node.visible = flare.visible = false;
  node.traverse((o) => (o.frustumCulled = false));
  scene.add(node, flare);
  let clock = 0;
  return {
    hide: () => void (node.visible = flare.visible = false),
    /** `t` is seconds since the skill began. */
    show(t: number, dt: number, from: THREE.Vector3, dir: THREE.Vector3, length: number) {
      clock += dt;
      const burn = t - LASER.charge;
      const on = burn < 0 ? 0 : Math.min(1, burn / 0.08) * smoothstep(LASER.end - t, 0, 0.16);
      node.visible = true;
      node.position.copy(from);
      node.quaternion.setFromUnitVectors(Z, dir);
      core.visible = sheath.visible = flare.visible = on > 0.01;
      const beat = 1 + Math.sin(clock * 50) * 0.08;
      const reach = length * Math.min(1, Math.max(burn, 0.01) / 0.1);
      core.scale.set(on * beat, on * beat, reach);
      sheath.scale.set(on * beat, on * beat, reach);
      const open = smootherstep(t, 0, LASER.charge) * (0.35 + 0.65 * smoothstep(LASER.end - t, 0, 0.2));
      seal.scale.setScalar(Math.max(open, 0.01));
      for (const m of [sheath, seal, flare]) m.material.uniforms.uT!.value = clock;
      sheath.material.uniforms.uA!.value = on;
      flare.material.uniforms.uA!.value = on;
      seal.material.uniforms.uA!.value = open;
      flare.position.copy(from).addScaledVector(dir, reach);
      flare.scale.setScalar(0.95 * on * beat + 0.01);
    },
  };
}

/** Bulan Jatuh: night falls, an arrow strikes the moon, and the moon comes down on `spot`. */
export function createMoonfall(scene: THREE.Scene, height: (x: number, z: number) => number, solids: { x: number; z: number; r: number; top: number }[], onLand: (at: THREE.Vector3) => void) {
  const R = 9;
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 40),
    new THREE.ShaderMaterial({
      uniforms: { uCrack: { value: 0 }, uHeat: { value: 0 }, uWay: { value: new THREE.Vector3(0, -1, 0) } },
      vertexShader: "varying vec3 vP, vN, vV; void main() { vP = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vV; uniform float uCrack, uHeat; uniform vec3 uWay;
        vec3 h3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float s = 0.0;
          for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2); vec3 w = mix(1.0 - f, f, o); s += h3(i + o).x * w.x * w.y * w.z; } return s; }
        // nearest and second nearest cell
        vec2 cells(vec3 p) { vec3 i = floor(p), f = fract(p); vec2 d = vec2(9.0);
          for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec3 o = vec3(x, y, z); float l = length(o + h3(i + o) - f); if (l < d.x) d = vec2(l, d.x); else d.y = min(d.y, l); } return d; }
        void main() {
          vec3 n = normalize(vN), v = normalize(vV);
          float sea = smoothstep(0.48, 0.60, n3(vP * 1.9 + 4.0) * 0.7 + n3(vP * 5.0) * 0.3);
          vec3 color = mix(vec3(0.80, 0.82, 0.86), vec3(0.42, 0.48, 0.62), sea * 0.8);
          for (int k = 0; k < 2; k++) {
            float d = cells(vP * (k == 0 ? 2.6 : 6.0) + float(k) * 9.0).x, r = k == 0 ? 0.36 : 0.30;
            color *= 1.0 - 0.28 * smoothstep(r, r - 0.05, d);
            color += 0.16 * smoothstep(0.06, 0.0, abs(d - r - 0.02));
          }
          float lit = dot(n, normalize(vec3(-0.4, 0.75, 0.35)));
          color *= mix(vec3(0.42, 0.52, 0.80), vec3(1.0, 0.98, 0.92), smoothstep(-0.12, 0.02, lit) * 0.55 + smoothstep(0.42, 0.52, lit) * 0.45);
          vec2 c = cells(vP * 2.2 + 3.0);
          float crack = smoothstep(0.09, 0.0, c.y - c.x) * uCrack;
          color = mix(color, vec3(0.75, 0.93, 1.0), crack);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
          color += vec3(0.35, 0.6, 1.0) * rim * 0.7;
          float nose = smoothstep(0.1, 0.95, dot(n, uWay) + n3(vP * 6.0) * 0.35 - 0.1) * uHeat;
          color = mix(color, vec3(0.62, 0.86, 1.0) + nose * 0.4, nose * 0.85);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const rim = "vec3 n = normalize(vP);";
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 5, R * 5),
    cold("float r = length(vUv * 2.0 - 1.0); gl_FragColor = vec4(vec3(0.45, 0.68, 1.0), pow(max(0.0, 1.0 - r), 2.2) * 0.8 * uA);"),
  );
  const wake = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.25, R * 1.12, 46, 40, 1, true).translate(0, 21, 0),
    cold(
      `float a = vUv.x * 6.2832;
       float n = fbm(vec2(cos(a), sin(a)) * 3.0 + vec2(0.0, vUv.y * 3.5 - uT * 5.0));
       float f = smoothstep(vUv.y * 0.75 + 0.15, 1.0, n + 0.3) * smoothstep(0.0, 0.1, vUv.y);
       gl_FragColor = vec4(cold(0.9 - vUv.y * 0.7), f * uA * 0.6);`,
    ),
  );
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.35, 16, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -8), new THREE.MeshBasicMaterial({ color: "#dff0ff", transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const spark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cold("vec2 p = abs(vUv * 2.0 - 1.0); float s = 0.02 / (p.x + 0.02) * (1.0 - p.y) + 0.02 / (p.y + 0.02) * (1.0 - p.x); float r = length(p); gl_FragColor = vec4(cold(1.0), clamp(s * 1.6 + smoothstep(0.35, 0.0, r), 0.0, 1.0) * smoothstep(1.0, 0.5, r) * uA);", { depthTest: false }));

  // ---- landing
  const blast = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 5),
    cold(
      `${rim} float m = fbm(vP.xy * 3.0 + vP.z * 2.3 + uT);
       if (m < uT * 1.05 - 0.22) discard;
       float edge = 1.0 - smoothstep(0.0, 0.25, m - uT * 1.05 + 0.22);
       gl_FragColor = vec4(cold(clamp(1.25 - uT * 1.1 - m * 0.25 + edge * 0.4, 0.0, 1.0)), 1.0 - uT * uT * uT);`,
      { blending: THREE.NormalBlending, side: THREE.DoubleSide },
    ),
  );
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0),
    cold(
      `float a = vUv.x * 6.2832;
       float n = fbm(vec2(cos(a), sin(a)) * 7.0 + vec2(0.0, vUv.y * 1.5 - uT * 3.0));
       gl_FragColor = vec4(cold(1.0 - vUv.y), smoothstep(vUv.y * 0.9, vUv.y * 0.9 + 0.35, n + 0.1) * (1.0 - uT) * 0.85);`,
      { blending: THREE.NormalBlending },
    ),
  );
  const markGeo = new THREE.PlaneGeometry(2, 2, 40, 40).rotateX(-Math.PI / 2);
  // before landing a target ring, afterwards a glowing crater that fades
  const mark = new THREE.Mesh(
    markGeo,
    cold(
      `vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
       float ring = smoothstep(0.02, 0.0, abs(r - 0.93)) + smoothstep(0.012, 0.0, abs(r - 0.8)) + step(0.81, r) * step(r, 0.92) * smoothstep(0.3, 0.6, sin(a * 30.0 + uT * 2.0));
       ring += smoothstep(0.66, 0.65, r) * smoothstep(0.52, 0.53, length(p - vec2(0.24, 0.0))) * 0.7;
       float n = fbm(p * 5.0 + 2.0), vein = smoothstep(0.035, 0.0, abs(n - 0.5)) * smoothstep(0.95, 0.3, r);
       float pit = smoothstep(0.82, 0.5, r + (n - 0.5) * 0.4);
       if (uA <= 1.0) gl_FragColor = vec4(cold(0.7), min(ring, 1.0) * uA);
       else { float k = uA - 1.0; gl_FragColor = vec4(mix(vec3(0.05, 0.07, 0.13), cold(0.65), vein * k), max(pit * 0.78, vein) * min(k * 2.0, 1.0)); }`,
      { blending: THREE.NormalBlending },
    ),
  );
  const ROCKS = 46;
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshToonMaterial({ color: "#c3cad9", emissive: "#44659c", emissiveIntensity: 0.5 }), ROCKS);
  const chunks = Array.from({ length: ROCKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), turn: new THREE.Euler(), size: 0 }));
  const all = [moon, halo, wake, bolt, spark, blast, wall, mark, rocks];
  for (const m of all) {
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
  }
  rocks.castShadow = true;

  const spot = new THREE.Vector3();
  const start = new THREE.Vector3();
  const way = new THREE.Vector3();
  const bow = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  let clock = 0;
  let landed = -1;
  let struck = false;
  let ahead = 0;

  const placeEye = (tall: boolean) => {
    // widest open view of the landing: high enough to clear hills between
    let best = Infinity;
    for (const side of tall ? [0.3, -0.3, 0.6, -0.6] : [1, -1, 1.4, -1.4, 0.5, -0.5, 1.8, -1.8]) {
      const back = tall ? 42 : 34;
      const a = ahead + Math.PI + side;
      for (const up of [7, 11, 16, 23]) {
        const x = spot.x + Math.sin(a) * back;
        const z = spot.z + Math.cos(a) * back;
        const y = Math.max(spot.y + up, Math.max(height(x, z), 0) + 3.5);
        let clear = true;
        for (let k = 1; k < 12; k++) if (height(lerp(x, spot.x, k / 12), lerp(z, spot.z, k / 12)) + 1.5 > lerp(y, spot.y + 2, k / 12)) clear = false;
        // trees close to the camera would cover the landing
        let trees = 0;
        for (const o of solids) {
          const along = ((o.x - x) * (spot.x - x) + (o.z - z) * (spot.z - z)) / (back * back);
          if (along < 0 || along > 0.8) continue;
          if (Math.hypot(o.x - lerp(x, spot.x, along), o.z - lerp(z, spot.z, along)) < o.r + 2.4 + along * 3 && o.top + 2.5 > lerp(y, spot.y + 1, along)) trees++;
        }
        const cost = y - spot.y + (clear ? 0 : 100) + Math.min(trees, 5) * 9;
        if (cost < best) {
          best = cost;
          eye.set(x, y, z);
        }
        if (clear && !trees) break;
      }
    }
  };

  return {
    spot,
    /** How dark it is, 0..1. */
    night: (t: number) => (t >= 0 ? smoothstep(t, 0, 0.4) * (1 - smoothstep(t, FALL.land + 0.45, FALL.end)) : 0),
    /** `yaw` is the direction from the hero toward the landing. */
    begin(from: THREE.Vector3, at: { x: number; z: number }, yaw: number, tall: boolean) {
      ahead = yaw;
      spot.set(at.x, Math.max(height(at.x, at.z), 0), at.z);
      start.set(from.x + Math.sin(yaw) * 58, from.y + 44, from.z + Math.cos(yaw) * 58);
      way.copy(spot).sub(start).normalize();
      bow.copy(from).setY(from.y + 1.6);
      landed = -1;
      struck = false;
      placeEye(tall);
      drape(markGeo, 40, spot.x, spot.z, R + 1.5, height, 0.2);
      moon.material.uniforms.uWay!.value.copy(way);
      moon.material.uniforms.uCrack!.value = moon.material.uniforms.uHeat!.value = 0;
    },
    /** Camera for the cutscene; false leaves the player's camera alone. */
    camera(t: number, calm: boolean, hero: THREE.Vector3, facing: number, at: THREE.Vector3, look: THREE.Vector3) {
      if (t < FALL.shot) {
        if (calm) return false;
        const k = smootherstep(t / FALL.shot, 0, 1);
        const a = facing + 1.0 - k * 0.45;
        const d = 2.3 + k * 0.5;
        at.set(hero.x + Math.sin(a) * d, hero.y + 0.9 - k * 0.15, hero.z + Math.cos(a) * d);
        look.set(hero.x, hero.y + 1.05 + k * 0.3, hero.z);
      } else if (t < FALL.wide && !calm) {
        // over the shoulder, up at the moon
        const k = smootherstep((t - FALL.shot) / (FALL.wide - FALL.shot), 0, 1);
        at.set(hero.x - Math.sin(ahead) * (3.4 + k * 0.5) + Math.cos(ahead) * 0.9, hero.y + 1.25, hero.z - Math.cos(ahead) * (3.4 + k * 0.5) - Math.sin(ahead) * 0.9);
        tmp.copy(moon.position).sub(at).normalize();
        look.copy(at).addScaledVector(tmp, 10).setY(at.y + tmp.y * 10 - 3.6);
      } else {
        at.copy(eye);
        const k = calm ? 0 : smoothstep(t, FALL.wide, FALL.end);
        at.lerp(tmp.copy(spot).setY(eye.y), k * 0.1);
        look.copy(spot).setY(spot.y + (calm ? 7 : 15 - 10 * smootherstep(t, FALL.wide, FALL.land)));
      }
      return true;
    },
    /** `tip` is where the arrowhead is now. */
    cine(t: number, camera: THREE.Camera, tip: THREE.Vector3) {
      if (t < FALL.shot) bow.copy(tip);
      const flight = clamp((t - FALL.shot) / 0.5, 0, 1);
      const drop = clamp((t - FALL.shot - 0.55) / (FALL.land - FALL.shot - 0.55), 0, 1);
      const alive = landed < 0;
      moon.visible = halo.visible = alive && t > 0.15;
      moon.position.lerpVectors(start, spot, drop ** 2.2);
      moon.rotation.set(0.3, t * 0.12, drop * 0.5);
      moon.material.uniforms.uCrack!.value = smoothstep(t, FALL.shot + 0.45, FALL.shot + 0.85);
      moon.material.uniforms.uHeat!.value = smoothstep(drop, 0.3, 0.75);
      halo.position.copy(moon.position).addScaledVector(way, -2);
      halo.quaternion.copy(camera.quaternion);
      halo.material.uniforms.uA!.value = smoothstep(t, 0.15, 0.6);
      wake.visible = alive && drop > 0.15;
      wake.position.copy(moon.position);
      wake.quaternion.setFromUnitVectors(UP, tmp.copy(way).negate());
      wake.material.uniforms.uA!.value = smoothstep(drop, 0.15, 0.6);
      bolt.visible = flight > 0 && flight < 1;
      tmp.copy(start).sub(bow);
      bolt.position.copy(bow).addScaledVector(tmp, flight);
      bolt.scale.set(1 + flight * 1.5, 1 + flight * 1.5, Math.max(0.02, Math.min(1, flight * 5)));
      bolt.quaternion.setFromUnitVectors(Z, tmp.normalize());
      // glint: first on the arrowhead, then where the arrow meets the moon
      const hit = clamp((t - FALL.shot - 0.48) / 0.4, 0, 1);
      const aim = clamp(t / FALL.shot, 0, 1);
      spark.visible = hit > 0 ? hit < 1 : aim > 0.45 && aim < 1;
      if (hit > 0) spark.position.copy(moon.position).addScaledVector(tmp, -R * 1.05);
      else spark.position.copy(bow);
      spark.quaternion.copy(camera.quaternion);
      spark.scale.setScalar(hit > 0 ? 46 * Math.sin(Math.PI * Math.sqrt(hit)) + 0.01 : 0.9 * smoothstep(aim, 0.45, 0.95) + 0.01);
      spark.material.uniforms.uA!.value = 1;
      if (alive) {
        mark.visible = t > FALL.shot + 0.4;
        mark.material.uniforms.uA!.value = smoothstep(t, FALL.shot + 0.5, FALL.wide + 0.2);
      }
      if (!struck && t >= FALL.land) {
        struck = true;
        landed = 0;
        moon.visible = halo.visible = wake.visible = false;
        for (const c of chunks) {
          const a = Math.random() * 6.283;
          const out = 5 + Math.random() * 13;
          c.p.set(spot.x + Math.cos(a) * 2.5, spot.y + 1 + Math.random() * 5, spot.z + Math.sin(a) * 2.5);
          c.v.set(Math.cos(a) * out, 7 + Math.random() * 15, Math.sin(a) * out);
          c.spin.set(Math.random() * 8, Math.random() * 8, 0);
          c.size = 0.15 + Math.random() ** 2 * 0.85;
        }
        onLand(spot);
      }
    },
    /** Runs every frame, also after the cutscene, so debris and crater settle during play. */
    step(dt: number) {
      clock += dt;
      for (const m of [wake, mark]) m.material.uniforms.uT!.value = clock;
      if (landed < 0) return;
      landed += dt;
      const b = Math.min(landed / 1.25, 1);
      blast.visible = b < 1;
      blast.position.copy(spot).setY(spot.y + 0.5);
      blast.scale.setScalar(5 + 9 * (1 - (1 - b) ** 4));
      blast.material.uniforms.uT!.value = b;
      const w = Math.min(landed / 1.1, 1);
      wall.visible = w < 1;
      wall.position.copy(spot).setY(spot.y - 1.5);
      const r = 7 + 26 * (1 - (1 - w) ** 3);
      wall.scale.set(r, 6 * (1 - w * 0.5), r);
      wall.material.uniforms.uT!.value = w;
      mark.visible = landed < 7;
      mark.material.uniforms.uA!.value = 1.001 + smoothstep(7 - landed, 0, 4);
      rocks.visible = landed < 3.2;
      for (let i = 0; i < ROCKS; i++) {
        const c = chunks[i]!;
        c.v.y -= 20 * dt;
        c.p.addScaledVector(c.v, dt);
        const floor = Math.max(height(c.p.x, c.p.z), 0) + c.size * 0.35;
        if (c.p.y < floor) {
          c.p.y = floor;
          c.v.set(c.v.x * 0.45, Math.abs(c.v.y) * 0.3, c.v.z * 0.45);
          c.spin.multiplyScalar(0.5);
        }
        c.turn.x += c.spin.x * dt;
        c.turn.y += c.spin.y * dt;
        rocks.setMatrixAt(i, m4.compose(c.p, quat.setFromEuler(c.turn), scale.setScalar(c.size * smoothstep(3.2 - landed, 0, 1.4))));
      }
      rocks.instanceMatrix.needsUpdate = true;
      if (landed > 7) landed = -1;
    },
  };
}
