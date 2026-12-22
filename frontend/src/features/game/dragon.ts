import * as THREE from "three";
import { toon } from "./hero";
import { cold } from "./moon";
import { drape, glow } from "./ultimate";
import { ARENA, type World } from "./world";

/** Naga Es. Every attack paints its reach on the ground during the wind-up. */
export type Move = "cakar" | "napas" | "sayap" | "ekor" | "zaman";
type State = Move | "sleep" | "wake" | "stalk" | "rest" | "dead";
export type DragonHooks = {
  hurt: (amount: number) => void;
  /** Freeze the active character, or everyone. */
  freeze: (seconds: number, everyone: boolean, amount: number) => void;
  fling: (x: number, z: number) => void;
  /** Knock the active character out of the fight for a while. */
  eject: () => void;
  shake: (amount: number) => void;
  spark: (at: THREE.Vector3, count: number, color: string, speed: number, size: number, fall: number) => void;
  sound: (name: "roar" | "ice" | "wing" | "boom") => void;
  say: (text: string, seconds: number) => void;
};
/** Seconds: wind-up, strike, over. `reach` in meters, `cone` is half the arc. */
const MOVES: Record<Move, { wind: number; end: number; reach: number; cone: number; from: number; to: number }> = {
  cakar: { wind: 0.75, end: 1.5, reach: 7.2, cone: 1.0, from: 0, to: 7 },
  napas: { wind: 1.05, end: 3.0, reach: 15, cone: 0.36, from: 4.5, to: 17 },
  sayap: { wind: 0.95, end: 1.9, reach: 11, cone: Math.PI, from: 0, to: 9 },
  ekor: { wind: 0.85, end: 2.0, reach: 9, cone: Math.PI, from: 0, to: 8 },
  zaman: { wind: 1.5, end: 6.2, reach: 20, cone: Math.PI, from: 0, to: 99 },
};
const GLACIER = 4.7;
export const DRAGON_HP = 2600;
const { smoothstep, smootherstep, clamp } = THREE.MathUtils;
type Pose = Record<string, [number, number, number]>;

export function createDragon(scene: THREE.Scene, file: THREE.Object3D, world: World, on: DragonHooks) {
  toon(file, false);
  file.updateMatrixWorld(true);
  const take = (name: string) => {
    const o = file.getObjectByName(name)!;
    o.removeFromParent();
    return o;
  };
  const crystal = new THREE.MeshToonMaterial({ color: "#8fdcff", emissive: "#3f9fe0", emissiveIntensity: 0.45, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  const icy = (o: THREE.Object3D) => {
    o.traverse((m) => {
      if (m instanceof THREE.Mesh) m.material = crystal;
    });
    return o;
  };
  const spire = icy(take("Spire"));
  const block = icy(take("Block"));
  const glacier = icy(take("Glacier"));
  const root = new THREE.Group();
  const spine = file.getObjectByName("Body")!;
  root.add(spine);
  scene.add(root);
  const rest = spine.position.y;
  const joints = new Map<string, THREE.Object3D>();
  spine.traverse((o) => {
    if (o.name && !joints.has(o.name)) joints.set(o.name, o);
  });
  const jaw = joints.get("Jaw")!;

  // ---- arena dressing: a ring of ice with a gap where the causeway lands
  const gate = Math.atan2(-ARENA.x, -ARENA.z);
  for (let i = 0; i < 11; i++) {
    const a = gate + 0.5 + (i / 10) * (Math.PI * 2 - 1);
    const s = spire.clone();
    const x = ARENA.x + Math.sin(a) * ARENA.r;
    const z = ARENA.z + Math.cos(a) * ARENA.r;
    const k = 0.9 + ((i * 7) % 5) * 0.16;
    s.position.set(x, world.height(x, z), z);
    s.rotation.y = i * 2.1;
    s.scale.setScalar(k);
    scene.add(s);
    world.solids.push({ x, z, r: 0.9 * k, top: s.position.y + 2.6 * k });
  }
  const FLAKES = 420;
  const seeds = new Float32Array(FLAKES * 3).map(() => Math.random());
  const snow = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(seeds, 3)),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: { value: 0 } },
      vertexShader: "uniform float uT; void main() { vec3 p = position; p.y = fract(p.y - uT * (0.06 + position.x * 0.05)); p.x += sin(uT * 0.7 + position.z * 30.0) * 0.02; vec4 v = modelViewMatrix * vec4((p - vec3(0.5, 0.0, 0.5)) * vec3(52.0, 15.0, 52.0), 1.0); gl_PointSize = clamp(90.0 / -v.z, 1.5, 9.0); gl_Position = projectionMatrix * v; }",
      fragmentShader: "void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5)) * 0.9); }",
    }),
  );
  snow.position.set(ARENA.x, 0, ARENA.z);
  snow.frustumCulled = false;
  scene.add(snow);

  // ---- warnings and effects
  const markGeo = new THREE.PlaneGeometry(2, 2, 36, 36).rotateX(-Math.PI / 2);
  const mark = new THREE.Mesh(
    markGeo,
    glow(
      `vec2 p = vUv * 2.0 - 1.0; float r = length(p) * 1.05;
       float off = abs(mod(atan(p.x, -p.y) - uYaw + 3.14159, 6.28318) - 3.14159);
       float in1 = smoothstep(uCone, uCone - 0.02, off) * step(r, 1.0);
       float rim = max(smoothstep(0.03, 0.0, abs(r - 0.985)), step(uCone, 3.0) * smoothstep(0.03, 0.0, abs(off - uCone) * r)) * step(off, uCone + 0.02) * step(r, 1.0);
       float fill = step(r, uFill);
       gl_FragColor = vec4(mix(vec3(0.72, 0.02, 0.10), vec3(1.0, 0.25, 0.28), rim), max(rim * 0.95, in1 * (0.20 + fill * 0.30)) * uA);`,
      { blending: THREE.NormalBlending },
    ),
  );
  Object.assign(mark.material.uniforms, { uYaw: { value: 0 }, uCone: { value: 1 }, uFill: { value: 0 } });
  mark.material.fragmentShader = `uniform float uYaw, uCone, uFill;\n${mark.material.fragmentShader}`;
  const breath = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 0.05, 1, 32, 6, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    cold(
      `float a = vUv.x * 6.2832, y = vUv.y;
       float n = fbm(vec2(cos(a), sin(a)) * 2.6 + vec2(0.0, y * 5.0 - uT * 7.0));
       float f = smoothstep(0.30 + y * 0.25, 0.62 + y * 0.2, n + 0.12) * smoothstep(1.0, 0.75, y);
       gl_FragColor = vec4(cold(1.0 - y * 0.5 + (n - 0.5) * 0.5), f * 0.8 * uA);`,
      { blending: THREE.NormalBlending },
    ),
  );
  const heart = new THREE.Mesh(breath.geometry, breath.material);
  heart.scale.set(0.45, 0.45, 0.96);
  breath.add(heart);
  // a gust, a tail sweep and the glacier's landing share one expanding wall
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0),
    cold(
      `float a = vUv.x * 6.2832;
       float n = fbm(vec2(cos(a), sin(a)) * 6.0 + vec2(0.0, vUv.y * 1.4 - uT * 3.0));
       gl_FragColor = vec4(cold(1.0 - vUv.y * 0.6), smoothstep(vUv.y * 0.9, vUv.y * 0.9 + 0.35, n + 0.1) * (1.0 - uT) * 0.9);`,
      { blending: THREE.NormalBlending },
    ),
  );
  let wallT = 1;
  let wallTo = 10;
  let wallTall = 2;
  const gust = (to: number, tall: number) => {
    wallT = 0;
    wallTo = to;
    wallTall = tall;
    wall.position.copy(root.position).setY(ground() - 0.3);
  };
  const SHARDS = 70;
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0).scale(0.5, 1.2, 0.5), crystal, SHARDS);
  const bits = Array.from({ length: SHARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0 }));
  let shardT = 9;
  const shatter = (at: THREE.Vector3, power: number) => {
    shardT = 0;
    for (const b of bits) {
      const a = Math.random() * 6.283;
      const out = power * (0.3 + Math.random());
      b.p.copy(at).add(tmp.set(Math.cos(a), Math.random() * 3, Math.sin(a)).multiplyScalar(power * 0.12));
      b.v.set(Math.cos(a) * out, power * (0.4 + Math.random() * 0.9), Math.sin(a) * out);
      b.size = (0.2 + Math.random() ** 2) * power * 0.055;
    }
  };
  block.visible = glacier.visible = false;
  for (const m of [mark, breath, wall, shards]) {
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
  }
  scene.add(block, glacier);

  // ---- brain
  const home = new THREE.Vector3(ARENA.x, 0, ARENA.z);
  const tmp = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const solid = { x: home.x, z: home.z, r: 1.8, top: 9 };
  world.solids.push(solid);
  let state: State = "sleep";
  let t = 0;
  let clock = 0;
  let facing = gate;
  let last: Move | "" = "";
  let pause = 1;
  let hit = false;
  /** The landed glacier has broken up. */
  let burst = false;
  let away = 0;
  let stride = 0;
  let forced: Move | "" = "";
  /** Health shares at which the glacier comes. */
  let omens = [0.66, 0.33];
  const ground = () => world.height(root.position.x, root.position.z);
  root.position.set(home.x, world.height(home.x, home.z), home.z);
  root.rotation.y = facing;

  const enter = (next: State) => {
    state = next;
    t = 0;
    hit = burst = false;
    mark.visible = breath.visible = false;
    if (next in MOVES) {
      const m = MOVES[next as Move];
      const c = next === "zaman" ? home : root.position;
      drape(markGeo, 36, c.x, c.z, m.reach * 1.05, world.height, 0.14);
      mark.material.uniforms.uYaw!.value = facing;
      // a full circle has no edges to draw, so open it past half a turn
      mark.material.uniforms.uCone!.value = m.cone > 3 ? 9 : m.cone;
      mark.visible = true;
      last = next as Move;
      if (next === "zaman") {
        on.sound("roar");
        on.say("Naga Es: Zaman Es. Lari keluar dari lingkaran merah!", 4);
      } else if (next === "napas") on.sound("ice");
    }
  };
  const turnTo = (x: number, z: number, k: number) => {
    const want = Math.atan2(x - root.position.x, z - root.position.z);
    facing += clamp(Math.atan2(Math.sin(want - facing), Math.cos(want - facing)), -k, k);
  };

  const pose = (dt: number, speed: number) => {
    const s = Math.sin;
    const m = state in MOVES ? MOVES[state as Move] : null;
    const wound = m ? smootherstep(t / m.wind, 0, 1) : 0;
    const p: Pose = {};
    const air = state === "zaman" && t < 5.2;
    let crouch = 0;
    let snap = 7;
    const sway = s(clock * 1.3);
    // wings half folded, tail and neck always alive
    let flap = 0.1 + s(clock * 1.6) * 0.05;
    let fold = 0.75;
    let hand = 0.7;
    p.Neck1 = [-0.05 + s(clock * 1.6) * 0.03, sway * 0.08, 0];
    p.Neck2 = [0.06, sway * 0.08, 0];
    p.Neck3 = [0.10, sway * 0.06, 0];
    p.Head = [0.12 + s(clock * 1.6 + 1) * 0.03, sway * 0.05, 0];
    p.Jaw = [0.04, 0, 0];
    for (let i = 1; i <= 5; i++) p[`Tail${i}`] = [0, s(clock * 1.5 - i * 0.7) * 0.13, 0];
    const step = s(stride) * Math.min(speed / 3, 1);
    const lift = Math.cos(stride) * Math.min(speed / 3, 1);
    p.FrontL = [-step * 0.45, 0, 0];
    p.FrontR = [step * 0.45, 0, 0];
    p.HindL = [step * 0.4, 0, 0];
    p.HindR = [-step * 0.4, 0, 0];
    p.ClawL = [Math.max(0, lift) * 0.5, 0, 0];
    p.ClawR = [Math.max(0, -lift) * 0.5, 0, 0];
    p.Body = [0, 0, 0];
    if (state === "sleep" || state === "dead") {
      crouch = 1.15;
      fold = 1.0;
      hand = 1.0;
      snap = 4;
      p.FrontL = p.FrontR = [-1.25, 0, 0];
      p.ClawL = p.ClawR = [0.3, 0, 0];
      p.HindL = p.HindR = [-0.9, 0, 0];
      p.FootL = p.FootR = [1.5, 0, 0];
      p.Neck1 = [0.75, 0.25, 0];
      p.Neck2 = [0.45, 0.3, 0];
      p.Neck3 = [-0.25, 0.3, 0];
      p.Head = [-0.6 + s(clock) * 0.02, 0.1, 0];
      if (state === "dead") p.Body = [0, 0, smoothstep(t, 0.2, 1.4) * 0.5];
    } else if (state === "wake") {
      const roar = smoothstep(t, 0.7, 1.1) * (1 - smoothstep(t, 2.1, 2.5));
      flap = 0.1 + roar * 0.55 + s(clock * 14) * 0.06 * roar;
      fold = 0.75 - roar * 0.8;
      hand = 0.7 - roar * 0.7;
      p.Neck1 = [-0.35 * roar, 0, 0];
      p.Head = [-0.35 * roar, s(clock * 22) * 0.05 * roar, 0];
      p.Jaw = [0.7 * roar, 0, 0];
    } else if (state === "rest") {
      // spent after the glacier: head low, open to attack
      crouch = 0.35;
      flap = -0.35;
      fold = 0.5;
      p.Neck1 = [0.6, 0, 0];
      p.Neck2 = [0.35, 0, 0];
      p.Head = [-0.5, 0, 0];
      p.Jaw = [0.25 + s(clock * 5) * 0.12, 0, 0];
    } else if (state === "cakar") {
      const w = smoothstep(t, 0.68, 0.86);
      snap = t < 0.68 ? 9 : 26;
      p.Body = [-0.22 + w * 0.34, 0.35 - w * 0.8, 0];
      p.FrontR = [-1.7 + w * 0.9, 0, -0.7 + w * 1.4];
      p.ClawR = [-0.7 + w * 0.6, 0, 0];
      p.Neck1 = [-0.15 + w * 0.45, -0.2 + w * 0.3, 0];
      p.Jaw = [0.5, 0, 0];
      flap = 0.45 - w * 0.4;
      fold = 0.4;
    } else if (state === "napas") {
      const w = smoothstep(t, 0.95, 1.15) * (1 - smoothstep(t, 2.6, 2.8));
      snap = 12;
      p.Neck1 = [-0.45 * wound + w * 0.75, 0, 0];
      p.Neck2 = [-0.35 * wound + w * 0.6, 0, 0];
      p.Neck3 = [-0.1 + w * 0.15, 0, 0];
      p.Head = [0.55 * wound - w * 0.75, s(clock * 30) * 0.02 * w, 0];
      p.Jaw = [0.1 + w * 0.65, 0, 0];
      p.Body = [-0.10 * wound + w * 0.12, 0, 0];
    } else if (state === "sayap") {
      const w = smoothstep(t, 0.9, 1.08);
      snap = t < 0.9 ? 8 : 30;
      flap = 0.85 * wound - w * 1.5 + smoothstep(t, 1.25, 1.6) * 0.8;
      fold = 0.75 - wound * 1.05;
      hand = 0.7 - wound * 0.75;
      p.Body = [-0.32 * wound + w * 0.42, 0, 0];
      p.FrontL = p.FrontR = [-0.5 * wound + w * 0.5, 0, 0];
      p.Neck1 = [0.1 * wound, 0, 0];
    } else if (state === "ekor") {
      const w = smoothstep(t, 0.85, 1.0) * (1 - smoothstep(t, 1.5, 1.8));
      snap = 14;
      crouch = 0.25 * wound;
      for (let i = 1; i <= 5; i++) p[`Tail${i}`] = [i === 1 ? 0.1 : 0.02, (-0.30 * wound + w * 0.62) * (0.7 + i * 0.1), 0];
      p.Neck1 = [0.1, 0.35 * wound - w * 0.6, 0];
      fold = 0.5;
    }
    if (air) {
      const beat = s(clock * 8.5);
      flap = 0.15 + beat * 0.65;
      fold = -0.1;
      hand = -0.05 + Math.cos(clock * 8.5) * 0.25;
      snap = 18;
      p.FrontL = p.FrontR = [0.9, 0, 0];
      p.HindL = p.HindR = [1.0, 0, 0];
      p.Neck1 = [0.2, 0, 0];
      crouch = -beat * 0.25;
    }
    p.WingL = [0, fold, flap];
    p.WingR = [0, -fold, -flap];
    p.HandL = [0, hand, flap * 0.35];
    p.HandR = [0, -hand, -flap * 0.35];
    const k = 1 - Math.exp(-dt * snap);
    joints.forEach((o, name) => {
      const [x, y, z] = p[name] ?? [0, 0, 0];
      o.rotation.x += (x - o.rotation.x) * k;
      o.rotation.y += (y - o.rotation.y) * k;
      o.rotation.z += (z - o.rotation.z) * k;
    });
    spine.position.y += (rest - crouch - spine.position.y) * k;
  };

  return {
    root,
    get awake() {
      return state !== "sleep" && state !== "dead";
    },
    get flying() {
      return state === "zaman" && t < 5.2;
    },
    /** For development and recordings: play this move next. */
    force: (move: Move) => {
      if (state === "sleep") enter("stalk");
      forced = move;
      pause = 0;
    },
    reset() {
      if (state === "dead") return;
      root.position.set(home.x, world.height(home.x, home.z), home.z);
      facing = gate;
      omens = [0.66, 0.33];
      glacier.visible = false;
      enter("sleep");
    },
    die() {
      enter("dead");
      glacier.visible = false;
      on.sound("roar");
      on.shake(0.5);
    },
    /** `share` is health left, 0..1. Returns true once it has given up the chase and should heal. */
    step(dt: number, hero: THREE.Vector3, high: number, busy: boolean, share: number) {
      clock += dt;
      t += dt;
      const dx = hero.x - root.position.x;
      const dz = hero.z - root.position.z;
      const d = Math.hypot(dx, dz);
      const fromHome = Math.hypot(hero.x - home.x, hero.z - home.z);
      const off = Math.atan2(dx, dz) - facing;
      const front = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      let speed = 0;
      let quit = false;

      if (state === "sleep") {
        if (fromHome < 21) {
          enter("wake");
          on.say("Naga Es terbangun!", 3);
        }
      } else if (state === "wake") {
        turnTo(hero.x, hero.z, dt * 2);
        if (!hit && t > 0.9) {
          hit = true;
          on.sound("roar");
          on.shake(0.4);
        }
        if (t > 2.6) enter("stalk");
      } else if (state === "stalk") {
        turnTo(hero.x, hero.z, dt * 2.2);
        pause -= dt;
        if (d > 5.5) {
          speed = 3.4;
          const nx = root.position.x + Math.sin(facing) * speed * dt;
          const nz = root.position.z + Math.cos(facing) * speed * dt;
          if (Math.hypot(nx - home.x, nz - home.z) < ARENA.r - 5) root.position.set(nx, 0, nz);
          else speed = 0;
        }
        away = fromHome > 36 ? away + dt : 0;
        if (away > 5) {
          away = 0;
          quit = true;
        } else if (pause <= 0 && !busy) {
          let pick: Move | undefined;
          if (forced) pick = forced;
          else if (omens.length && share < omens[0]!) {
            omens = omens.filter((o) => share < 0 || o < share);
            pick = "zaman";
          } else {
            const fit = (Object.keys(MOVES) as Move[]).filter((k) => k !== "zaman" && k !== last && d >= MOVES[k].from && d <= MOVES[k].to && (MOVES[k].cone > 3 || front < 0.5));
            pick = fit[Math.floor(Math.random() * fit.length)];
          }
          forced = "";
          if (pick) enter(pick);
        }
      } else if (state === "rest") {
        if (t > 5) enter("stalk");
      } else if (state === "dead") {
        if (t > 1.9 && root.visible) {
          root.visible = false;
          shatter(tmp.copy(root.position).setY(root.position.y + 1.5), 13);
          on.sound("ice");
          on.shake(0.5);
        }
      } else {
        const m = MOVES[state];
        const fill = clamp(t / (state === "zaman" ? GLACIER : m.wind), 0, 1);
        mark.material.uniforms.uFill!.value = fill;
        mark.material.uniforms.uA!.value = smoothstep(t, 0, 0.2) * (state === "zaman" ? 1 : 1 - smoothstep(t, m.wind, m.wind + 0.25));
        if (state === "cakar") {
          if (!hit && t > m.wind) {
            hit = true;
            on.shake(0.2);
            on.sound("boom");
            for (let i = -2; i <= 2; i++) on.spark(tmp.set(root.position.x + Math.sin(facing + i * 0.3) * 5, ground() + 0.3, root.position.z + Math.cos(facing + i * 0.3) * 5), 7, "#d6f2ff", 4, 1.7, 9);
            if (d < m.reach && front < m.cone && high < 3) on.hurt(16);
          }
        } else if (state === "napas") {
          const on1 = smoothstep(t, 1.0, 1.25) * (1 - smoothstep(t, 2.5, 2.75));
          if (t > m.wind) turnTo(hero.x, hero.z, dt * 0.42);
          breath.visible = on1 > 0.01;
          jaw.getWorldPosition(mouth);
          mouth.x += Math.sin(facing) * 1.1;
          mouth.z += Math.cos(facing) * 1.1;
          aim.set(root.position.x + Math.sin(facing) * m.reach, ground() - 0.6, root.position.z + Math.cos(facing) * m.reach).sub(mouth);
          const long = aim.length();
          breath.position.copy(mouth);
          breath.quaternion.setFromUnitVectors(Z, aim.normalize());
          const gush = smoothstep(t, 1.0, 1.35);
          breath.scale.set(4.4 * gush + 0.01, 3.0 * gush + 0.01, long * gush + 0.01);
          breath.material.uniforms.uA!.value = on1;
          if (on1 > 0.4) {
            on.spark(tmp.copy(mouth).addScaledVector(aim, long * (0.3 + Math.random() * 0.7)), 2, "#e6f8ff", 3, 1.2, 4);
            if (!hit && t > 1.3 && d < m.reach && front < m.cone && high < 4) {
              hit = true;
              on.freeze(3, false, 12);
              pause = 1.4;
            }
          }
        } else if (state === "sayap") {
          if (!hit && t > m.wind + 0.05) {
            hit = true;
            gust(m.reach + 5, 2.6);
            on.sound("wing");
            on.shake(0.3);
            if (d < m.reach && high < 7) {
              on.hurt(10);
              on.fling(dx / (d || 1), dz / (d || 1));
            }
          }
        } else if (state === "ekor") {
          const spin = smootherstep(t, m.wind, 1.55);
          root.rotation.y = facing + spin * Math.PI * 2;
          if (t > m.wind && t < 1.5) on.spark(tmp.set(root.position.x - Math.sin(root.rotation.y) * 6, ground() + 0.3, root.position.z - Math.cos(root.rotation.y) * 6), 2, "#ffffff", 4, 1.6, 8);
          if (!hit && t > m.wind + 0.15) {
            hit = true;
            gust(m.reach + 1, 1.2);
            on.sound("wing");
            on.shake(0.22);
            // the sweep runs along the ground, so a jump clears it
            if (d < m.reach && high < 0.9) {
              on.hurt(14);
              on.eject();
            }
          }
        } else {
          // up out of sight, the glacier comes down, then it lands beside the crater
          const up = smootherstep(t, 0.5, 2.0) * (1 - smootherstep(t, 5.0, 6.1));
          root.position.y = ground() + up * 34;
          if (t < 1.4) {
            root.position.x += (home.x - root.position.x) * Math.min(1, dt * 1.6);
            root.position.z += (home.z - 6 - root.position.z) * Math.min(1, dt * 1.6);
          }
          // it grows in the sky, hangs there, then plunges and stands in the ground for a moment
          const drop = clamp((t - 3.7) / (GLACIER - 3.7), 0, 1);
          glacier.visible = t > 1.3 && t < GLACIER + 0.55;
          glacier.position.set(home.x, world.height(home.x, home.z) + 12 * (1 - drop ** 2.6) - drop ** 8 * 2.2, home.z);
          glacier.rotation.y = Math.min(t, GLACIER) * 0.35;
          glacier.scale.setScalar(1.5 * smootherstep(t, 1.3, 3.2) + 0.01);
          if (glacier.visible) on.spark(tmp.copy(glacier.position).add(scale.set((Math.random() - 0.5) * 9, 9, (Math.random() - 0.5) * 9)), 2, "#e6f8ff", 2, 2.4, 0);
          if (!hit && t >= GLACIER) {
            hit = true;
            mark.visible = false;
            gust(m.reach + 10, 7);
            wall.position.set(home.x, world.height(home.x, home.z) - 0.5, home.z);
            on.sound("boom");
            on.sound("ice");
            on.shake(0.9);
            if (fromHome < m.reach) on.freeze(5, true, 45);
          }
          if (hit && !burst && t >= GLACIER + 0.55) {
            burst = true;
            shatter(tmp.copy(home).setY(world.height(home.x, home.z) + 2), 20);
            on.sound("ice");
            on.shake(0.4);
          }
        }
        if (state !== "zaman" && t > m.wind + 0.3) mark.visible = false;
        if (t > m.end) {
          pause = Math.max(pause, 0.7 + Math.random() * 0.6);
          enter(state === "zaman" ? "rest" : "stalk");
        }
      }

      const inAir = state === "zaman";
      if (!inAir) root.position.y = ground();
      if (state !== "ekor") root.rotation.y = facing;
      stride += dt * (2 + speed * 1.7) * Math.min(speed, 1);
      solid.x = root.position.x;
      solid.z = root.position.z;
      solid.top = state === "dead" || (inAir && t > 0.6 && t < 5.8) ? -99 : root.position.y + 4;
      pose(dt, speed);
      return quit;
    },
    /** Effects that keep moving whatever the dragon does. `ice` shows the block around a frozen hero. */
    effects(dt: number, hero: THREE.Vector3, ice: boolean) {
      snow.visible = Math.hypot(hero.x - home.x, hero.z - home.z) < 75;
      snow.material.uniforms.uT!.value += dt;
      breath.material.uniforms.uT!.value += dt;
      wallT = Math.min(1, wallT + dt / 0.75);
      wall.visible = wallT < 1;
      const r = 1.5 + wallTo * (1 - (1 - wallT) ** 3);
      wall.scale.set(r, wallTall * (1 - wallT * 0.4), r);
      wall.material.uniforms.uT!.value = wallT;
      if (block.visible && !ice) {
        shatter(tmp.copy(block.position).setY(block.position.y + 0.8), 5);
        on.sound("ice");
      }
      block.visible = ice;
      block.position.copy(hero);
      shardT += dt;
      shards.visible = shardT < 2.6;
      if (!shards.visible) return;
      bits.forEach((b, i) => {
        b.v.y -= 20 * dt;
        b.p.addScaledVector(b.v, dt);
        const floor = Math.max(world.height(b.p.x, b.p.z), 0) + b.size * 0.4;
        if (b.p.y < floor) {
          b.p.y = floor;
          b.v.set(b.v.x * 0.4, Math.abs(b.v.y) * 0.3, b.v.z * 0.4);
        }
        shards.setMatrixAt(i, m4.compose(b.p, quat.setFromAxisAngle(tmp.set(1, i % 3, 0.5).normalize(), shardT * 5 + i), scale.setScalar(b.size * smoothstep(2.6 - shardT, 0, 0.9))));
      });
      shards.instanceMatrix.needsUpdate = true;
    },
  };
}
