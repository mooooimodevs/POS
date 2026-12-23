import * as THREE from "three";

/** Seconds the world holds still while the hero calls the chilies down. */
export const CINE = 1.95;
/** The same scene in shares of its length: up from the crouch, blade starts down, feet hit the ground. */
export const LEAP = { coil: 0.26, high: 0.5, slam: 0.76, hit: 0.84 };
const DROPS = 12;
const FALL = 0.5;

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }
  vec3 heat(float h) { return mix(mix(vec3(0.7, 0.03, 0.0), vec3(1.0, 0.25, 0.02), smoothstep(0.0, 0.5, h)), vec3(1.0, 0.85, 0.4), smoothstep(0.5, 1.0, h)); }
`;
const VERTEX = "varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

/** `uT` is the effect's own clock or progress, `uA` its strength. */
export const glow = (body: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform float uT, uA;\n${NOISE}\nvoid main() {\n${body}\n#include <colorspace_fragment>\n}`,
    ...extra,
  });

/** Lay a flat `cells` x `cells` plane of half-width `size` over the terrain. */
export const drape = (geo: THREE.BufferGeometry, cells: number, x: number, z: number, size: number, height: (x: number, z: number) => number, lift: number) => {
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const px = x + (((i % (cells + 1)) / cells) * 2 - 1) * size;
    const pz = z + ((Math.floor(i / (cells + 1)) / cells) * 2 - 1) * size;
    p.setXYZ(i, px, Math.max(height(px, pz), 0) + lift, pz);
  }
  p.needsUpdate = true;
};

type Drop = { node: THREE.Group; trail: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; at: THREE.Vector3; from: THREE.Vector3; wait: number; big: boolean; live: boolean };

/** Visuals for "Hujan Cabai": the fire around the hero, the ground seal, the falling chilies and their blasts. */
export function createUltimate(scene: THREE.Scene, chili: THREE.Object3D, height: (x: number, z: number) => number, onHit: (at: THREE.Vector3, big: boolean) => void) {
  // A dark burning backdrop. The hero and nearby ground stay in front of it.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(8, 40, 24),
    glow(
      `float a = atan(vP.z, vP.x);
       vec2 q = vec2(cos(a), sin(a)) * 2.4;
       float n = fbm(q + vec2(vP.y * 0.35 - uT * 2.2, vP.y * 0.12));
       float low = smoothstep(7.0, -2.0, vP.y);
       float f = smoothstep(0.42, 0.95, n + low * 0.28);
       gl_FragColor = vec4(mix(vec3(0.035, 0.006, 0.012), heat(f * 0.62), f * 0.8), uA * 0.94);`,
      // writes depth so foam and other see-through things behind it stay hidden
      { side: THREE.BackSide, blending: THREE.NormalBlending, depthWrite: true },
    ),
  );
  dome.renderOrder = -1;

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.05, 4.2, 40, 1, true).translate(0, 2.1, 0),
    glow(
      `float a = vUv.x * 6.2832 + vUv.y * 3.5 - uT * 5.0;
       float n = fbm(vec2(cos(a), sin(a)) * 2.6 + vec2(0.0, vUv.y * 2.0 - uT * 3.0));
       float f = smoothstep(0.35 + vUv.y * 0.45, 0.95, n + 0.15);
       gl_FragColor = vec4(heat(f), f * uA * 0.8 * smoothstep(0.0, 0.08, vUv.y));`,
    ),
  );

  // Draped over the terrain each time it is placed.
  const sealGeo = new THREE.PlaneGeometry(2, 2, 28, 28).rotateX(-Math.PI / 2);
  const seal = new THREE.Mesh(
    sealGeo,
    glow(
      `vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
       float line = smoothstep(0.03, 0.0, abs(r - 0.94)) + smoothstep(0.018, 0.0, abs(r - 0.8)) + smoothstep(0.02, 0.0, abs(r - 0.4));
       float ticks = step(0.8, r) * step(r, 0.94) * smoothstep(0.25, 0.5, sin(a * 24.0 + uT * 2.5));
       float petals = smoothstep(0.035, 0.0, abs(r - 0.6 - 0.18 * cos(a * 6.0 - uT * 1.8)));
       float draw = smoothstep(0.0, 0.12, uA * 1.12 - r);
       float v = (line + ticks * 0.6 + petals + 0.16 * (1.0 - r)) * draw * step(r, 0.98);
       gl_FragColor = vec4(heat(0.42 + 0.3 * min(v, 1.0)), min(v, 1.0) * min(uA * 1.5, 1.0));`,
      { blending: THREE.NormalBlending },
    ),
  );
  const placeSeal = (x: number, z: number, size: number) => drape(sealGeo, 28, x, z, size, height, 0.16);
  for (const m of [dome, pillar, seal]) {
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
  }

  // ---- chilies
  const skins = new Map<THREE.Material, THREE.Material>();
  const model = chili.clone(true);
  model.position.set(0, 0, 0);
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const old = o.material as THREE.MeshToonMaterial;
    let hot = skins.get(old);
    if (!hot) {
      hot = old.clone();
      (hot as THREE.MeshToonMaterial).emissiveIntensity = 0.75;
      skins.set(old, hot);
    }
    o.material = hot;
  });
  const trailGeo = new THREE.CylinderGeometry(0.03, 0.27, 2.6, 18, 8, true).translate(0, 1.35, 0);
  const trailMat = glow(
    `float a = vUv.x * 6.2832;
     float n = fbm(vec2(cos(a), sin(a)) * 1.8 + vec2(0.0, vUv.y * 3.0 - uT * 9.0));
     float f = smoothstep(vUv.y * 0.8, vUv.y * 0.8 + 0.3, n + 0.1) * smoothstep(0.0, 0.12, vUv.y);
     gl_FragColor = vec4(heat(0.95 - vUv.y * 0.8 - n * 0.3), f * uA);`,
    { blending: THREE.NormalBlending },
  );
  const drops: Drop[] = Array.from({ length: DROPS + 1 }, () => {
    const node = new THREE.Group();
    const trail = new THREE.Mesh(trailGeo, trailMat);
    node.add(model.clone(true), trail);
    node.visible = false;
    scene.add(node);
    return { node, trail, at: new THREE.Vector3(), from: new THREE.Vector3(), wait: 0, big: false, live: false };
  });
  trailMat.uniforms.uA!.value = 0.95;

  // ---- blasts
  const ballGeo = new THREE.IcosahedronGeometry(1, 4);
  const balls = Array.from({ length: 7 }, () => {
    const mesh = new THREE.Mesh(
      ballGeo,
      glow(
        `float n = fbm(vP.xy * 2.2 + vP.z * 1.7 + uT * 1.5);
         if (n < uT * 0.95 - 0.12) discard;
         float edge = 1.0 - smoothstep(0.0, 0.3, n - uT * 0.95 + 0.12);
         gl_FragColor = vec4(heat(clamp(1.05 - uT * 0.9 - n * 0.35 + edge * 0.35, 0.0, 1.0)), 1.0 - uT * uT);`,
        { blending: THREE.NormalBlending, side: THREE.FrontSide },
      ),
    );
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, t: 1, size: 1, span: 0.5 };
  });
  const explode = (at: THREE.Vector3, big: boolean) => {
    const b = balls.reduce((x, y) => (y.t > x.t ? y : x));
    b.t = 0;
    b.size = big ? 4.6 : 1.7;
    b.span = big ? 0.85 : 0.5;
    b.mesh.position.copy(at);
    b.mesh.rotation.y = Math.random() * 6.283;
  };

  const down = new THREE.Vector3(0, -1, 0);
  const dir = new THREE.Vector3();
  let clock = 0;
  let sealFor = 0;

  return {
    begin(at: THREE.Vector3) {
      dome.position.copy(at).setY(at.y + 1);
      pillar.position.copy(at).setY(at.y - 0.1);
      placeSeal(at.x, at.z, 2.6);
    },
    /** Drives the fire around the hero; `t` runs 0..1 over the cutscene. */
    cine(t: number) {
      const on = t < 1;
      dome.visible = pillar.visible = seal.visible = on;
      dome.material.uniforms.uA!.value = THREE.MathUtils.smoothstep(t, 0, 0.12);
      seal.material.uniforms.uA!.value = THREE.MathUtils.smoothstep(t, 0.04, 0.4);
      pillar.material.uniforms.uA!.value = THREE.MathUtils.smoothstep(t, LEAP.coil, 0.42);
      const k = THREE.MathUtils.smootherstep(t, LEAP.coil, LEAP.high);
      pillar.scale.set(1.5 - k * 0.5, 0.2 + k * 0.8, 1.5 - k * 0.5);
    },
    /** Send the rain: small chilies on `spots`, then one giant chili on `last`. They fall in from beyond, seen along `yaw`. */
    rain(spots: { x: number; z: number }[], last: { x: number; z: number }, yaw: number) {
      placeSeal(last.x, last.z, 5);
      sealFor = 0.3 + DROPS * 0.1 + 0.35 + FALL;
      drops.forEach((d, i) => {
        d.big = i === DROPS;
        const spot = d.big ? last : spots[i % spots.length]!;
        d.at.set(spot.x, Math.max(height(spot.x, spot.z), 0) + 0.2, spot.z);
        const side = yaw + 0.6 + Math.random() * 0.3;
        const away = d.big ? 9 : 5;
        d.from.set(d.at.x - Math.sin(side) * away, d.at.y + (d.big ? 17 : 12), d.at.z - Math.cos(side) * away);
        d.wait = 0.15 + i * 0.1 + (d.big ? 0.35 : 0);
        d.live = true;
        d.node.scale.setScalar(d.big ? 7 : 2.6);
        d.node.quaternion.setFromUnitVectors(down, dir.copy(d.at).sub(d.from).normalize());
      });
    },
    raining: () => drops.some((d) => d.live),
    step(dt: number) {
      clock += dt;
      for (const m of [dome, pillar, seal]) m.material.uniforms.uT!.value = clock;
      trailMat.uniforms.uT!.value = clock;
      if (sealFor > 0) {
        sealFor -= dt;
        seal.visible = sealFor > 0;
        seal.material.uniforms.uA!.value = Math.min(1, seal.material.uniforms.uA!.value, sealFor * 4);
      }
      for (const d of drops) {
        if (!d.live || (d.wait -= dt) > 0) continue;
        const t = Math.min(-d.wait / FALL, 1);
        d.node.visible = t < 1;
        d.node.position.lerpVectors(d.from, d.at, t * (0.55 + 0.45 * t));
        d.node.children[0]!.rotation.y += dt * 14;
        if (t < 1) continue;
        d.live = false;
        explode(d.at, d.big);
        onHit(d.at, d.big);
      }
      for (const b of balls) {
        b.t = Math.min(1, b.t + dt / b.span);
        b.mesh.visible = b.t < 1;
        b.mesh.scale.setScalar(b.size * (0.25 + 0.75 * (1 - (1 - b.t) ** 4)));
        b.mesh.material.uniforms.uT!.value = b.t;
      }
    },
  };
}
