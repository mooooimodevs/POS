import * as THREE from "three";

/*
  The island. One height grid drives the mesh, the physics, the grass, the water
  depth and the minimap, so they can never disagree. North is -Z.
*/

export const SIZE = 280;
const N = 230;
const CELL = SIZE / N;
const HALF = SIZE / 2;

export const PLACES = {
  camp: [0, 52],
  Telur: [17, 24],
  Cabai: [48, 6],
  Bawang: [101, -50],
  Beras: [-42, 50],
  Kecap: [-10, -45],
} as const;

/** The ice dragon's frozen isle, off the northwest shore. */
export const ARENA = { x: -86, z: -74, r: 18 };

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const step = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

function noise(x: number, y: number) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = (x - i) * (x - i) * (3 - 2 * (x - i));
  const v = (y - j) * (y - j) * (3 - 2 * (y - j));
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
}

/** Flat-topped hill; walls are steep enough that they have to be climbed. */
function mesa(x: number, z: number, cx: number, cz: number, radius: number, height: number) {
  const d = Math.hypot(x - cx, z - cz) + noise(x * 0.11, z * 0.11) * 2.6;
  return (1 - step(d, radius, radius + 5)) * height;
}

/** Distance to the arena, and sideways distance to the causeway that joins it to the shore. */
function toArena(x: number, z: number) {
  const far = Math.hypot(ARENA.x, ARENA.z);
  const ux = -ARENA.x / far;
  const uz = -ARENA.z / far;
  const along = (x - ARENA.x) * ux + (z - ARENA.z) * uz;
  const across = Math.abs((x - ARENA.x) * uz - (z - ARENA.z) * ux);
  return { ring: Math.hypot(x - ARENA.x, z - ARENA.z), path: along > 0 && along < 50 ? across : 99, along };
}
/** Snow cover, 0..1. */
function frost(x: number, z: number) {
  const { ring, path, along } = toArena(x, z);
  const n = noise(x * 0.2, z * 0.2) * 1.5;
  return Math.max(1 - step(ring + n, ARENA.r + 1, ARENA.r + 6), (1 - step(path + n, 3.5, 6)) * (1 - step(along, 30, 46)));
}
function shape(x: number, z: number) {
  const { ring, path } = toArena(x, z);
  const n = noise(x * 0.15 + 3, z * 0.15) * 1.6;
  return Math.max(island(x, z), -7 + 9.7 * (1 - step(ring + n, ARENA.r + 1, ARENA.r + 7)), -7 + 8.4 * (1 - step(path + n * 0.6, 3, 8)));
}

function island(x: number, z: number) {
  const r = Math.hypot(x, z);
  const edge = 92 + noise(x * 0.028 + 7, z * 0.028) * 11;
  const land = 1 - step(r, edge - 26, edge);
  let h = -7 + land * 10.2 + (noise(x * 0.03, z * 0.03) * 2.3 + noise(x * 0.075, z * 0.075) * 0.7) * land;
  h -= 9 * (1 - step(Math.hypot(x + 46, z - 14), 7, 18));
  h += mesa(x, z, 48, 6, 15, 9);
  h += mesa(x, z, -10, -45, 31, 7) + mesa(x, z, -10, -45, 20, 8.5) + mesa(x, z, -10, -45, 9.5, 9.5);
  const isle = Math.hypot(x - 101, z + 50);
  h = Math.max(h, -7 + 9.8 * (1 - step(isle + noise(x * 0.15, z * 0.15) * 2, 5, 15)));
  for (const [cx, cz] of [PLACES.camp, PLACES.Beras]) h = lerp(3.2, h, step(Math.hypot(x - cx, z - cz), 6, 15));
  return h;
}

export type Solid = { x: number; z: number; r: number; top: number };

export type World = {
  height: (x: number, z: number) => number;
  slope: (x: number, z: number, out: THREE.Vector2) => number;
  solids: Solid[];
  map: HTMLCanvasElement;
  update: (time: number, focus: THREE.Vector3) => void;
  setGrass: (share: number) => void;
  /** The cut left by Belah Cakrawala: where it starts, its heading, how long and how wide it is. */
  rift: { uRiftAt: { value: THREE.Vector2 }; uRiftDir: { value: THREE.Vector2 }; uRiftFar: { value: number }; uRiftWide: { value: number } };
  riftGlsl: string;
  /** Take the trees along the cut out of the way, or put them back. */
  part: (at: THREE.Vector3 | null, dir: THREE.Vector3) => void;
  /** 0 is day, 1 is a starry night. */
  setNight: (dark: number) => void;
};

export const toonRamp = (() => {
  let map: THREE.DataTexture | undefined;
  return () => {
    if (!map) {
      map = new THREE.DataTexture(new Uint8Array([120, 120, 178, 255, 255, 255]), 6, 1, THREE.RedFormat);
      map.minFilter = map.magFilter = THREE.NearestFilter;
      map.needsUpdate = true;
    }
    return map;
  };
})();

export const SUN = new THREE.Vector3(-0.55, 0.72, 0.42).normalize();
const HORIZON = "#cfe9f5";
const HORIZON_NIGHT = "#1b2c5c";

/** Positive inside the cut; the edge wanders so it reads as torn ground. */
const RIFT_GLSL = /* glsl */ `
  uniform vec2 uRiftAt, uRiftDir; uniform float uRiftFar, uRiftWide;
  float riftHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float riftNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(riftHash(i), riftHash(i + vec2(1, 0)), f.x), mix(riftHash(i + vec2(0, 1)), riftHash(i + vec2(1, 1)), f.x), f.y); }
  float rift(vec2 p) {
    if (uRiftWide <= 0.0) return -9.0;
    vec2 d = p - uRiftAt; float along = dot(d, uRiftDir), across = dot(d, vec2(uRiftDir.y, -uRiftDir.x));
    if (along < 0.0 || along > uRiftFar) return -9.0;
    across += (riftNoise(vec2(along * 0.45, 3.0)) - 0.5) * 1.7 + abs(fract(along * 0.31) - 0.5) * 0.7 - 0.17;
    float w = uRiftWide * (0.6 + riftNoise(vec2(along * 0.8, 9.0)) * 0.8 + along * 0.012) * smoothstep(0.0, 5.0, along) * (1.0 - smoothstep(uRiftFar * 0.7, uRiftFar, along) * 0.9);
    return min(w, 3.4) - abs(across);
  }`;

export function buildWorld(scene: THREE.Scene, props: THREE.Object3D, blades: number): World {
  const W = N + 1;
  const grid = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) grid[j * W + i] = shape(i * CELL - HALF, j * CELL - HALF);

  const at = (i: number, j: number) => grid[THREE.MathUtils.clamp(j, 0, N) * W + THREE.MathUtils.clamp(i, 0, N)] ?? -7;
  // Same two triangles per cell as the mesh below.
  const height = (x: number, z: number) => {
    const u = (x + HALF) / CELL;
    const v = (z + HALF) / CELL;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const b = at(i + 1, j);
    const c = at(i, j + 1);
    if (fx + fz < 1) {
      const a = at(i, j);
      return a + fx * (b - a) + fz * (c - a);
    }
    const d = at(i + 1, j + 1);
    return d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
  };
  const slope = (x: number, z: number, out: THREE.Vector2) => {
    out.set((height(x + 0.7, z) - height(x - 0.7, z)) / 1.4, (height(x, z + 0.7) - height(x, z - 0.7)) / 1.4);
    return out.length();
  };

  // ---- ground
  const pos = new Float32Array(W * W * 3);
  const col = new Float32Array(W * W * 3);
  const info = new Float32Array(W * W * 4); // height, grass amount
  const tint = new Uint8Array(W * W * 4);
  const grad = new THREE.Vector2();
  const c = new THREE.Color();
  const tones = ["#79b84a", "#a3cc55", "#eed9a0", "#8d8a86", "#a89f92", "#5f9e4a", "#eaf5fc"].map((t) => new THREE.Color(t));
  const [grass, grassDry, sand, rock, rockLight, grassDeep, white] = tones as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  const rockTone = new THREE.Color();
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const x = i * CELL - HALF;
      const z = j * CELL - HALF;
      const h = grid[k] ?? 0;
      const s = slope(x, z, grad);
      const n = noise(x * 0.06, z * 0.06);
      c.copy(grass).lerp(n > 0 ? grassDry : grassDeep, Math.abs(n) * 0.8);
      const beach = 1 - step(h + n * 0.3, 0.9, 1.5);
      c.lerp(sand, beach);
      const cliff = step(s, 0.85, 1.15);
      rockTone.copy(rock).lerp(rockLight, 0.5 + 0.5 * Math.sin(h * 1.9 + n * 3));
      c.lerp(rockTone, cliff);
      const path = 1 - step(Math.hypot(x, z - 52), 3, 5.5);
      c.lerp(sand, path * 0.8);
      const ice = frost(x, z);
      c.lerp(white, ice * 0.95);
      pos.set([x, h, z], k * 3);
      col.set([c.r, c.g, c.b], k * 3);
      info.set([h, (1 - beach) * (1 - cliff) * (1 - path) * (1 - step(ice, 0, 0.4)), 0, 0], k * 4);
      const hex = c.getHex();
      tint.set([hex >> 16, (hex >> 8) & 255, hex & 255, 255], k * 4);
    }
  const index = new Uint32Array(N * N * 6);
  for (let j = 0, q = 0; j < N; j++)
    for (let i = 0; i < N; i++, q += 6) {
      const a = j * W + i;
      index.set([a, a + W, a + 1, a + 1, a + W, a + W + 1], q);
    }
  const ground = new THREE.BufferGeometry();
  ground.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  ground.setAttribute("color", new THREE.BufferAttribute(col, 3));
  ground.setIndex(new THREE.BufferAttribute(index, 1));
  ground.computeVertexNormals();
  const rift: World["rift"] = { uRiftAt: { value: new THREE.Vector2() }, uRiftDir: { value: new THREE.Vector2(0, 1) }, uRiftFar: { value: 0 }, uRiftWide: { value: 0 } };
  const landMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
  landMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, rift);
    // Painted rock layers on the cliffs, soft mottling on the grass.
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt; varying float vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position; vUp = normal.y;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt; varying float vUp;${RIFT_GLSL}
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float torn = rift(vAt.xz);
        if (torn > 0.0) discard;
        diffuseColor.rgb *= 1.0 - 0.7 * smoothstep(-1.1, 0.0, torn);
        float wall = smoothstep(0.80, 0.66, vUp);
        float along = vAt.x * 0.8 + vAt.z * 0.6, across = vAt.z * 0.8 - vAt.x * 0.6;
        vec2 face = vec2(along + across * 0.7, vAt.y);
        float layer = vn(vec2(face.x * 0.35, face.y * 1.5 + vn(face * 0.5) * 2.0));
        float chip = vn(vec2(face.x * 1.7, face.y * 3.2));
        float rockTone = 0.74 + 0.26 * smoothstep(0.38, 0.44, layer) + 0.16 * smoothstep(0.60, 0.65, layer) - 0.16 * smoothstep(0.66, 0.70, chip);
        float turf = 0.94 + 0.10 * smoothstep(0.45, 0.55, vn(vAt.xz * 0.6));
        diffuseColor.rgb *= mix(turf, rockTone, wall);`,
      );
  };
  const land = new THREE.Mesh(ground, landMat);
  land.receiveShadow = true;
  scene.add(land);

  const infoMap = new THREE.DataTexture(info, W, W, THREE.RGBAFormat, THREE.FloatType);
  infoMap.needsUpdate = true;
  const tintMap = new THREE.DataTexture(tint, W, W);
  tintMap.colorSpace = THREE.SRGBColorSpace;
  tintMap.minFilter = tintMap.magFilter = THREE.LinearFilter;
  tintMap.needsUpdate = true;

  const shared = { uTime: { value: 0 }, uNight: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uInfo: { value: infoMap }, uTint: { value: tintMap } };
  const SAMPLE = /* glsl */ `
    uniform sampler2D uInfo;
    vec4 info(vec2 p) {
      vec2 g = clamp((p + ${HALF.toFixed(1)}) / ${CELL.toFixed(6)}, 0.0, ${(N - 0.001).toFixed(3)});
      ivec2 i = ivec2(g); vec2 f = fract(g);
      return mix(mix(texelFetch(uInfo, i, 0), texelFetch(uInfo, i + ivec2(1, 0), 0), f.x),
                 mix(texelFetch(uInfo, i + ivec2(0, 1), 0), texelFetch(uInfo, i + ivec2(1, 1), 0), f.x), f.y);
    }`;

  // ---- grass: a square patch of blades that wraps around the player
  const PATCH = 46;
  const blade = new THREE.InstancedBufferGeometry();
  blade.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.05, 0, 0, 0.05, 0, 0, -0.035, 0.5, 0, 0.035, 0.5, 0, 0, 1, 0]), 3));
  blade.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const seeds = new Float32Array(blades * 4);
  for (let i = 0; i < blades; i++) seeds.set([Math.random() * PATCH, Math.random() * PATCH, Math.random() * 6.283, 0.55 + Math.random() * 0.6], i * 4);
  blade.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  blade.instanceCount = blades;
  const grassMat = new THREE.MeshToonMaterial({ gradientMap: toonRamp(), side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, rift);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 aSeed; varying vec3 vBlade; uniform float uTime; uniform vec3 uFocus; uniform sampler2D uTint;${SAMPLE}${RIFT_GLSL}`)
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        vec2 rel = mod(aSeed.xy - uFocus.xz, ${PATCH.toFixed(1)}) - ${(PATCH / 2).toFixed(1)};
        vec2 root = uFocus.xz + rel;
        vec4 g = info(root);
        float far = smoothstep(${(PATCH / 2).toFixed(1)}, ${(PATCH / 2 - 7).toFixed(1)}, length(rel));
        float size = aSeed.w * far * smoothstep(0.55, 0.95, g.y) * 0.62 * (1.0 - smoothstep(-0.7, -0.2, rift(root)));
        vec2 dir = vec2(cos(aSeed.z), sin(aSeed.z));
        float gust = sin(root.x * 0.35 + root.y * 0.22 + uTime * 1.9) * 0.5 + sin(root.x * 1.3 + uTime * 3.1) * 0.18 + 0.35;
        vec2 away = rel / max(length(rel), 0.001) * smoothstep(1.1, 0.2, length(rel)) * smoothstep(1.5, 0.3, abs(uFocus.y - g.x)) * 0.9;
        float bend = position.y * position.y;
        vec3 transformed = vec3(root.x, g.x - 0.03, root.y) + vec3(dir.x, 0.0, dir.y) * position.x * step(0.01, size) * 1.25;
        transformed.y += position.y * size * (1.0 - length(away) * 0.6);
        transformed.xz += (vec2(0.8, 0.45) * gust * 0.34 + dir.yx * 0.16 + away) * bend * size;
        vBlade = texture2D(uTint, (root + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)}).rgb * (0.86 + 0.5 * position.y + gust * 0.12 * position.y);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBlade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vBlade;")
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
  };
  const meadow = new THREE.Mesh(blade, grassMat);
  meadow.frustumCulled = false;
  meadow.receiveShadow = true;
  scene.add(meadow);

  // ---- water
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { ...shared, ...rift, uFog: { value: new THREE.Color(HORIZON) }, uSun: { value: SUN } },
      vertexShader: `varying vec3 vPos; void main() { vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vPos; uniform float uTime, uNight; uniform vec3 uFog, uSun;${SAMPLE}${RIFT_GLSL}
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cells(vec2 p) {
          vec2 i = floor(p), f = fract(p); float d = 1.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(x, y); float r = h2(i + o);
            d = min(d, length(o + 0.5 + 0.38 * vec2(sin(uTime * 0.7 + r * 6.3), cos(uTime * 0.6 + r * 11.0)) - f));
          }
          return d;
        }
        void main() {
          float torn = rift(vPos.xz);
          if (torn > 0.0) discard;
          bool open = max(abs(vPos.x), abs(vPos.z)) > ${(HALF - 1).toFixed(1)};
          float depth = open ? 7.0 : -info(vPos.xz).x;
          // the sheet of water that lies under the land must not show through the cut
          if (torn > -5.0 && depth < 0.0) discard;
          float dist = length(cameraPosition - vPos);
          vec3 view = (cameraPosition - vPos) / dist;
          vec3 color = mix(vec3(0.10, 0.66, 0.70), vec3(0.015, 0.20, 0.47), smoothstep(0.2, 6.0, depth));
          float near = smoothstep(130.0, 20.0, dist);
          float c = cells(vPos.xz * 0.42);
          color += vec3(0.25, 0.42, 0.42) * smoothstep(0.62, 0.78, c) * near * 0.55;
          color = mix(color, vec3(0.55, 0.80, 0.92), pow(1.0 - max(view.y, 0.0), 4.0) * 0.6);
          float wash = sin(depth * 5.0 - uTime * 1.6 + c * 1.5) * 0.5 + 0.5;
          float foam = smoothstep(0.32, 0.12, depth) + smoothstep(1.1, 0.2, depth) * smoothstep(0.80, 0.95, wash);
          color = mix(color, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.85);
          color = mix(color, vec3(1.0), smoothstep(-1.6, -0.1, torn) * 0.8);
          color *= mix(vec3(1.0), vec3(0.20, 0.27, 0.48), uNight);
          color = mix(color, uFog, smoothstep(120.0, 480.0, dist));
          gl_FragColor = vec4(color, open ? 1.0 : clamp(0.55 + depth * 0.16 + foam, 0.0, 0.97));
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(sea);

  // ---- sky
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(800, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTime: shared.uTime, uNight: shared.uNight, uFog: { value: new THREE.Color(HORIZON) }, uSun: { value: SUN } },
      vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform float uTime, uNight; uniform vec3 uFog, uSun;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        float puff(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1) * 0.27 + vn(p * 4.3) * 0.18; }
        void main() {
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.0);
          vec3 color = mix(uFog, vec3(0.10, 0.36, 0.80), pow(smoothstep(0.0, 0.75, up), 0.62));
          float s = max(dot(d, uSun), 0.0);
          color += vec3(1.0, 0.82, 0.5) * (pow(s, 24.0) * 0.28 + smoothstep(0.9988, 0.9993, s));
          vec2 p = d.xz / (up + 0.16) * 1.15 + uTime * 0.006;
          float n = puff(p);
          float cloud = smoothstep(0.52, 0.60, n) * smoothstep(0.03, 0.18, up);
          float lit = smoothstep(-0.03, 0.07, n - puff(p + uSun.xz * 0.16));
          color = mix(color, mix(vec3(0.66, 0.79, 0.92), vec3(1.0), lit), cloud * 0.92);
          if (uNight > 0.0) {
            vec3 dark = mix(vec3(0.030, 0.065, 0.20), vec3(0.004, 0.010, 0.050), smoothstep(0.0, 0.6, up));
            dark += vec3(0.05, 0.09, 0.22) * smoothstep(0.45, 0.8, puff(d.xz * 2.0 + d.y * 3.0)) * smoothstep(0.0, 0.3, up);
            vec2 g = vec2(atan(d.z, d.x) * 34.0, d.y * 48.0), o = fract(g) - 0.5;
            float r = h2(floor(g));
            dark += vec3(0.85, 0.92, 1.0) * step(0.80, r) * smoothstep(0.02 + 0.14 * fract(r * 37.0), 0.0, length(o)) * smoothstep(0.02, 0.2, up) * (0.7 + 0.3 * sin(uTime * 3.0 + r * 90.0));
            color = mix(color, dark, uNight);
          }
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);
  const fog = new THREE.Fog(HORIZON, 70, 330);
  scene.fog = fog;
  const day = new THREE.Color(HORIZON);
  const dusk = new THREE.Color(HORIZON_NIGHT);

  // ---- trees, rocks, ruins
  const solids: Solid[] = [];
  const planted: { mesh: THREE.InstancedMesh; spots: THREE.Matrix4[] }[] = [];
  let seed = 3;
  const rnd = () => hash(seed++, 9.7);
  const scatter = (name: string, count: number, place: () => [number, number, number] | null, radius: number, tall: number) => {
    const spots: THREE.Matrix4[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let tries = 0; spots.length < count && tries < count * 30; tries++) {
      const p = place();
      if (!p) continue;
      const [x, z, scale] = p;
      const y = height(x, z);
      if (solids.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + radius * scale + 1.6)) continue;
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6.283), new THREE.Vector3(scale, scale, scale)));
      solids.push({ x, z, r: radius * scale, top: y + tall * scale });
    }
    props.getObjectByName(name)?.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mesh = new THREE.InstancedMesh(o.geometry as THREE.BufferGeometry, o.material as THREE.Material, spots.length);
      spots.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      planted.push({ mesh, spots });
    });
  };
  const clear = (x: number, z: number, gap: number) => Object.values(PLACES).every(([a, b]) => Math.hypot(x - a, z - b) > gap);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    const spot: [number, number, number] = [PLACES.Kecap[0] + Math.cos(a) * 6.4, PLACES.Kecap[1] + Math.sin(a) * 6.4, i % 3 === 1 ? 0.75 : 1];
    scatter("Pillar", 1, () => spot, 0.6, 3.6);
  }
  const wild = (gap: number, least: number, steep: number, small: number, big: number) => (): [number, number, number] | null => {
    const x = (rnd() - 0.5) * 230;
    const z = (rnd() - 0.5) * 210;
    // the dragon's ice stays bare
    if (frost(x, z) > 0 && island(x, z) <= least) return null;
    return height(x, z) > least && slope(x, z, grad) < steep && clear(x, z, gap) ? [x, z, small + rnd() * (big - small)] : null;
  };
  scatter("TreeA", 95, wild(9, 1.6, 0.6, 0.8, 1.35), 0.32, 3.4);
  scatter("TreeB", 60, wild(9, 1.9, 0.6, 0.85, 1.4), 0.32, 4.4);
  scatter("Rock", 60, wild(6, -1.5, 0.8, 0.5, 1.5), 0.75, 0.55);

  // ---- minimap picture
  const map = document.createElement("canvas");
  map.width = map.height = W;
  const ctx = map.getContext("2d");
  if (ctx) {
    const image = ctx.createImageData(W, W);
    for (let k = 0; k < W * W; k++) {
      const h = grid[k] ?? 0;
      if (h < 0) image.data.set(h > -1.6 ? [120, 205, 214, 255] : [64, 140, 196, 255], k * 4);
      else {
        const shade = 0.82 + Math.min(h, 30) * 0.011;
        for (let q = 0; q < 3; q++) image.data[k * 4 + q] = (tint[k * 4 + q] ?? 0) * shade;
        image.data[k * 4 + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  return {
    height,
    slope,
    solids,
    map,
    setGrass: (share) => {
      blade.instanceCount = Math.round(blades * share);
    },
    rift,
    riftGlsl: RIFT_GLSL,
    part: (at, dir) => {
      const gone = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const { mesh, spots } of planted) {
        spots.forEach((m, i) => {
          const dx = (m.elements[12] ?? 0) - (at?.x ?? 0);
          const dz = (m.elements[14] ?? 0) - (at?.z ?? 0);
          const along = dx * dir.x + dz * dir.z;
          const hit = at && along > -1 && Math.abs(dx * dir.z - dz * dir.x) < 2.6 + along * 0.02;
          mesh.setMatrixAt(i, hit ? gone : m);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    setNight: (dark) => {
      shared.uNight.value = dark;
      fog.color.lerpColors(day, dusk, dark);
      sea.material.uniforms.uFog!.value.copy(fog.color);
    },
    update: (time, focus) => {
      shared.uTime.value = time;
      shared.uFocus.value.copy(focus);
      sky.position.copy(focus);
      sea.position.set(focus.x, 0, focus.z);
    },
  };
}
