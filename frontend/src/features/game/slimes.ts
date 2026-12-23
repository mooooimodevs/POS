import * as THREE from "three";
import { toonRamp } from "./world";
import type { World } from "./world";
import { drape, glow } from "./ultimate";

export type SlimeKind = "hijau" | "biru" | "merah" | "coklat";
export type SkillName = "akar" | "kubur" | "lompat" | "api" | "perisai" | "batu";
/** Body, inner glow and core color per kind. */
export const LOOKS: Record<SlimeKind, [string, string, string]> = {
  hijau: ["#8fd14a", "#3d7a14", "#e6ffb8"],
  biru: ["#3fa9f0", "#1462a8", "#c5ecff"],
  merah: ["#ff5f45", "#a01d10", "#ffe2a0"],
  coklat: ["#b27a48", "#5c3414", "#f3dcb4"],
};
/** Seconds each skill runs, seconds until the slime may use another, and how far it reaches. */
const SKILLS: Record<SkillName, { time: number; rest: number; reach: number }> = {
  akar: { time: 1.1, rest: 6, reach: 13 },
  kubur: { time: 2.5, rest: 4, reach: 16 },
  lompat: { time: 1.75, rest: 6, reach: 14 },
  api: { time: 1.8, rest: 5, reach: 5 },
  perisai: { time: 0.7, rest: 1.5, reach: 18 },
  batu: { time: 5, rest: 6, reach: 16 },
};
/** Roots stay for `root` seconds; a red slime swells for `fuse` before it bursts. */
export const SLIME = { root: 4, fuse: 0.8, blast: 3.6, stun: 0.2, armor: 0.5 };

export type Slime = {
  root: THREE.Group;
  body: THREE.Object3D;
  bar: THREE.Object3D;
  fill: THREE.Object3D;
  /** Shield part of the health bar, and the stones that circle a shielded slime. */
  plate: THREE.Object3D;
  shell: THREE.Object3D | null;
  home: THREE.Vector2;
  size: number;
  hp: number;
  max: number;
  armor: number;
  kind: SlimeKind | null;
  guards: string | null;
  boss: boolean;
  dragon: boolean;
  /** A chess piece: chess.ts moves it. */
  chess: boolean;
  /** Three small slimes wait inside each blue one. */
  brood: Slime[];
  small: boolean;
  /** Called by the dragon; leaves with it. */
  summoned: boolean;
  /** One-time skill already used. */
  spent: boolean;
  /** Under the ground: cannot be hit. */
  hidden: boolean;
  skill: { name: SkillName; t: number; to: THREE.Vector3; from: THREE.Vector3; count: number; mark: number } | null;
  cd: number;
  /** Seconds it keeps chasing after being hit first. */
  provoked: number;
  /** Seconds until a fallen red slime bursts. */
  fuse: number;
  /** Seconds of curse left, and until its next bite. */
  curse: number;
  bite: number;
  hop: number;
  wait: number;
  dir: THREE.Vector2;
  push: THREE.Vector2;
  bit: boolean;
  flash: number;
  back: number;
};

type Hooks = {
  /** Damage the active character; true if it connected and they still stand. */
  hit: (amount: number) => boolean;
  knock: (x: number, z: number, power: number) => void;
  poison: () => void;
  burn: () => void;
  stun: (seconds: number) => void;
  spark: (at: THREE.Vector3, count: number, color: string, speed: number, size?: number, fall?: number) => void;
  ring: (to: number, at: THREE.Vector3, color: string) => void;
  shake: (amount: number) => void;
  sound: (name: "root" | "dig" | "leap" | "fire" | "stone" | "throw" | "boom") => void;
};

const { smoothstep, clamp, lerp } = THREE.MathUtils;
const SEGMENTS = 34;
const STEP = 0.42;
const DIRT = "#8a6238";

export function createSkills(scene: THREE.Scene, world: World, on: Hooks) {
  const ground = (x: number, z: number) => world.height(x, z);
  const tmp = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const turn = new THREE.Euler();
  const scale = new THREE.Vector3();

  // ---- roots that weave in and out of the ground
  const wood = new THREE.MeshToonMaterial({ color: "#6b4a26", emissive: "#2c1c0a", emissiveIntensity: 0.4, gradientMap: toonRamp() });
  const thorny = new THREE.MeshToonMaterial({ color: "#7fae2c", emissive: "#3e5a10", emissiveIntensity: 0.6, gradientMap: toonRamp() });
  const vines = Array.from({ length: 5 }, () => {
    const arch = new THREE.InstancedMesh(new THREE.TorusGeometry(0.34, 0.1, 6, 9, Math.PI), wood, SEGMENTS);
    const thorn = new THREE.InstancedMesh(new THREE.ConeGeometry(0.085, 0.5, 5).translate(0, 0.25, 0), thorny, SEGMENTS);
    for (const m of [arch, thorn]) {
      m.frustumCulled = m.visible = false;
      m.castShadow = true;
      scene.add(m);
    }
    return { arch, thorn, from: new THREE.Vector3(), dir: new THREE.Vector2(), long: 0, t: Infinity };
  });
  const growRoot = (from: THREE.Vector3, to: THREE.Vector3) => {
    const v = vines.reduce((a, b) => (b.t > a.t ? b : a));
    v.from.copy(from);
    v.dir.set(to.x - from.x, to.z - from.z);
    // it runs on a little past the mark
    v.long = Math.min(v.dir.length() + 2, SEGMENTS * STEP);
    v.dir.normalize();
    v.t = 0;
    on.sound("root");
  };
  const stepVines = (dt: number, hero: THREE.Vector3) => {
    for (const v of vines) {
      v.t += dt;
      const live = v.t < SLIME.root;
      v.arch.visible = v.thorn.visible = live;
      if (!live) continue;
      const head = Math.min(v.t * 13, v.long);
      const leave = smoothstep(SLIME.root - v.t, 0, 0.4);
      const yaw = Math.atan2(v.dir.x, v.dir.y);
      for (let i = 0; i < SEGMENTS; i++) {
        const along = 0.5 + i * STEP;
        const up = along > v.long ? 0 : clamp((head - along) * 1.6, 0, 1) * leave;
        const side = Math.sin(i * 1.7 + v.from.x) * 0.13;
        const x = v.from.x + v.dir.x * along + v.dir.y * side;
        const z = v.from.z + v.dir.y * along - v.dir.x * side;
        const y = ground(x, z);
        const k = 0.75 + ((i * 7) % 5) * 0.13;
        v.arch.setMatrixAt(i, m4.compose(tmp.set(x, y - 0.12, z), quat.setFromEuler(turn.set(0, yaw - Math.PI / 2 + Math.sin(i * 2.3) * 0.5, 0, "YXZ")), scale.set(1, k * 1.2, 1).multiplyScalar(Math.max(up, 0.0001))));
        v.thorn.setMatrixAt(i, m4.compose(tmp.set(x, y + 0.1, z), quat.setFromEuler(turn.set(Math.sin(i * 4.1) * 0.7, i * 1.3, Math.cos(i * 2.9) * 0.7, "YXZ")), scale.set(1, k * 1.25, 1).multiplyScalar(Math.max(up, 0.0001))));
      }
      v.arch.instanceMatrix.needsUpdate = v.thorn.instanceMatrix.needsUpdate = true;
      if (head < v.long) on.spark(tmp.set(v.from.x + v.dir.x * head, ground(v.from.x + v.dir.x * head, v.from.z + v.dir.y * head) + 0.1, v.from.z + v.dir.y * head), 2, DIRT, 1.6, 0.9);
      const dx = hero.x - v.from.x;
      const dz = hero.z - v.from.z;
      const along = dx * v.dir.x + dz * v.dir.y;
      if (leave > 0.5 && along > 0.3 && along < head && Math.abs(dx * v.dir.y - dz * v.dir.x) < 0.6 && Math.abs(hero.y - ground(hero.x, hero.z)) < 0.6) on.poison();
    }
  };

  // ---- the red circle under a slam: a draped disc plus a low wall that shows above the grass
  const circles = Array.from({ length: 4 }, () => {
    const geo = new THREE.PlaneGeometry(2, 2, 16, 16).rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(
      geo,
      glow(
        `float r = length(vUv * 2.0 - 1.0);
         float edge = smoothstep(0.86, 0.9, r) * smoothstep(1.0, 0.97, r);
         float fill = step(r, uT * 0.9);
         gl_FragColor = vec4(vec3(1.0, 0.08, 0.04), (edge + 0.22 + fill * 0.38) * step(r, 1.0) * uA);`,
        { blending: THREE.NormalBlending },
      ),
    );
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), glow("gl_FragColor = vec4(vec3(1.0, 0.10, 0.05), pow(1.0 - vUv.y, 1.6) * 0.8 * uA);", { blending: THREE.NormalBlending }));
    for (const m of [disc, wall]) {
      m.frustumCulled = m.visible = false;
      scene.add(m);
    }
    return { geo, disc, wall, busy: false };
  });
  const showCircle = (i: number, t: number) => {
    const c = circles[i];
    if (!c) return;
    c.disc.visible = c.wall.visible = c.busy;
    c.disc.material.uniforms.uT!.value = t;
    c.disc.material.uniforms.uA!.value = c.wall.material.uniforms.uA!.value = smoothstep(t, 0, 0.12);
  };
  const placeCircle = (at: THREE.Vector3, size: number) => {
    const i = circles.findIndex((c) => !c.busy);
    const c = circles[i];
    if (!c) return -1;
    c.busy = true;
    drape(c.geo, 16, at.x, at.z, size, ground, 0.2);
    c.wall.position.set(at.x, at.y - 0.15, at.z);
    c.wall.scale.set(size * 0.97, 1.15, size * 0.97);
    showCircle(i, 0);
    return i;
  };
  const dropCircle = (i: number) => {
    const c = circles[i];
    if (c) c.busy = c.disc.visible = c.wall.visible = false;
  };

  // ---- fire breath
  const cones = Array.from({ length: 4 }, () => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 0.16, SKILLS.api.reach, 26, 6, true).translate(0, SKILLS.api.reach / 2, 0).rotateX(Math.PI / 2),
      glow(
        `float a = vUv.x * 6.2832;
         float n = fbm(vec2(cos(a), sin(a)) * 2.0 + vec2(0.0, vUv.y * 3.2 - uT * 6.5));
         float f = smoothstep(vUv.y * 0.72, vUv.y * 0.72 + 0.28, n + 0.12);
         gl_FragColor = vec4(heat(1.05 - vUv.y * 0.75 - (1.0 - n) * 0.25), f * uA * 0.92);`,
        { blending: THREE.NormalBlending },
      ),
    );
    mesh.frustumCulled = mesh.visible = false;
    scene.add(mesh);
    return { mesh, busy: false };
  });

  // ---- thrown stones
  const stoneGeo = new THREE.DodecahedronGeometry(0.3, 0);
  const stoneMat = new THREE.MeshToonMaterial({ color: "#94765a", emissive: "#4a3420", emissiveIntensity: 0.4, gradientMap: toonRamp() });
  const stones = Array.from({ length: 14 }, () => {
    const mesh = new THREE.Mesh(stoneGeo, stoneMat);
    mesh.visible = false;
    mesh.castShadow = true;
    scene.add(mesh);
    return { mesh, v: new THREE.Vector3(), live: false };
  });
  const FALL = 15;
  const throwStone = (s: Slime, hero: THREE.Vector3) => {
    const q = stones.find((o) => !o.live);
    if (!q) return;
    q.live = q.mesh.visible = true;
    q.mesh.position.copy(s.root.position).setY(s.root.position.y + s.size * 1.1);
    tmp.copy(hero).setY(hero.y + 0.8).sub(q.mesh.position);
    const time = clamp(tmp.length() / 14, 0.3, 1.3);
    q.v.copy(tmp).divideScalar(time);
    q.v.y += (FALL * time) / 2;
    on.sound("throw");
  };
  const stepStones = (dt: number, hero: THREE.Vector3) => {
    for (const q of stones) {
      if (!q.live) continue;
      q.v.y -= FALL * dt;
      const p = q.mesh.position.addScaledVector(q.v, dt);
      q.mesh.rotation.x += dt * 9;
      q.mesh.rotation.z += dt * 6;
      const struck = Math.hypot(p.x - hero.x, p.z - hero.z) < 0.62 && p.y > hero.y - 0.2 && p.y < hero.y + 1.9;
      if (!struck && p.y > Math.max(ground(p.x, p.z), 0)) continue;
      q.live = q.mesh.visible = false;
      on.spark(p, 8, "#94765a", 2.4, 0.9);
      if (struck && on.hit(7)) on.stun(SLIME.stun);
    }
  };

  /** Safe to stand on, seen from `from`: dry and without a cliff in between. */
  const open = (from: THREE.Vector3, x: number, z: number) => {
    let last = ground(from.x, from.z);
    for (let k = 1; k <= 8; k++) {
      const h = ground(lerp(from.x, x, k / 8), lerp(from.z, z, k / 8));
      if (h < -0.2 || Math.abs(h - last) > 2.4) return false;
      last = h;
    }
    return true;
  };
  const face = (s: Slime, x: number, z: number, k: number) => {
    const to = Math.atan2(x - s.root.position.x, z - s.root.position.z);
    s.body.rotation.y += Math.atan2(Math.sin(to - s.body.rotation.y), Math.cos(to - s.body.rotation.y)) * k;
  };
  const shape = (s: Slime, squash: number) => {
    const pop = s.flash > 0 ? 1.12 : 1;
    s.body.scale.set((s.size * pop) / Math.sqrt(squash), s.size * squash, (s.size * pop) / Math.sqrt(squash));
  };
  /** Push the hero away from a point; true if it connected. */
  const slam = (at: THREE.Vector3, hero: THREE.Vector3, radius: number, amount: number, power: number) => {
    const dx = hero.x - at.x;
    const dz = hero.z - at.z;
    const d = Math.hypot(dx, dz);
    if (d > radius || Math.abs(hero.y - at.y) > 2.2) return false;
    if (!on.hit(amount)) return false;
    on.knock(d > 0.05 ? dx / d : 1, d > 0.05 ? dz / d : 0, power);
    return true;
  };

  const stop = (s: Slime) => {
    if (s.skill) {
      if (s.skill.name === "lompat") dropCircle(s.skill.mark);
      const cone = s.skill.name === "api" ? cones[s.skill.mark] : undefined;
      if (cone) cone.busy = cone.mesh.visible = false;
      s.cd = SKILLS[s.skill.name].rest + Math.random() * 2;
    }
    s.skill = null;
    s.hidden = false;
    s.body.visible = true;
    s.hop = -1;
    s.wait = 0.5;
  };
  const begin = (s: Slime, name: SkillName, hero: THREE.Vector3) => {
    let mark = -1;
    if (name === "api") {
      mark = cones.findIndex((c) => !c.busy);
      if (mark < 0) return false;
      cones[mark]!.busy = true;
    }
    if (name === "kubur" || name === "perisai") s.spent = true;
    s.skill = { name, t: 0, to: hero.clone(), from: s.root.position.clone(), count: 0, mark };
    s.bit = false;
    if (name === "kubur") on.sound("dig");
    if (name === "perisai") on.sound("stone");
    return true;
  };

  return {
    begin,
    stop,
    /** Start a skill if this slime has a fitting one ready. */
    choose(s: Slime, hero: THREE.Vector3) {
      if (!s.kind || s.small || s.cd > 0) return false;
      const d = s.root.position.distanceTo(hero);
      const near = (name: SkillName) => d < SKILLS[name].reach;
      const level = Math.abs(hero.y - s.root.position.y) < 3;
      const walk = level && hero.y - Math.max(ground(hero.x, hero.z), 0) < 2 && open(s.root.position, hero.x, hero.z);
      if (s.kind === "hijau") {
        if (!s.spent && s.hp < s.max * 0.6 && near("kubur") && walk) return begin(s, "kubur", hero);
        return near("akar") && level && begin(s, "akar", hero);
      }
      if (s.kind === "biru") return near("lompat") && walk && begin(s, "lompat", hero);
      if (s.kind === "merah") return near("api") && level && begin(s, "api", hero);
      if (!s.spent && s.hp < s.max * 0.75 && near("perisai")) return begin(s, "perisai", hero);
      return near("batu") && begin(s, "batu", hero);
    },
    /** Runs the current skill; it owns the slime's position and shape until it ends. */
    act(s: Slime, dt: number, hero: THREE.Vector3) {
      const k = s.skill!;
      const p = s.root.position;
      k.t += dt;
      const t = k.t;
      if (k.name === "akar") {
        face(s, hero.x, hero.z, dt * 8);
        shape(s, t < 0.5 ? 1 - t * 0.7 : 1 + Math.max(0, 0.9 - t) * 0.8);
        if (t < 0.5) on.spark(tmp.copy(p), 1, DIRT, 1.4, 0.8);
        if (t >= 0.5 && !k.count) {
          k.count = 1;
          growRoot(p, hero);
        }
      } else if (k.name === "kubur") {
        // sink, tunnel after the hero with a trail of dirt, then burst out in a leap
        if (t < 0.45) {
          p.y = ground(p.x, p.z) - (t / 0.45) * s.size * 1.1;
          on.spark(tmp.set(p.x, ground(p.x, p.z) + 0.1, p.z), 2, DIRT, 2, 1);
        } else if (t < 1.9) {
          s.hidden = true;
          s.body.visible = false;
          const dx = hero.x - p.x;
          const dz = hero.z - p.z;
          const d = Math.hypot(dx, dz);
          const pace = Math.min(9 * dt, Math.max(0, d - 2));
          if (d > 0.01 && t < 1.6 && open(p, p.x + (dx / d) * pace, p.z + (dz / d) * pace)) {
            p.x += (dx / d) * pace;
            p.z += (dz / d) * pace;
          }
          p.y = ground(p.x, p.z);
          on.spark(tmp.set(p.x, p.y + 0.1, p.z), t < 1.6 ? 1 : 3, DIRT, t < 1.6 ? 1.2 : 2.6, 1);
          k.from.copy(p);
          k.to.copy(hero);
        } else {
          if (s.hidden) {
            s.hidden = false;
            s.body.visible = true;
            on.sound("leap");
            on.spark(tmp.copy(p), 18, DIRT, 4, 1.3);
            if (!open(p, k.to.x, k.to.z)) k.to.copy(p);
          }
          const f = clamp((t - 1.9) / 0.55, 0, 1);
          p.x = lerp(k.from.x, k.to.x, f);
          p.z = lerp(k.from.z, k.to.z, f);
          p.y = ground(p.x, p.z) + Math.sin(f * Math.PI) * 1.7;
          face(s, k.to.x, k.to.z, 1);
          shape(s, 1.25 - f * 0.3);
          if (!s.bit && Math.hypot(hero.x - p.x, hero.z - p.z) < s.size * 0.5 + 0.6 && Math.abs(hero.y - p.y) < 1.5) {
            s.bit = true;
            on.hit(16);
          }
        }
      } else if (k.name === "lompat") {
        const up = 0.35;
        const land = 1.6;
        const size = s.boss ? 4.4 : 2.5;
        if (t < up) {
          shape(s, 1 - t);
          face(s, hero.x, hero.z, dt * 10);
        } else if (!k.count) {
          k.count = 1;
          k.from.copy(p);
          k.to.set(hero.x, ground(hero.x, hero.z), hero.z);
          // no room to land there any more, so it comes down where it stands
          if (!open(p, k.to.x, k.to.z)) k.to.copy(p);
          k.mark = placeCircle(k.to, size);
          on.sound("leap");
        } else if (t < land) {
          const f = (t - up) / (land - up);
          const go = smoothstep(f, 0.05, 0.7);
          p.x = lerp(k.from.x, k.to.x, go);
          p.z = lerp(k.from.z, k.to.z, go);
          // hangs at the top, then drops hard
          p.y = lerp(k.from.y, k.to.y, go) + (f < 0.72 ? 9 * Math.sin((f / 0.72) * (Math.PI / 2)) : 9 * (1 - ((f - 0.72) / 0.28) ** 2));
          shape(s, 1.25);
          showCircle(k.mark, f);
        } else if (k.count === 1) {
          k.count = 2;
          p.copy(k.to);
          dropCircle(k.mark);
          on.sound("boom");
          on.ring(size * 1.2, p, "#ff5a4d");
          on.spark(tmp.copy(p), s.boss ? 40 : 22, "#9ad8ff", s.boss ? 7 : 5, 1.3);
          on.shake(s.boss ? 0.35 : 0.18);
          slam(p, hero, size, s.boss ? 24 : 15, s.boss ? 15 : 12);
        } else shape(s, 0.65 + (t - land) * 2.3);
      } else if (k.name === "api") {
        const cone = cones[k.mark]!;
        const wind = 0.5;
        // turns slowly, so sidestepping works
        face(s, hero.x, hero.z, dt * (t < wind ? 7 : 1.4));
        shape(s, t < wind ? 1 + t * 0.5 : 1.08 + Math.sin(t * 40) * 0.05);
        const yaw = s.body.rotation.y;
        const mouth = tmp.set(p.x + Math.sin(yaw) * s.size * 0.45, p.y + s.size * 0.45, p.z + Math.cos(yaw) * s.size * 0.45);
        if (t < wind) on.spark(mouth, 1, "#ff8a2a", 0.8, 0.8, -3);
        else {
          if (!k.count) {
            k.count = 1;
            on.sound("fire");
          }
          const gush = Math.min(1, (t - wind) / 0.2) * smoothstep(SKILLS.api.time - t, 0, 0.2);
          cone.mesh.visible = true;
          cone.mesh.position.copy(mouth);
          cone.mesh.rotation.set(0, yaw, 0);
          cone.mesh.scale.set(gush + 0.01, gush * 0.8 + 0.01, gush + 0.01);
          cone.mesh.material.uniforms.uT!.value += dt;
          cone.mesh.material.uniforms.uA!.value = gush;
          const dx = hero.x - p.x;
          const dz = hero.z - p.z;
          const off = Math.atan2(dx, dz) - yaw;
          if (!s.bit && gush > 0.7 && Math.hypot(dx, dz) < SKILLS.api.reach + 0.5 && Math.cos(off) > 0.92 && Math.abs(hero.y - p.y) < 1.8 && on.hit(5)) {
            s.bit = true;
            on.burn();
          }
        }
      } else if (k.name === "perisai") {
        shape(s, 1 - Math.sin(Math.min(1, t / 0.7) * Math.PI) * 0.25);
        if (t > 0.35 && !k.count) {
          k.count = 1;
          s.armor = s.max * SLIME.armor;
          on.spark(tmp.copy(p).setY(p.y + 0.6), 16, "#c79a62", 3, 1.2);
          on.ring(1.6, p, "#c79a62");
        }
      } else {
        face(s, hero.x, hero.z, dt * 8);
        const beat = t % 1;
        shape(s, beat < 0.4 ? 1 - beat * 0.5 : 1 + Math.max(0, 0.7 - beat) * 0.9);
        // one stone a second, five in all
        if (t >= k.count + 0.4 && k.count < 5) {
          k.count++;
          throwStone(s, hero);
        }
      }
      if (k.name !== "kubur" && k.name !== "lompat") p.y = ground(p.x, p.z);
      if (t >= SKILLS[k.name].time) {
        p.y = ground(p.x, p.z);
        stop(s);
      }
    },
    /** A red slime's last act. */
    burst(s: Slime, hero: THREE.Vector3) {
      tmp.copy(s.root.position).setY(s.root.position.y + 0.6);
      on.spark(tmp, 40, "#ff7a2a", 7, 1.8);
      on.spark(tmp, 20, "#ffd23d", 5, 1.4);
      on.ring(SLIME.blast * 1.15, s.root.position, "#ff7a2a");
      on.sound("boom");
      on.shake(0.3);
      slam(s.root.position, hero, SLIME.blast, 16, 12);
    },
    /** Roots and stones outlive the slime that made them. */
    step(dt: number, hero: THREE.Vector3) {
      stepVines(dt, hero);
      stepStones(dt, hero);
    },
    clear() {
      for (const v of vines) v.t = Infinity;
      for (const q of stones) q.live = q.mesh.visible = false;
    },
  };
}
