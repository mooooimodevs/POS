import * as THREE from "three";
import type { createChess } from "./chess";
import type { createDragon } from "./dragon";
import { bundle } from "./fuse";
import type { HeroState } from "./hero";
import { FAIRY, HOVER } from "./light";
import { glow } from "./ultimate";
import { ARENA, BOARD, PLACES, type Isle, type World } from "./world";

/*
  The story between the fights. Each scene is a clock, a list of spoken lines and one function that puts everyone in
  place for a moment in time. `end` leaves the world as the next part needs it, so a skipped scene ends the same way.
*/
export type SceneName = "jatuh" | "naga" | "ratu" | "tamat";
/** What the page shows over a scene; null while the player is in control. */
/** `who` is empty for the narrator. */
export type Caption = { who: string; text: string; card: "" | "nasi" | "mie" };
type Line = [from: number, to: number, who: string, text: string];
type Actor = Partial<HeroState> & { /** Bent forward and rolled sideways, radians. */ pitch?: number; roll?: number; iced?: boolean };
type Scene = {
  length: number;
  lines: Line[];
  card?: [from: number, to: number, card: "nasi" | "mie"];
  /** The clock waits at this second until everything the scene needs has loaded. */
  wait?: { at: number; for: () => boolean };
  step: (t: number, dt: number, past: (s: number) => boolean) => void;
  end: () => void;
};
export type Stage = {
  scene: THREE.Scene;
  world: World;
  /** Reduced motion: no shaking, no spinning. */
  calm: boolean;
  /** In party order; `here` once the model has loaded. */
  party: () => { model: THREE.Object3D; animate: (dt: number, time: number, s: HeroState) => void; here: boolean }[];
  camp: THREE.Object3D;
  items: { node: THREE.Object3D; light: THREE.Object3D }[];
  dragon: () => ReturnType<typeof createDragon> | null;
  chess: () => ReturnType<typeof createChess> | null;
  raise: (isle: Isle, up: number) => void;
  /** Called when a scene has ended, by itself or skipped. */
  done: (name: SceneName) => void;
  caption: (caption: Caption | null) => void;
  spark: (at: THREE.Vector3, count: number, color: string, speed: number, size?: number, fall?: number) => void;
  ring: (to: number, at: THREE.Vector3, color: string) => void;
  shake: (amount: number) => void;
  sound: { boom: (big: boolean) => void; roar: () => void; ice: () => void; wing: () => void; pick: () => void; dawn: () => void; charge: () => void; leap: () => void; fire: () => void };
};

const { smoothstep, smootherstep, clamp, lerp } = THREE.MathUtils;
const [KX, KZ] = PLACES.camp;
/** Where the four stand at the kitchen, in party order; the cook where the player takes over. */
const SPOTS = [[0.5, 6], [2.6, 5.1], [-3, 5], [-1, 5.8]] as const;
const INK = ["#ff8a2a", "#6fa8ff", "#9a4dff", "#ffd34d"] as const;
const FACE = { move: "ground", speed: 0, vy: 0, climb: 0, attack: null, cast: 0, act: "cheer", armed: false, ult: -1, aim: false, rage: false } satisfies HeroState;

export function createStory(on: Stage) {
  const { scene, world, camp, items } = on;
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  /** What the shadows, the grass and the sea are centered on. */
  const focus = new THREE.Vector3();
  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  const fly = new THREE.Vector3();
  const KY = world.height(KX, KZ);
  let night = 0;
  let clock = 0;
  let now: { name: SceneName; scene: Scene; t: number } | null = null;
  let shown = "";

  // ---- things only the story uses
  const paper = "#f3dfae";
  const block = new THREE.BoxGeometry(1, 1, 1);
  const rod = new THREE.CylinderGeometry(1, 1, 1, 14);
  const orb = new THREE.SphereGeometry(1, 28, 18);
  const flat = new THREE.MeshToonMaterial({ vertexColors: true });
  const prop = (parts: Parameters<typeof bundle>[0]) => {
    const mesh = new THREE.Mesh(bundle(parts), flat);
    mesh.castShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  const scroll = prop([
    { shape: block, at: [0, 0, 0], size: [0.62, 0.84, 0.02], color: paper },
    ...[0.45, -0.45].flatMap((y) => [
      { shape: rod, at: [0, y, 0] as [number, number, number], size: [0.06, 0.7, 0.06] as [number, number, number], turn: [0, 0, Math.PI / 2] as [number, number, number], color: "#dcbf80" },
      ...[-0.38, 0.38].map((x) => ({ shape: orb, at: [x, y, 0] as [number, number, number], size: 0.055, color: "#8a4b22" })),
    ]),
    // a bowl and lines of writing, on both sides
    ...[0.013, -0.013].flatMap((z) => [
      { shape: orb, at: [0, 0.2, z] as [number, number, number], size: [0.15, 0.1, 0.004] as [number, number, number], color: "#c2410c" },
      ...[0.02, -0.08, -0.18, -0.28].map((y, i) => ({ shape: block, at: [i % 2 ? -0.04 : 0, y, z] as [number, number, number], size: [i % 2 ? 0.36 : 0.44, 0.028, 0.003] as [number, number, number], color: "#7a5a34" })),
    ]),
  ]);
  const plate = prop([
    { shape: rod, at: [0, 0, 0], size: [0.62, 0.05, 0.62], color: "#f5f1e6" },
    { shape: rod, at: [0, 0.03, 0], size: [0.5, 0.03, 0.5], color: "#d8e6ee" },
    { shape: orb, at: [0, 0.05, 0], size: [0.44, 0.25, 0.44], color: "#c9772b" },
    ...Array.from({ length: 16 }, (_, i) => ({ shape: orb, at: [Math.sin(i * 2.4) * 0.34 * Math.sqrt(i / 16), 0.29 - (i / 16) * 0.16, Math.cos(i * 2.4) * 0.34 * Math.sqrt(i / 16)] as [number, number, number], size: 0.032, color: ["#d62f1f", "#4f9a35", "#f0c869"][i % 3]! })),
    { shape: orb, at: [0.04, 0.29, 0.03], size: [0.23, 0.035, 0.2], color: "#fffaf0" },
    { shape: orb, at: [0.05, 0.32, 0.03], size: [0.085, 0.05, 0.085], color: "#ffb21e" },
  ]);
  const effect = (geometry: THREE.BufferGeometry, body: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
    const mesh = new THREE.Mesh(geometry, glow(body, extra));
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  /** Light has no outline: fade a round shape where it turns away from the camera. */
  const soften = (mesh: ReturnType<typeof effect>) => {
    const m = mesh.material;
    m.vertexShader = "varying vec2 vUv; varying vec3 vP; varying float vFace; void main() { vUv = uv; vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vFace = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }";
    m.fragmentShader = `varying float vFace;\n${m.fragmentShader.replace("#include <colorspace_fragment>", "gl_FragColor.a *= vFace * vFace;\n#include <colorspace_fragment>")}`;
    return mesh;
  };
  /** The fire each of them drags across the sky. */
  const tails = INK.map((ink) => {
    const c = new THREE.Color(ink);
    return soften(effect(
      new THREE.CylinderGeometry(0.1, 0.95, 9, 24, 8, true).translate(0, 4.1, 0),
      `float n = fbm(vec2(vUv.x * 9.0, vUv.y * 3.0 - uT * 5.0));
       float a = smoothstep(vUv.y * 0.9, vUv.y * 0.9 + 0.45, n + 0.16) * smoothstep(0.0, 0.12, vUv.y);
       gl_FragColor = vec4(mix(vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}), vec3(1.0, 0.95, 0.8), n * (1.0 - vUv.y) * 0.6), a * uA * 0.7);`,
    ));
  });
  /** The voice that sends them: a star with long rays. */
  const star = effect(
    new THREE.PlaneGeometry(1, 1),
    `vec2 p = vUv * 2.0 - 1.0; float r = length(p);
     float rays = 0.012 / (abs(p.x) + 0.012) + 0.012 / (abs(p.y) + 0.012);
     float g = smoothstep(1.0, 0.0, r);
     gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.25), vec3(1.0, 0.98, 0.9), smoothstep(0.45, 0.0, r)), (g * g * 0.5 + rays * g * (0.75 + 0.25 * sin(uT * 3.0)) + smoothstep(0.13, 0.07, r)) * uA);`,
  );
  const beam = soften(effect(
    new THREE.CylinderGeometry(0.9, 1.3, 16, 28, 1, true).translate(0, 8, 0),
    "float n = fbm(vec2(vUv.x * 12.0, vUv.y * 1.5 - uT * 0.4)); gl_FragColor = vec4(1.0, 0.86, 0.5, (0.25 + n * 0.4) * (1.0 - vUv.y) * uA);",
  ));
  const shadow = effect(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), "float r = length(vUv * 2.0 - 1.0); gl_FragColor = vec4(0.02, 0.02, 0.06, smoothstep(1.0, 0.55, r) * uA);", { blending: THREE.NormalBlending });
  const show = (mesh: ReturnType<typeof effect>, a: number) => {
    mesh.visible = a > 0.01;
    mesh.material.uniforms.uA!.value = a;
    mesh.material.uniforms.uT!.value = clock;
  };
  let ice: THREE.Mesh[] = [];

  // ---- moving everyone
  let step = 0;
  const act = (i: number, x: number, y: number, z: number, yaw: number, pose: Actor = {}) => {
    const { pitch = 0, roll = 0, iced = false, ...state } = pose;
    const p = on.party()[i]!;
    if (!p.here) return;
    p.model.visible = true;
    p.animate(iced ? 0 : step, clock, { ...FACE, ...state });
    const floats = i === FAIRY && (state.move ?? "ground") === "ground";
    p.model.position.set(x, y + (floats ? HOVER + (iced ? 0 : Math.sin(clock * 2.4) * 0.06) : 0), z);
    p.model.rotation.set(pitch, yaw, roll);
  };
  /** Pot and ingredients around a point; `whirl` 0 keeps the pot on the ground. */
  const loot = (x: number, y: number, z: number, wide: number) => {
    camp.visible = true;
    camp.position.set(x, y, z);
    items.forEach(({ node, light }, i) => {
      const a = clock * 1.6 + (i / items.length) * Math.PI * 2;
      node.visible = true;
      light.visible = false;
      node.position.set(x + Math.sin(a) * wide, y + 0.4 + Math.sin(clock * 2 + i) * 0.15, z + Math.cos(a) * wide);
    });
  };
  const stowItems = () => items.forEach(({ node }) => (node.visible = false));
  const view = (x: number, y: number, z: number, lx: number, ly: number, lz: number) => {
    eye.set(x, y, z);
    look.set(lx, ly, lz);
  };
  /** They come down like comets at the kitchen, one after the other from `first` on. */
  const arrive = (t: number, from: number, first: number, past: (s: number) => boolean) => {
    SPOTS.forEach(([dx, dz], i) => {
      const lands = first + i * 0.2;
      const k = clamp((t - from) / (lands - from), 0, 1);
      const [x, z] = [KX + dx, KZ + dz];
      const y = world.height(x, z);
      const high = (1 - k) * 58;
      if (past(lands)) {
        at.set(x, y + 0.2, z);
        on.spark(at, 34, INK[i]!, 6, 1.6, 9);
        on.spark(at, 16, "#e8dcc0", 4.5, 1.8, 6);
        on.ring(4.5, at, INK[i]!);
        on.sound.boom(i === 0);
        on.shake(0.45);
      }
      act(i, x + high * 0.35, y + high, z - high * 0.2, 0, high > 0 ? { move: "air", vy: -14, pitch: 0.9 } : {});
      const tail = tails[i]!;
      tail.position.set(x + high * 0.35, y + high + 0.6, z - high * 0.2);
      tail.rotation.set(-0.2, 0, -0.34);
      show(tail, high > 0 ? 0.9 : 0);
    });
  };

  /** Away from an isle toward the middle of the island. */
  const inward = ({ x, z }: { x: number; z: number }) => {
    const far = Math.hypot(x, z);
    return [-x / far, -z / far] as const;
  };
  /** An isle breaks the surface: foam all around, seen from the shore. */
  const surface = (isle: Isle, spot: { x: number; z: number }, wide: number, up: number, dt: number) => {
    on.raise(isle, up);
    if (up <= 0 || up >= 1) return;
    on.shake(0.12);
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      if (Math.random() < dt * 40) on.spark(at.set(spot.x + Math.sin(a) * wide, 0.4, spot.z + Math.cos(a) * wide), 5, "#e8fbff", 7, 4, 9);
    }
  };

  const fallAt = { x: KX + 0.5, z: KZ + 6 };
  const DRIFT = [[0, 0, 0.6], [2.5, 1.1, -1], [-3.4, 0.2, 0.2], [-1.5, 1.7, 0.8]] as const;
  const jatuh: Scene = {
    length: 26.5,
    lines: [
      [0.7, 4, "Koki", "Aaaaa! Kita jatuh dari angkasa!"],
      [4.6, 9.4, "Suara Bintang", "Turunlah ke dunia ini dan buatlah semua kuliner yang enak. Itulah misi kalian."],
      [9.7, 12.1, "Kelam", "Daratannya makin dekat. Bersiap!"],
      [15, 18, "Koki", "Pelita, lihat! Ada gulungan jatuh bersama kita."],
      [18.2, 21.6, "Pelita", "Ini resep. Resep nasi goreng!"],
      [21.8, 26.2, "Koki", "Itu masakan pertama kita. Ayo jelajahi pulau ini dan cari bahannya!"],
    ],
    card: [18.6, 26.2, "nasi"],
    // the others are still loading when an impatient player starts
    wait: { at: 0.4, for: () => on.party().every((p) => p.here) },
    step(t, dt, past) {
      if (past(0)) on.sound.wing();
      night = 1 - smoothstep(t, 9.4, 11.8);
      show(star, 0);
      if (t < 12.2) {
        const dive = smoothstep(t, 9.4, 12.2);
        const base = 150 - 105 * dive * dive;
        const enter = 1 - smootherstep(t, 0, 2.6);
        DRIFT.forEach(([dx, dy, dz], i) => {
          const x = fallAt.x + dx + Math.sin(clock * 1.1 + i * 2) * 0.14;
          const y = base + dy + enter * (24 + i * 5) + Math.sin(clock * 1.7 + i) * 0.16;
          const z = fallAt.z + dz;
          const spin = on.calm ? 0 : enter * 7;
          act(i, x, y, z, 0.35 - i * 0.25, { move: "air", vy: -14, pitch: 0.75 + spin + Math.sin(clock * 1.3 + i) * 0.1, roll: Math.sin(clock * 0.9 + i * 1.7) * 0.22 });
          const tail = tails[i]!;
          tail.position.set(x, y + 0.7, z);
          tail.rotation.set(0, 0, 0);
          // the voice stills the fall for a moment
          show(tail, t < 4.2 ? 0.75 : lerp(0.16, 0.95, dive));
        });
        // air rushing past, from below
        for (let i = 0; i < 3; i++) if (Math.random() < dt * (t > 4.2 && t < 9.4 ? 8 : 34)) on.spark(at.set(fallAt.x + (Math.random() - 0.5) * 14, base - 7, fallAt.z + (Math.random() - 0.5) * 14), 1, i ? "#cfe6ff" : "#ffe6b0", 0.4, 0.7, -70);
        focus.set(fallAt.x, base, fallAt.z);
        if (t < 4.2) view(fallAt.x + 4.6 - t * 0.35, base - 3.4, fallAt.z + 8.6, fallAt.x, base + 1.4 + enter * 5, fallAt.z);
        else if (t < 9.4) {
          const a = 0.45 + (t - 4.2) * 0.1;
          view(fallAt.x + Math.sin(a) * 6, base + 0.5, fallAt.z + Math.cos(a) * 6, fallAt.x - 0.6, base + 1.6, fallAt.z);
          star.position.set(fallAt.x - 17, base + 11, fallAt.z - 24);
          star.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, star.position, scene.up));
          star.scale.setScalar(22);
          show(star, smoothstep(t, 4.3, 5.4) * (1 - smoothstep(t, 9, 9.4)));
          if (past(4.6)) on.sound.dawn();
        } else view(fallAt.x + 3.4, base + 8.5, fallAt.z + 5, fallAt.x - 0.4, base, fallAt.z - 0.8);
        if (past(9.5)) on.sound.wing();
        return;
      }
      focus.set(KX, KY, KZ + 5);
      arrive(t, 12.2, 13, past);
      if (t < 14.6) {
        const down = smoothstep(t, 12.2, 13.1);
        return view(KX + 7, KY + 1.5, KZ + 14.5, KX + lerp(9, 0, down), KY + lerp(20, 1, down), KZ + lerp(0, 5, down));
      }
      const fallen = smootherstep(t, 14.8, 16.8);
      scroll.visible = true;
      scroll.position.set(KX - 0.25 + Math.sin(t * 2.6) * 0.5 * (1 - fallen), KY + 1.25 + (1 - fallen) * 5 + Math.sin(clock * 2) * 0.04, KZ + 6.9);
      scroll.rotation.set(-0.15, (1 - fallen) * 5 + Math.sin(clock * 1.2) * 0.25, Math.sin(t * 2.6) * 0.3 * (1 - fallen));
      scroll.scale.setScalar(0.8);
      if (past(16.8)) {
        on.sound.pick();
        on.spark(scroll.position, 26, "#ffd27a", 2.4, 1);
      }
      // the last line gets everyone cheering
      if (t > 23.6) for (const i of [0, 1, 2, 3]) act(i, KX + SPOTS[i]![0], KY, KZ + SPOTS[i]![1], 0, { cast: 1, act: "cheer" });
      if (t < 18) view(KX + 1.6 - (t - 14.6) * 0.2, KY + 1.9, KZ + 13, KX - 0.2, KY + 1.35, KZ + 5.6);
      else if (t < 21.7) view(KX - 0.2 + (t - 18) * 0.12, KY + 1.6, KZ + 10.6, KX - 1.3, KY + 1.15, KZ + 6);
      else view(KX + 0.2, KY + 1.75, KZ + 13, KX - 1.5, KY + 1.2, KZ + 5.4);
    },
    end: () => {},
  };

  /** The dragon hovers here, over the pot, facing the party. */
  const HANG = new THREE.Vector3(KX, KY + 8.5, KZ - 9);
  const CROWD = [[0.5, 5.2], [2.3, 5.8], [-2.2, 5.6], [-0.9, 6.3]] as const;
  const naga: Scene = {
    length: 23,
    lines: [
      [0.4, 3.3, "Koki", "Semua bahan lengkap. Sebentar lagi nasi goreng kita matang!"],
      [3.7, 6.4, "Kelam", "Langit jadi gelap. Ada yang terbang di atas kita!"],
      [6.6, 9.4, "Naga Es", "Harum sekali. Semua ini jadi milikku!"],
      [13.6, 17.8, "", "Naga Es membawa alat masak dan semua bahan ke sarangnya di barat laut."],
      [18.9, 22.8, "Koki", "Alat masak dan bahan kita dicuri! Mau tidak mau, kita harus mengambilnya kembali."],
    ],
    wait: { at: 3.3, for: () => on.dragon() !== null && on.party().every((p) => p.here) },
    step(t, dt, past) {
      const dragon = on.dragon();
      night = 0.42 * smoothstep(t, 3.4, 4.4) * (1 - smoothstep(t, 13.1, 13.3));
      focus.set(KX, KY, KZ + 3);
      if (t < 3.4) {
        act(0, KX - 1.5, KY, KZ + 0.9, Math.atan2(1.5, -0.9), { cast: 1, act: "stir" });
        act(1, KX + 1.8, KY, KZ - 1, -1.1);
        act(2, KX - 1.7, KY, KZ - 1.6, 0.8);
        act(3, KX + 1.9, KY, KZ + 1.1, -2.1, { cast: 1 });
        if (Math.random() < dt * 22) on.spark(at.set(KX + (Math.random() - 0.5) * 0.7, KY + 1.3, KZ + (Math.random() - 0.5) * 0.7), 1, "#fff3dc", 0.5, 1.3, -3);
        return view(KX + 3.4 - t * 0.3, KY + 2.3, KZ + 6.6, KX, KY + 1.1, KZ);
      }
      const struck = t > 8.2;
      const thawed = t > 18.5;
      // backs to the camera while they stare at the sky, then around once the ice breaks
      const yaw = t < 18 ? Math.PI : 0;
      CROWD.forEach(([dx, dz], i) => act(i, KX + dx, KY, KZ + dz, yaw, { iced: struck && !thawed, ...(t > 21 && i === 0 ? { cast: 1, act: "call" as const } : t < 8.2 ? { armed: true } : {}) }));
      if (!ice.length && dragon) {
        ice = CROWD.map(() => dragon.ice());
        for (const m of ice) scene.add(m);
      }
      ice.forEach((m, i) => {
        m.visible = struck && !thawed;
        m.position.set(KX + CROWD[i]![0], KY, KZ + CROWD[i]![1]);
      });
      if (past(8.2)) {
        on.sound.ice();
        on.shake(0.3);
        for (const [dx, dz] of CROWD) on.spark(at.set(KX + dx, KY + 1, KZ + dz), 16, "#d6f2ff", 3.4, 1.3, 7);
      }
      if (past(18.5)) {
        on.sound.ice();
        on.shake(0.25);
        for (const [dx, dz] of CROWD) on.spark(at.set(KX + dx, KY + 1, KZ + dz), 26, "#bfeaff", 5, 1.7, 9);
      }
      if (!dragon) return;
      const [ux, uz] = inward(ARENA);
      const ground = () => world.height(ARENA.x, ARENA.z);
      if (t < 13.2) {
        if (past(3.6)) on.sound.roar();
        if (past(4.6) || past(5.7) || past(9.8) || past(11.2)) on.sound.wing();
        const come = smootherstep(t, 3.4, 6.3);
        const grab = smootherstep(t, 9.5, 10.7);
        const leave = clamp((t - 10.9) / 2.3, 0, 1) ** 1.7;
        fly.set(lerp(-46, HANG.x, come), lerp(KY + 40, HANG.y, come), lerp(-34, HANG.z, come));
        fly.lerp(to.set(KX, KY + 4.6, KZ - 0.6), grab);
        fly.add(to.set(ARENA.x, 0, ARENA.z).sub(at.set(KX, 0, KZ)).normalize().multiplyScalar(leave * 95)).setY(fly.y + leave * 32);
        const home = Math.atan2(ARENA.x - KX, ARENA.z - KZ);
        const arriving = Math.atan2(46, 77);
        // turns the short way over its left wing
        const heading = lerp(arriving, 0, smoothstep(t, 5, 6.6)) + (home < 0 ? home : home - Math.PI * 2) * smootherstep(t, 10.3, 11.5);
        const blow = smoothstep(t, 7.2, 7.6) * (1 - smoothstep(t, 9, 9.4));
        dragon.fly(dt, fly, heading, blow, to.set(KX, KY + 0.6, KZ + 5.6));
        dragon.effects(dt, focus, false, 0);
        if (blow > 0.3) on.spark(at.set(KX + (Math.random() - 0.5) * 6, KY + 0.4 + Math.random() * 1.5, KZ + 5.6 + (Math.random() - 0.5) * 3), 2, "#e6f8ff", 3, 1.4, 1);
        if (past(7.2)) on.sound.ice();
        if (past(10.7)) {
          on.spark(at.set(KX, KY + 1, KZ), 40, "#ffd27a", 5, 1.5);
          on.sound.leap();
        }
        const taken = smoothstep(t, 10.7, 11);
        if (t < 10.7) camp.position.set(KX, KY, KZ);
        else loot(lerp(KX, fly.x, taken), lerp(KY, fly.y - 3.4, taken), lerp(KZ, fly.z, taken), 1.5 * taken);
        if (t < 6.5) return view(KX + 3.6, KY + 1.3, KZ + 14, lerp(KX - 12, KX, come), lerp(KY + 15, KY + 4, come), KZ - 6);
        if (t < 9.5) return view(KX + 13, KY + 2.6, KZ + 14, KX, KY + 5, KZ - 2);
        return view(KX + 10.5, KY + 2.2, KZ + 10, fly.x * 0.8 + KX * 0.2, lerp(KY + 3, fly.y, 0.8), fly.z * 0.8 + KZ * 0.2);
      }
      if (t < 18) {
        // seen from the shore: the isle comes up, then the dragon settles on it with its loot
        surface("naga", ARENA, 21, smootherstep(t, 13.5, 16.3), dt);
        if (past(13.5)) on.sound.boom(true);
        const down = smootherstep(t, 13.9, 17.4);
        fly.set(ARENA.x + ux * 44 * (1 - down), ground() + 0.6 + 22 * (1 - down), ARENA.z + uz * 44 * (1 - down));
        if (t < 13.9) fly.y += 60;
        dragon.fly(dt, fly, Math.atan2(-ux, -uz), 0, fly);
        loot(fly.x, fly.y - 3.4 * (1 - down), fly.z + 0.01, 1.5);
        camp.visible = t < 17;
        if (t >= 17) stowItems();
        focus.set(ARENA.x, 0, ARENA.z);
        dragon.effects(dt, focus, false, 0);
        return view(ARENA.x + ux * 40 - 7, 19 - (t - 13.2) * 0.8, ARENA.z + uz * 40 + 10, ARENA.x, 4, ARENA.z);
      }
      if (past(18)) {
        naga.end();
        dragon.effects(dt, focus, false, 0);
      }
      view(KX + 1.4 - (t - 18) * 0.12, KY + 1.7, KZ + 11.6, KX - 0.1, KY + 1.15, KZ + 5.4);
    },
    end() {
      on.raise("naga", 1);
      on.dragon()?.reset();
      camp.visible = false;
      stowItems();
    },
  };

  const HALL = [[0.9, 2.7], [2.7, 1.1], [-2.6, 1.3], [-0.9, 3.1]] as const;
  const ratu: Scene = {
    length: 21.5,
    lines: [
      [0.4, 3.2, "Koki", "Berhasil! Alat masak dan bahan kita kembali."],
      [3.4, 5.1, "Candra", "Tunggu. Bayangan apa itu?"],
      [7.2, 10.2, "Ratu Catur", "Terima kasih sudah merebutnya. Sekarang semua ini milik kerajaanku."],
      [12.6, 16.4, "", "Ratu Catur membawa semuanya ke papannya di tenggara."],
      [18.2, 21.3, "Kelam", "Kita terpental sampai ke dapur. Kejar ratu itu!"],
    ],
    wait: { at: 3.2, for: () => on.chess() !== null },
    step(t, dt, past) {
      const chess = on.chess();
      const X = ARENA.x;
      const Z = ARENA.z;
      const Y = world.height(X, Z);
      night = 0;
      show(shadow, 0);
      if (t < 12.4) {
        focus.set(X, Y, Z);
        const flung = clamp((t - 5.1) / 1.9, 0, 1);
        HALL.forEach(([dx, dz], i) => {
          const len = Math.hypot(dx, dz);
          const out = flung * 19;
          const y = Y + flung * 13 * (2 - flung * 1.3);
          if (t < 5.1) act(i, X + dx, Y, Z + dz, t < 3.4 ? 0.3 - i * 0.15 : Math.atan2(-dx, -dz), t < 3.2 ? { cast: 1 } : { armed: true });
          else if (flung < 1) act(i, X + dx + (dx / len) * out, y, Z + dz + (dz / len) * out, Math.atan2(dx, dz), { move: "air", vy: -13, pitch: -flung * (on.calm ? 1 : 9) });
          else on.party()[i]!.model.visible = false;
        });
        const [gx, gz] = inward({ x: -BOARD.x, z: -BOARD.z });
        const gone = clamp((t - 10.6) / 1.7, 0, 1);
        if (chess && t > 3.2) {
          const drop = clamp((t - 3.9) / 1.2, 0, 1);
          const queen = chess.queen;
          queen.root.visible = t > 3.9;
          queen.root.position.set(X + gx * gone * 60, Y + 42 * (1 - drop ** 2.2) + Math.sin(gone * Math.PI * 0.62) * 26, Z - 2.3 + gz * gone * 60);
          queen.root.rotation.y = lerp(0, Math.atan2(gx, gz), smoothstep(t, 10.2, 10.6));
          const squat = Math.max(1 - Math.abs(t - 5.2) / 0.22, 1 - Math.abs(t - 10.5) / 0.25, 0) * 0.22;
          queen.lean.scale.set(1 + squat * 0.6, 1 - squat, 1 + squat * 0.6);
          chess.effects(dt);
          shadow.position.set(X, Y + 0.12, Z - 2.3);
          shadow.scale.setScalar(1 + drop * 3);
          show(shadow, t > 3.3 && t < 5.1 ? 0.25 + drop * 0.4 : 0);
        }
        if (past(3.9)) on.sound.wing();
        if (past(5.1)) {
          at.set(X, Y + 0.3, Z - 2.3);
          on.sound.boom(true);
          on.shake(1);
          for (const r of [7, 13, 20]) on.ring(r, at, "#ffb35c");
          on.spark(at, 100, "#ffe2a0", 12, 2.2, 10);
        }
        if (past(10.6)) {
          on.sound.leap();
          on.ring(6, at.set(X, Y + 0.3, Z - 2.3), "#ffb35c");
        }
        // hers from here on: everything floats up to her
        const hers = smootherstep(t, 7.4, 8.6);
        loot(X + 2.6 * hers + gx * gone * 60, Y + 1.5 * hers + Math.sin(gone * Math.PI * 0.62) * 26, Z - 1.6 * hers + gz * gone * 60, 1.9);
        if (past(7.4)) on.sound.charge();
        if (t < 3.9) return view(X + 3.6, Y + 2.2, Z + 9.5, X, Y + 1.3, Z);
        if (t < 7) return view(X + 6.5, Y + 2.4, Z + lerp(13.5, 17, smoothstep(t, 4.9, 5.6)), X, Y + lerp(12, 4.4, smoothstep(t, 4.4, 5.1)), Z - 1);
        if (t < 10.3) return view(X + 1.4, Y + 1.7, Z + 6.2 - (t - 7) * 0.2, X + 0.9, Y + 2.3, Z - 2.2);
        return view(X - 7, Y + 3, Z + 9, X + gx * gone * 50, Y + 2 + Math.sin(gone * Math.PI * 0.62) * 24, Z + gz * gone * 50);
      }
      if (t < 16.6) {
        const [ux, uz] = inward(BOARD);
        surface("ratu", BOARD, 20, smootherstep(t, 12.6, 15), dt);
        if (past(12.6)) on.sound.boom(true);
        focus.set(BOARD.x, 0, BOARD.z);
        for (const { model } of on.party()) model.visible = false;
        const land = clamp((t - 14.4) / 1.3, 0, 1);
        if (chess) {
          // her own square, sixth file and fifth rank
          const x = BOARD.x - BOARD.half + 5.5 * BOARD.cell;
          const z = BOARD.z - BOARD.half + 4.5 * BOARD.cell;
          const y = chess.ground + (1 - land) * 4 + Math.sin(land * Math.PI) * 20;
          chess.queen.root.visible = t > 14.4;
          chess.queen.root.position.set(x + ux * 60 * (1 - land), y, z + uz * 60 * (1 - land));
          chess.queen.root.rotation.y = Math.atan2(ux, uz);
          chess.queen.lean.scale.setScalar(1);
          chess.effects(dt);
          loot(x + ux * 60 * (1 - land) + 2.6, y + 1.5, z + uz * 60 * (1 - land), 1.5);
          if (t < 14.4) {
            camp.visible = false;
            stowItems();
          }
          if (past(15.7)) {
            on.sound.boom(true);
            on.shake(0.5);
            on.ring(12, at.set(x, chess.ground, z), "#ffb35c");
            on.spark(at, 50, "#ffe2a0", 8, 2, 9);
          }
        }
        return view(BOARD.x + ux * 46 + 8, 22 - (t - 12.4) * 0.8, BOARD.z + uz * 52 - 8, BOARD.x, 3, BOARD.z);
      }
      if (past(16.6)) ratu.end();
      focus.set(KX, KY, KZ + 5);
      arrive(t, 16.6, 17.3, past);
      const down = smoothstep(t, 16.6, 17.4);
      if (t < 18.4) return view(KX + 6, KY + 1.6, KZ + 14, KX + lerp(8, 0, down), KY + lerp(18, 1, down), KZ + lerp(1, 5, down));
      view(KX - 1.8 + (t - 18.4) * 0.12, KY + 1.65, KZ + 11.8, KX - 0.4, KY + 1.2, KZ + 5.4);
    },
    end() {
      on.raise("ratu", 1);
      const chess = on.chess();
      if (chess) {
        chess.queen.lean.scale.setScalar(1);
        chess.reset();
      }
      camp.visible = false;
      stowItems();
    },
  };

  const tamat: Scene = {
    length: 15.4,
    lines: [
      [0.4, 3.6, "Koki", "Raja dan Ratu kalah. Kali ini tidak ada yang mencuri masakan kita!"],
      [4.2, 7, "Pelita", "Nasi goreng pertama kita matang!"],
      [7.4, 10, "Candra", "Lihat, ada resep baru turun dari langit."],
      [10.4, 15.1, "Koki", "Resep mie ayam! Itu masakan kita berikutnya."],
    ],
    card: [10.2, 15.4, "mie"],
    step(t, dt, past) {
      night = 0;
      focus.set(KX, KY, KZ + 2);
      camp.visible = true;
      camp.position.set(KX, KY, KZ);
      // the ingredients hop into the pot one by one
      items.forEach(({ node, light }, i) => {
        const k = clamp((t - 0.5 - i * 0.45) / 0.7, 0, 1);
        const a = 0.4 + i * 1.25;
        node.visible = k < 1;
        light.visible = false;
        node.position.set(KX + Math.sin(a) * 1.9 * (1 - k), KY + 0.2 + Math.sin(k * Math.PI) * 1.4 + k * 0.1, KZ + Math.cos(a) * 1.9 * (1 - k));
        if (past(1.2 + i * 0.45)) on.spark(at.set(KX, KY + 1.3, KZ), 14, "#ffd27a", 2.5, 1.1);
      });
      const cooked = t > 3.9;
      const cheer: Actor = cooked && (t < 7.2 || t > 11) ? { cast: 1, act: "cheer" } : {};
      act(0, KX - 1.7, KY, KZ + 1, cooked ? 0.35 : Math.atan2(1.7, -1), cooked ? cheer : { cast: 1, act: "stir" });
      act(1, KX + 3.3, KY, KZ + 1, cooked ? -0.3 : -1.6, cheer);
      act(2, KX - 3.2, KY, KZ + 0.1, cooked ? 0.5 : 1.5, cheer);
      act(3, KX + 1.3, KY, KZ + 1.9, cooked ? -0.2 : -2.5, cheer);
      if (!cooked && Math.random() < dt * 24) on.spark(at.set(KX + (Math.random() - 0.5) * 0.7, KY + 1.3, KZ + (Math.random() - 0.5) * 0.7), 1, "#fff3dc", 0.5, 1.4, -3);
      if (past(3.9)) {
        on.sound.pick();
        on.spark(at.set(KX, KY + 1.5, KZ), 60, "#ffd27a", 4, 1.5);
      }
      const rise = smootherstep(t, 3.9, 5);
      plate.visible = cooked;
      plate.position.set(KX - 0.1 * rise, KY + 1.1 + rise * 0.75 + Math.sin(clock * 2) * 0.03, KZ + 1.5 * rise);
      plate.rotation.set(0.3, clock * 0.5, 0);
      plate.scale.setScalar(0.35 + rise * 0.55);
      const come = smootherstep(t, 7.2, 9.8);
      scroll.visible = t > 7.2;
      scroll.position.set(KX - 0.1, KY + 2.85 + (1 - come) * 9 + Math.sin(clock * 1.8) * 0.05, KZ + 0.8);
      scroll.rotation.set(0.05, (1 - come) * 6 + Math.sin(clock) * 0.2, 0);
      scroll.scale.setScalar(1.1);
      beam.position.set(KX - 0.1, KY, KZ + 0.8);
      show(beam, smoothstep(t, 7, 8) * 0.6);
      if (past(7.1)) on.sound.dawn();
      if (past(9.8)) on.spark(scroll.position, 40, "#ffd34d", 3, 1.2, 1);
      if (t < 3.9) return view(KX + 2.6 - t * 0.2, KY + 2.4, KZ + 6.8, KX, KY + 1.1, KZ);
      if (t < 7.2) return view(KX - 0.6 + (t - 3.9) * 0.1, KY + 2.3, KZ + 6.2, KX - 0.1, KY + 1.45, KZ + 0.6);
      view(KX, KY + 2, KZ + 9, KX - 0.9, KY + lerp(4.6, 2.1, come), KZ + 0.6);
    },
    end() {
      camp.visible = true;
      camp.position.set(KX, KY, KZ);
      stowItems();
    },
  };

  const scenes: Record<SceneName, Scene> = { jatuh, naga, ratu, tamat };

  const clean = () => {
    for (const m of [scroll, plate, ...ice]) m.visible = false;
    for (const m of [...tails, star, beam, shadow]) show(m, 0);
    for (const { model } of on.party()) {
      model.visible = false;
      model.rotation.set(0, 0, 0);
    }
    night = 0;
  };
  const finish = () => {
    if (!now) return;
    const { name, scene: played } = now;
    now = null;
    clean();
    played.end();
    shown = "";
    on.caption(null);
    on.done(name);
  };
  const tell = () => {
    if (!now) return;
    const { t, scene: s } = now;
    const line = s.lines.find(([a, b]) => t >= a && t < b);
    const caption: Caption = { who: line?.[2] ?? "", text: line?.[3] ?? "", card: s.card && t >= s.card[0] && t < s.card[1] ? s.card[2] : "" };
    const key = JSON.stringify(caption);
    if (key === shown) return;
    shown = key;
    on.caption(caption);
  };

  return {
    eye,
    look,
    focus,
    get on() {
      return now !== null;
    },
    get name() {
      return now?.name ?? "";
    },
    get time() {
      return now?.t ?? 0;
    },
    get night() {
      return night;
    },
    play(name: SceneName) {
      clean();
      now = { name, scene: scenes[name], t: 0 };
      tell();
    },
    skip: finish,
    /** For development: jump to a second of the scene, playing everything in between. */
    seek(t: number) {
      while (now && now.t < t) this.step(1 / 30);
    },
    step(dt: number) {
      if (!now) return;
      clock += dt;
      step = dt;
      const { scene: s, t: before } = now;
      let t = before + dt;
      if (s.wait && t > s.wait.at && before <= s.wait.at && !s.wait.for()) t = before;
      now.t = t;
      s.step(t, dt, (when) => (before < when || (when === 0 && before === 0)) && t >= when);
      if (t >= s.length) return finish();
      tell();
    },
  };
}
