import * as THREE from "three";
import { addLow, byDistance, release } from "./lod";
import { createOcclusion } from "./occlusion";

/*
  The island. One height grid drives the mesh, the physics, the grass, the water
  depth and the minimap, so they can never disagree. North is -Z.
*/

export const SIZE = 280;
const N = 288;
/** The land is drawn in square tiles so the parts out of view cost nothing. */
const TILE = 36;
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

/** The chess queen's isle off the southeast shore: 8x8 squares, lined up with the axes. */
export const BOARD = { x: 80, z: 78, cell: 4, half: 16 };
const MARBLE = 2.6;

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
/** Paving around the board and its causeway, 0..1; and how far the ground is leveled for the board. */
function court(x: number, z: number) {
  const dx = x - BOARD.x;
  const dz = z - BOARD.z;
  const out = Math.max(Math.abs(dx), Math.abs(dz)) - BOARD.half;
  const far = Math.hypot(BOARD.x, BOARD.z);
  const along = -(dx * BOARD.x + dz * BOARD.z) / far;
  const path = along > 0 && along < 46 ? Math.abs(dx * BOARD.z - dz * BOARD.x) / far : 99;
  return { flat: 1 - step(out, 2.8, 8.5), path, paved: Math.max(1 - step(out, 3, 6), (1 - step(path, 2.6, 4)) * (1 - step(along, 38, 46))) };
}
function shape(x: number, z: number) {
  const { flat, path } = court(x, z);
  return lerp(Math.max(shore(x, z), -7 + 9 * (1 - step(path, 3, 8))), MARBLE, flat);
}

function shore(x: number, z: number) {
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

/** The two boss isles, under the sea until the story raises them. */
export type Isle = "naga" | "ratu";
/** From the sea floor to their ground, in meters. */
export const ISLE_RISE = { naga: 9.7, ratu: 9.6 } satisfies Record<Isle, number>;

export type Solid = { x: number; z: number; r: number; top: number };

export type World = {
  height: (x: number, z: number) => number;
  slope: (x: number, z: number, out: THREE.Vector2) => number;
  solids: Solid[];
  map: HTMLCanvasElement;
  update: (time: number, focus: THREE.Vector3, camera: THREE.Camera) => void;
  /** Share of the grass blades, and how close a tree must be for full detail and a shadow. */
  setDetail: (grass: number, trees: number) => void;
  /** The cut left by Belah Cakrawala: where it starts, its heading, how long and how wide it is. */
  rift: { uRiftAt: { value: THREE.Vector2 }; uRiftDir: { value: THREE.Vector2 }; uRiftFar: { value: number }; uRiftWide: { value: number } };
  riftGlsl: string;
  /** Take the trees along the cut out of the way, or put them back. */
  part: (at: THREE.Vector3 | null, dir: THREE.Vector3) => void;
  /** What the land hides from the camera. */
  occlusion: ReturnType<typeof createOcclusion>;
  /** Lift a boss isle out of the sea: 0 is open water, 1 is all of it. Height, water, grass and minimap follow. */
  raise: (isle: Isle, up: number) => void;
  /** 0 is day, 1 is a starry night. */
  setNight: (dark: number) => void;
};

export const toonRamp = (() => {
  let map: THREE.DataTexture | undefined;
  return () => {
    if (!map) {
      // three soft steps: shadow, half light, full light
      const tones = Uint8Array.from({ length: 128 }, (_, i) => {
        const x = i / 127;
        return 104 + step(x, 0.34, 0.48) * 62 + step(x, 0.48, 0.62) * 52 + step(x, 0.66, 0.92) * 37;
      });
      map = new THREE.DataTexture(tones, 128, 1, THREE.RedFormat);
      map.minFilter = map.magFilter = THREE.LinearFilter;
      map.needsUpdate = true;
    }
    return map;
  };
})();

/** Light caught on the edges against the sky, and a soft highlight from the sun on shiny things. */
export function polish<T extends THREE.MeshToonMaterial>(mat: T, gloss: number | "vertex" = 0): T {
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `vec3 eyeward = normalize(vViewPosition);
      float skyward = smoothstep(-0.4, 0.7, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
      float edge = pow(1.0 - saturate(dot(normal, eyeward)), 3.0);
      outgoingLight += (diffuseColor.rgb * 0.7 + 0.06) * edge * skyward * 0.75;
      #if NUM_DIR_LIGHTS > 0
        float shine = pow(saturate(dot(normal, normalize(directionalLights[0].direction + eyeward))), 48.0);
        outgoingLight += directionalLights[0].color * smoothstep(0.15, 0.75, shine) * ${gloss === "vertex" ? "vColor.a" : gloss.toFixed(2)} * 0.32;
      #endif
      #include <opaque_fragment>`,
    );
    // one material for many colors: the faint glow has to follow the color of each vertex
    if (gloss === "vertex") s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor.rgb;");
  };
  mat.customProgramCacheKey = () => `polish${gloss}`;
  return mat;
}

/** Random dots baked into a small picture. One lookup replaces four hashes per layer of clouds, rock and turf. */
const noiseMap = () => {
  const map = new THREE.DataTexture(Uint8Array.from({ length: 65536 }, (_, i) => hash(i % 256, i >> 8) * 256), 256, 256, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
};
const NOISE_GLSL = /* glsl */ `
  uniform sampler2D uNoise;
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); return texture2D(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0).r; }`;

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

/** Two triangles for each cell of an n by n square, in a grid `wide` vertices across. */
function cells(n: number, wide: number) {
  const index = new Uint32Array(n * n * 6);
  for (let j = 0, q = 0; j < n; j++)
    for (let i = 0; i < n; i++, q += 6) {
      const a = j * wide + i;
      index.set([a, a + wide, a + 1, a + 1, a + wide, a + wide + 1], q);
    }
  return index;
}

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
  const info = new Uint16Array(W * W * 2); // height, grass amount
  const lawn = new Float32Array(W * W);
  const half = THREE.DataUtils.toHalfFloat;
  const tint = new Uint8Array(W * W * 4);
  const grad = new THREE.Vector2();
  const c = new THREE.Color();
  const tones = ["#79b84a", "#a3cc55", "#eed9a0", "#8d8a86", "#a89f92", "#5f9e4a", "#eaf5fc"].map((t) => new THREE.Color(t));
  const [grass, grassDry, sand, rock, rockLight, grassDeep, white] = tones as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  const rockTone = new THREE.Color();
  const marble = new THREE.Color("#d8cbb4");
  const squareDark = new THREE.Color("#2f3140");
  const squareLight = new THREE.Color("#f1e6d0");
  /** Color and grass of one point; `bare` leaves the boss isles out. */
  const paint = (k: number, bare: boolean) => {
    const x = (k % W) * CELL - HALF;
    const z = Math.floor(k / W) * CELL - HALF;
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
    const ice = bare ? 0 : frost(x, z);
    const paved = bare ? 0 : court(x, z).paved;
    c.lerp(marble, paved * 0.9);
    const bi = Math.floor((x - BOARD.x + BOARD.half) / BOARD.cell);
    const bj = Math.floor((z - BOARD.z + BOARD.half) / BOARD.cell);
    // under the board, for the minimap
    if (!bare && bi >= 0 && bj >= 0 && bi < 8 && bj < 8) c.copy((bi + bj) % 2 ? squareLight : squareDark);
    c.lerp(white, ice * 0.95);
    pos.set([x, h, z], k * 3);
    col.set([c.r, c.g, c.b], k * 3);
    lawn[k] = (1 - beach) * (1 - cliff) * (1 - path) * (1 - step(ice, 0, 0.4)) * (1 - step(paved, 0, 0.4));
    info.set([half(h), half(lawn[k]!)], k * 2);
    const hex = c.getHex();
    tint.set([hex >> 16, (hex >> 8) & 255, hex & 255, 255], k * 4);
  };
  const leanings = () => {
    const ground = new THREE.BufferGeometry();
    ground.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    ground.setIndex(new THREE.BufferAttribute(cells(N, W), 1));
    ground.computeVertexNormals();
    return ground.getAttribute("normal");
  };
  // ---- first the land without the boss isles; only the points they change are kept
  const whole = grid.slice();
  const isles: Record<Isle, number[]> = { naga: [], ratu: [] };
  for (let k = 0; k < W * W; k++) {
    const x = (k % W) * CELL - HALF;
    const z = Math.floor(k / W) * CELL - HALF;
    const h = island(x, z);
    if (Math.abs(h - whole[k]!) > 1e-4 || frost(x, z) > 0 || court(x, z).paved > 0) isles[z < 0 ? "naga" : "ratu"].push(k);
    grid[k] = h;
  }
  const changed = [...isles.naga, ...isles.ratu];
  for (let k = 0; k < W * W; k++) paint(k, true);
  const bare = { grid: grid.slice(), col: col.slice(), tint: tint.slice(), lawn: lawn.slice(), up: leanings() };
  grid.set(whole);
  for (const k of changed) paint(k, false);
  const noise256 = { value: noiseMap() };
  const rift: World["rift"] = { uRiftAt: { value: new THREE.Vector2() }, uRiftDir: { value: new THREE.Vector2(0, 1) }, uRiftFar: { value: 0 }, uRiftWide: { value: 0 } };
  /** How far each isle is under: x for the dragon's in the north, y for the queen's in the south. */
  const uSunk = { value: new THREE.Vector2() };
  const landMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
  landMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, rift, { uNoise: noise256, uSunk });
    // Painted rock layers on the cliffs, soft mottling on the grass.
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt; varying float vUp; uniform vec2 uSunk; attribute float aDrop; attribute vec3 aBareUp; attribute vec4 aBare;")
      // tiles without an isle lack these attributes, which then read 0, 0, 0, 1
      .replace("#include <color_vertex>", "#include <color_vertex>\nfloat sunk = (modelMatrix * vec4(position, 1.0)).z < 0.0 ? uSunk.x : uSunk.y; float swap = sunk * (1.0 - aBare.a);\nvColor.rgb = mix(vColor.rgb, aBare.rgb, swap);")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, aBareUp, swap));")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y -= aDrop * sunk; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vUp = objectNormal.y;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt; varying float vUp;${RIFT_GLSL}${NOISE_GLSL}`,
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

  // ---- the chess board: crisp squares and a gilded frame just above the leveled ground
  const boardAt: number[] = [];
  const boardInk: number[] = [];
  const slab = (x0: number, z0: number, x1: number, z1: number, ink: THREE.Color) => {
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]] as const) {
      boardAt.push(x, 0, z);
      boardInk.push(ink.r, ink.g, ink.b);
    }
  };
  const { half: B, cell: Q } = BOARD;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) slab(i * Q - B, j * Q - B, (i + 1) * Q - B, (j + 1) * Q - B, (i + j) % 2 ? squareLight : squareDark);
  for (const [inner, outer, ink] of [[B, B + 0.35, new THREE.Color("#d9a441")], [B + 0.35, B + 0.95, new THREE.Color("#4a2f22")]] as const) {
    slab(-outer, -outer, outer, -inner, ink);
    slab(-outer, inner, outer, outer, ink);
    slab(-outer, -inner, -inner, inner, ink);
    slab(inner, -inner, outer, inner, ink);
  }
  const boardGeo = new THREE.BufferGeometry();
  boardGeo.setAttribute("position", new THREE.Float32BufferAttribute(boardAt, 3));
  boardGeo.setAttribute("color", new THREE.Float32BufferAttribute(boardInk, 3));
  boardGeo.computeVertexNormals();
  const boardMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  boardMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, rift, { uNoise: noise256 });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vAt;${RIFT_GLSL}${NOISE_GLSL}`).replace(
      "#include <color_fragment>",
      `#include <color_fragment>
        if (rift(vAt.xz) > 0.0) discard;
        // marble veins, a different slice in every square
        vec2 tile = floor((vAt.xz - vec2(${(BOARD.x - B).toFixed(1)}, ${(BOARD.z - B).toFixed(1)})) / ${Q.toFixed(1)});
        vec2 q = vAt.xz * 0.55 + tile * 7.3;
        float vein = smoothstep(0.07, 0.0, abs(vn(q + vn(q * 2.1) * 1.6) - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.56, 0.52), vein * 0.28);`,
    );
  };
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(BOARD.x, MARBLE + 0.03, BOARD.z);
  board.receiveShadow = true;
  scene.add(board);

  const infoMap = new THREE.DataTexture(info, W, W, THREE.RGFormat, THREE.HalfFloatType);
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
        vBlade = texture2D(uTint, (root + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)}).rgb * (0.70 + 0.66 * position.y + gust * 0.12 * position.y);`,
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
      uniforms: { ...shared, ...rift, uNoise: noise256, uFog: { value: new THREE.Color(HORIZON) }, uSun: { value: SUN } },
      vertexShader: `varying vec3 vPos; void main() { vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vPos; uniform float uTime, uNight; uniform vec3 uFog, uSun; uniform sampler2D uNoise;${SAMPLE}${RIFT_GLSL}
        float h2(vec2 p) { return texelFetch(uNoise, ivec2(p) & 255, 0).r; }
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
      uniforms: { uTime: shared.uTime, uNight: shared.uNight, uNoise: noise256, uFog: { value: new THREE.Color(HORIZON) }, uSun: { value: SUN } },
      vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform float uTime, uNight; uniform vec3 uFog, uSun;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }${NOISE_GLSL}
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
  // after everything solid, so covered sky is never shaded
  sky.renderOrder = 1;
  sky.frustumCulled = false;
  scene.add(sky);
  const fog = new THREE.Fog(HORIZON, 70, 330);
  scene.fog = fog;
  const day = new THREE.Color(HORIZON);
  const dusk = new THREE.Color(HORIZON_NIGHT);

  // ---- trees, rocks, ruins
  const solids: Solid[] = [];
  /** Trees come in two versions: a detailed one near the hero, which also casts shadows, and a light one farther away. */
  let nearBy = 34;
  const occlusion = createOcclusion(height);
  const planted: { spots: THREE.Matrix4[]; cut: boolean[]; /** What each spot was last drawn as: 0 not at all, 1 near, 2 far. */ drawn: Uint8Array; buried: Uint8Array; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] }[] = [];
  const view = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  /** Only what the camera sees is drawn. Near ones get a wide margin, because their shadow can reach into view. */
  const sortTrees = (focus: THREE.Vector3, camera: THREE.Camera, sure: boolean) => {
    view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of planted) {
      let changed = false;
      p.spots.forEach((m, i) => {
        const e = m.elements;
        const size = e[5]!;
        const near = Math.hypot(e[12]! - focus.x, e[14]! - focus.z) < nearBy;
        ball.center.set(e[12]!, e[13]! + 2.4 * size, e[14]!);
        ball.radius = 3.6 * size + (near ? 6 : 0);
        if (!sure || near) p.buried[i] = 0;
        else if (occlusion.due(i)) p.buried[i] = Number(occlusion.hides(e[12]!, e[13]! + 5.2 * size, e[14]!, 2.6 * size));
        const as = p.cut[i] || p.buried[i] || !view.intersectsSphere(ball) ? 0 : near || !p.far.length ? 1 : 2;
        if (p.drawn[i] === as) return;
        p.drawn[i] = as;
        changed = true;
      });
      if (!changed) continue;
      let close = 0;
      let away = 0;
      p.spots.forEach((m, i) => {
        if (!p.drawn[i]) return;
        const isNear = p.drawn[i] === 1;
        const slot = isNear ? close++ : away++;
        for (const mesh of isNear ? p.near : p.far) mesh.setMatrixAt(slot, m);
      });
      for (const mesh of [...p.near, ...p.far]) {
        mesh.count = p.near.includes(mesh) ? close : away;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
  let seed = 3;
  const rnd = () => hash(seed++, 9.7);
  // a material used by both batches and single meshes makes three.js look its shader up again on every switch
  const batched = new Map<THREE.Material, THREE.Material>();
  const forBatch = (mat: THREE.Material) => {
    let own = batched.get(mat);
    if (!own) {
      own = mat.clone();
      own.shadowSide = mat.shadowSide;
      own.onBeforeCompile = mat.onBeforeCompile;
      own.customProgramCacheKey = mat.customProgramCacheKey;
      batched.set(mat, own);
    }
    return own;
  };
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
    const batches = (from: string, shadows: boolean) => {
      const made: THREE.InstancedMesh[] = [];
      props.getObjectByName(from)?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        addLow(o.geometry as THREE.BufferGeometry, 0.4, 0.03);
        const mesh = new THREE.InstancedMesh(o.geometry as THREE.BufferGeometry, forBatch(o.material as THREE.Material), spots.length);
        mesh.castShadow = shadows;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // near trees in full, their shadows coarse
        byDistance(mesh, Infinity);
        scene.add(mesh);
        made.push(mesh);
      });
      return made;
    };
    planted.push({ spots, cut: spots.map(() => false), drawn: new Uint8Array(spots.length).fill(9), buried: new Uint8Array(spots.length), near: batches(name, true), far: batches(`${name}Far`, false) });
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
    if ((frost(x, z) > 0 && island(x, z) <= least) || court(x, z).paved > 0) return null;
    // nothing may stand on ground that is not always there
    const k = Math.round((z + HALF) / CELL) * W + Math.round((x + HALF) / CELL);
    if (Math.abs(whole[k]! - bare.grid[k]!) > 0.05) return null;
    return height(x, z) > least && slope(x, z, grad) < steep && clear(x, z, gap) ? [x, z, small + rnd() * (big - small)] : null;
  };
  scatter("TreeA", 95, wild(9, 1.6, 0.6, 0.8, 1.35), 0.32, 3.4);
  scatter("TreeB", 60, wild(9, 1.9, 0.6, 0.85, 1.4), 0.32, 4.4);
  scatter("Rock", 60, wild(6, -1.5, 0.8, 0.5, 1.5), 0.75, 0.55);

  // ---- minimap picture
  const map = document.createElement("canvas");
  map.width = map.height = W;
  const ctx = map.getContext("2d");
  const image = ctx?.createImageData(W, W);
  const draw = (k: number, h: number, ink: Uint8Array) => {
    if (!image) return;
    if (h < 0) return image.data.set(h > -1.6 ? [120, 205, 214, 255] : [64, 140, 196, 255], k * 4);
    const lit = 0.82 + Math.min(h, 30) * 0.011;
    for (let q = 0; q < 3; q++) image.data[k * 4 + q] = (ink[k * 4 + q] ?? 0) * lit;
    image.data[k * 4 + 3] = 255;
  };
  /** Colors as they were before the shade goes in, which the small map does without. */
  const inks = [bare.tint.slice(), tint.slice()] as const;
  for (let k = 0; k < W * W; k++) draw(k, grid[k] ?? 0, inks[1]);

  // ---- shade painted into the land and the grass: hills block the sun, hollows and tree feet are darker
  const shade = new Float32Array(W * W).fill(1);
  const run = Math.hypot(SUN.x, SUN.z);
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const h = grid[k] ?? 0;
      if (h < -2) continue;
      let blocked = 0;
      for (let far = 2; far < 34 && blocked < 1; far += 1.4) {
        const over = at(Math.round(i + ((SUN.x / run) * far) / CELL), Math.round(j + ((SUN.z / run) * far) / CELL)) - h - 0.3 - (far * SUN.y) / run;
        blocked = Math.max(blocked, Math.min(1, over / 1.6));
      }
      let hollow = 0;
      for (let a = 0; a < 8; a++)
        for (const r of [2, 5]) hollow += (at(i + Math.round(Math.cos(a * 0.785) * r), j + Math.round(Math.sin(a * 0.785) * r)) - h) / r / 16;
      shade[k] = (1 - blocked * 0.34) * (1 - THREE.MathUtils.clamp(hollow * 0.9, 0, 0.42));
    }
  for (const o of solids) {
    const reach = o.r + 1.3;
    const ci = Math.round((o.x + HALF) / CELL);
    const cj = Math.round((o.z + HALF) / CELL);
    const span = Math.ceil(reach / CELL);
    for (let j = Math.max(0, cj - span); j <= Math.min(N, cj + span); j++)
      for (let i = Math.max(0, ci - span); i <= Math.min(N, ci + span); i++) {
        const d = Math.hypot(i * CELL - HALF - o.x, j * CELL - HALF - o.z);
        shade[j * W + i]! *= 1 - 0.38 * (1 - step(d, o.r * 0.6, reach));
      }
  }
  for (let k = 0; k < W * W; k++) {
    const dark = 1 - (shade[k] ?? 1);
    // shadows lean cool instead of going gray
    [1, 0.95, 0.8].forEach((share, q) => {
      for (const c of [col, bare.col]) c[k * 3 + q]! *= 1 - dark * share;
      // the grass picture is stored in sRGB, where the same darkening is a gentler step
      for (const c of [tint, bare.tint]) c[k * 4 + q] = (c[k * 4 + q] ?? 0) * (1 - dark * share) ** 0.45;
    });
  }

  // ---- the land itself, in square tiles with their own vertices: small indices, and a coarse version for the distance
  const up = leanings();
  const moved = new Uint8Array(W * W);
  for (const k of changed) moved[k] = 1;
  const side = TILE + 1;
  const tiles: { land: THREE.Mesh; box: THREE.Box3; buried: boolean }[] = [];
  for (let tj = 0; tj < N; tj += TILE)
    for (let ti = 0; ti < N; ti += TILE) {
      const spot = new Float32Array(side * side * 3);
      const lean = new Int8Array(side * side * 4);
      const ink = new Uint16Array(side * side * 4);
      const drop = new Float32Array(side * side);
      const bareUp = new Int8Array(side * side * 4);
      const bareInk = new Uint16Array(side * side * 4).fill(65535);
      let isle = false;
      for (let v = 0; v < side * side; v++) {
        const k = (tj + Math.floor(v / side)) * W + ti + (v % side);
        spot.set(pos.subarray(k * 3, k * 3 + 3), v * 3);
        lean.set([up.getX(k), up.getY(k), up.getZ(k)].map((n) => Math.round(n * 127)), v * 4);
        ink.set([...col.subarray(k * 3, k * 3 + 3), 1].map((n) => Math.round(Math.min(n, 1) * 65535)), v * 4);
        if (!moved[k]) continue;
        isle = true;
        drop[v] = whole[k]! - bare.grid[k]!;
        bareUp.set([bare.up.getX(k), bare.up.getY(k), bare.up.getZ(k)].map((n) => Math.round(n * 127)), v * 4);
        bareInk.set([...bare.col.subarray(k * 3, k * 3 + 3), 0].map((n) => Math.round(Math.min(n, 1) * 65535)), v * 4);
      }
      const tile = new THREE.BufferGeometry();
      tile.setAttribute("position", new THREE.BufferAttribute(spot, 3));
      tile.setAttribute("normal", new THREE.BufferAttribute(lean, 4, true));
      tile.setAttribute("color", new THREE.BufferAttribute(ink, 4, true));
      if (isle) {
        tile.setAttribute("aDrop", new THREE.BufferAttribute(drop, 1));
        tile.setAttribute("aBareUp", new THREE.BufferAttribute(bareUp, 4, true));
        tile.setAttribute("aBare", new THREE.BufferAttribute(bareInk, 4, true));
      }
      tile.setIndex(new THREE.BufferAttribute(new Uint16Array(cells(TILE, side)), 1));
      tile.computeBoundingBox();
      const box = tile.boundingBox!;
      // nothing to see on the deep sea floor
      if (box.max.y < -6.5) continue;
      // the coarse version measures its distance from the middle of the tile
      const middle = box.getCenter(new THREE.Vector3());
      tile.translate(-middle.x, -middle.y, -middle.z);
      addLow(tile, 0.22, 0.012, true);
      const land = new THREE.Mesh(tile, landMat);
      land.position.copy(middle);
      land.receiveShadow = true;
      byDistance(land, 75);
      release(tile);
      scene.add(land);
      tiles.push({ land, box: box.clone().translate(middle), buried: false });
    }

  const colors = tint.slice();
  const grown = lawn.slice();
  const raise = (isle: Isle, up: number) => {
    for (const k of isles[isle]) {
      const h = lerp(bare.grid[k]!, whole[k]!, up);
      grid[k] = h;
      info[k * 2] = half(h);
      info[k * 2 + 1] = half(lerp(bare.lawn[k]!, grown[k]!, up));
      for (let q = 0; q < 3; q++) tint[k * 4 + q] = lerp(bare.tint[k * 4 + q]!, colors[k * 4 + q]!, up);
      draw(k, h, inks[up > 0.5 ? 1 : 0]);
    }
    infoMap.needsUpdate = tintMap.needsUpdate = true;
    if (isle === "naga") uSunk.value.x = 1 - up;
    else {
      uSunk.value.y = 1 - up;
      board.visible = up > 0;
      board.position.y = MARBLE + 0.03 - (1 - up) * ISLE_RISE.ratu;
    }
    if (image) ctx?.putImageData(image, 0, 0);
  };
  raise("naga", 0);
  raise("ratu", 0);

  return {
    raise,
    height,
    slope,
    solids,
    map,
    setDetail: (grass, trees) => {
      blade.instanceCount = Math.round(blades * grass);
      nearBy = trees;
    },
    rift,
    riftGlsl: RIFT_GLSL,
    occlusion,
    part: (at, dir) => {
      for (const p of planted)
        p.cut = p.spots.map((m) => {
          const dx = (m.elements[12] ?? 0) - (at?.x ?? 0);
          const dz = (m.elements[14] ?? 0) - (at?.z ?? 0);
          const along = dx * dir.x + dz * dir.z;
          return at !== null && along > -1 && Math.abs(dx * dir.z - dz * dir.x) < 2.6 + along * 0.02;
        });
    },
    setNight: (dark) => {
      shared.uNight.value = dark;
      fog.color.lerpColors(day, dusk, dark);
      sea.material.uniforms.uFog!.value.copy(fog.color);
    },
    update: (time, focus, camera) => {
      shared.uTime.value = time;
      shared.uFocus.value.copy(focus);
      camera.updateMatrixWorld();
      const sure = occlusion.begin(camera.position);
      tiles.forEach((t, i) => {
        if (!sure) t.buried = false;
        else if (occlusion.due(i)) t.buried = occlusion.hidesBox(t.box);
        t.land.visible = !t.buried;
      });
      sortTrees(focus, camera, sure);
      sky.position.copy(focus);
      sea.position.set(focus.x, 0, focus.z);
    },
  };
}
