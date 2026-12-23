import * as THREE from "three";
import { follow, toon } from "./hero";
import { coarsen, release } from "./lod";
import { cold } from "./moon";
import { drape, glow } from "./ultimate";
import { ARENA, type World } from "./world";

/** Naga Es. Every attack paints its reach on the ground during the wind-up. */
export type Move = "cakar" | "napas" | "sayap" | "ekor" | "zaman" | "kristal" | "panggil";
type State = Move | "fly" | "sleep" | "wake" | "stalk" | "rest" | "dead";
export type DragonHooks = {
  hurt: (amount: number) => void;
  /** Freeze the active character, or everyone. */
  freeze: (seconds: number, everyone: boolean, amount: number) => void;
  fling: (x: number, z: number) => void;
  /** Knock the active character out of the fight for a while. */
  eject: () => void;
  /** A crystal struck: slower feet and slower attacks. */
  chill: () => void;
  /** Slimes it called that are still alive, and the call itself. */
  allies: () => number;
  summon: () => void;
  /** The moment to jump over the glacier's shock. */
  cue: () => void;
  /** The shock passed under the hero. */
  dodged: () => void;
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
  // from half health on; no circle on the ground because neither strikes a place
  kristal: { wind: 0.9, end: 1.7, reach: 0, cone: Math.PI, from: 0, to: 99 },
  panggil: { wind: 1.0, end: 2.4, reach: 0, cone: Math.PI, from: 0, to: 99 },
};
const GLACIER = 4.7;
/** Zaman Es, seconds: the dragon hangs in the air, breathes the glacier into being, then throws it down. */
const FORGE = { aloft: 1.45, from: 1.35, full: 3.3, throw: 3.7, land: 5.0 };
/** Where the glacier forms and where the dragon hovers: beside it as the hero sees it, so the ice never hides the breath. */
const SKY = { ice: 11, back: 4, side: 11.5, up: 14 };
/** The jump cue comes this long before the glacier lands; a jump lasts about 0.75 s. */
const CUE = 0.62;
/** Fence of ice during Zaman Es: where the spikes stand, and how far the hero can go. */
const FENCE = { at: 19.6, inside: 17, outside: 21 };
/** Share of the fence that stays up for the whole fight: there is no way out. */
const LOCK = 0.3;
/** Radius of its trunk, meters. */
const BODY = 2.2;
/** Flying crystals and how they hunt. */
const CRYSTALS = { count: 6, every: 0.9, speed: 11, turn: 2.1, life: 3.2 };
export const DRAGON_HP = 2600;
const { smoothstep, smootherstep, clamp } = THREE.MathUtils;
type Pose = Record<string, [number, number, number]>;

export function createDragon(scene: THREE.Object3D, file: THREE.Object3D, world: World, on: DragonHooks) {
  toon(file, false, true);
  coarsen(file, 40);
  file.updateMatrixWorld(true);
  const take = (name: string) => {
    const o = file.getObjectByName(name)!;
    o.removeFromParent();
    return o;
  };
  const crystal = new THREE.MeshToonMaterial({ color: "#8fdcff", emissive: "#3f9fe0", emissiveIntensity: 0.45, transparent: true, opacity: 0.86, side: THREE.DoubleSide, forceSinglePass: true });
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
  spine.traverse((o) => {
    if (o instanceof THREE.Mesh) release(o.geometry);
  });
  root.add(spine);
  scene.add(root);
  const rest = spine.position.y;
  const joints = new Map<string, THREE.Object3D>();
  spine.traverse((o) => {
    if (o.name && !joints.has(o.name)) joints.set(o.name, o);
  });
  const jaw = joints.get("Jaw")!;
  const head = joints.get("Head")!;
  const speeds = new Map([...joints.keys()].map((name) => [name, new THREE.Vector3()]));
  const sink = new THREE.Vector3();
  /** World point between the open jaws, just behind the front teeth. */
  const findMouth = (to: THREE.Vector3) => {
    root.updateWorldMatrix(true, true);
    head.localToWorld(to.set(0, -0.06, 0.85));
    return to.lerp(jaw.localToWorld(low.set(0, 0.05, 0.85)), 0.5);
  };
  const low = new THREE.Vector3();

  // ---- arena dressing: a ring of ice with a gap where the causeway lands
  const gate = Math.atan2(-ARENA.x, -ARENA.z);
  const RING = 11;
  const ring = new THREE.InstancedMesh((spire as THREE.Mesh).geometry, crystal, RING);
  const put = new THREE.Object3D();
  for (let i = 0; i < RING; i++) {
    const a = gate + 0.5 + (i / (RING - 1)) * (Math.PI * 2 - 1);
    const x = ARENA.x + Math.sin(a) * ARENA.r;
    const z = ARENA.z + Math.cos(a) * ARENA.r;
    const k = 0.9 + ((i * 7) % 5) * 0.16;
    put.position.set(x, world.height(x, z), z);
    put.rotation.y = i * 2.1;
    put.scale.setScalar(k);
    put.updateMatrix();
    ring.setMatrixAt(i, put.matrix);
    world.solids.push({ x, z, r: 0.9 * k, top: put.position.y + 2.6 * k });
  }
  ring.castShadow = ring.receiveShadow = true;
  /** Everything that belongs to the isle and rises with it. */
  const dressing = new THREE.Group();
  dressing.add(ring);
  scene.add(dressing);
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
       gl_FragColor = vec4(cold(0.86 - y * 0.42 + (n - 0.5) * 0.8), f * 0.95 * uA);`,
      { blending: THREE.NormalBlending },
    ),
  );
  const heart = new THREE.Mesh(breath.geometry, breath.material);
  heart.scale.set(0.45, 0.45, 0.96);
  breath.add(heart);
  // cold light gathering in the throat before the breath, and in the middle of the growing glacier
  const spark = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    cold("float r = length(vUv * 2.0 - 1.0); gl_FragColor = vec4(cold(1.0 - r * 0.6), (smoothstep(1.0, 0.0, r) * 0.55 + smoothstep(0.45, 0.2, r)) * uA);", { blending: THREE.NormalBlending, depthTest: false }),
  );
  // splinters that fly in from all sides and become part of the glacier
  const CHIPS = 48;
  const chips = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0).scale(0.32, 1, 0.32), crystal, CHIPS);
  const forge = (at: THREE.Vector3) => {
    chips.visible = t > FORGE.from - 0.4 && t < FORGE.full + 0.2;
    if (!chips.visible) return;
    for (let i = 0; i < CHIPS; i++) {
      const born = FORGE.from - 0.4 + (i / CHIPS) * (FORGE.full - FORGE.from - 0.45);
      const k = clamp((t - born) / 0.85, 0, 1);
      const a = i * 2.4 + k * k * 3.2;
      const r = 11 * (1 - k * k) + 0.6;
      const y = 4 + Math.sin(i * 1.7) * 5 * (1 - k * 0.7);
      tmp.set(at.x + Math.sin(a) * r, at.y + y, at.z + Math.cos(a) * r);
      quat.setFromUnitVectors(UP, low.set(at.x - tmp.x, at.y + 4 - tmp.y, at.z - tmp.z).normalize());
      chips.setMatrixAt(i, m4.compose(tmp, quat, scale.setScalar(k <= 0 || k >= 1 ? 0 : (0.55 + (i % 4) * 0.22) * smoothstep(k, 0, 0.25))));
    }
    chips.instanceMatrix.needsUpdate = true;
  };
  /** Glacier size: it grows in five bursts, one for each time the frost bites. */
  const grown = () => {
    const k = clamp((t - FORGE.from) / (FORGE.full - FORGE.from), 0, 1) * 5;
    return (Math.floor(k) + smootherstep(k % 1, 0, 0.45)) / 5;
  };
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

  const SPIKES = 44;
  const fence = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 1, 6).translate(0, 0.5, 0), crystal, SPIKES);
  let fenced = 0;
  /** Which side of the fence the hero was on when it rose: 1 inside, -1 outside, 0 no fence. */
  let side = 0;
  const eye = new THREE.Vector3();
  const raiseFence = (up: number) => {
    fenced = up;
    fence.visible = up > 0.01;
    if (!fence.visible) return void (side = 0);
    for (let i = 0; i < SPIKES; i++) {
      const a = (i / SPIKES) * Math.PI * 2;
      const x = ARENA.x + Math.sin(a) * FENCE.at;
      const z = ARENA.z + Math.cos(a) * FENCE.at;
      const tall = 9 + ((i * 5) % 7) * 0.75;
      // spikes the camera backs into step aside, or they would fill the screen
      const out = Math.hypot(eye.x - ARENA.x, eye.z - ARENA.z);
      const clear = side > 0 && out > FENCE.at - 2.5 && ((x - ARENA.x) * (eye.x - ARENA.x) + (z - ARENA.z) * (eye.z - ARENA.z)) / (FENCE.at * out) > 0.68;
      fence.setMatrixAt(i, m4.compose(tmp.set(x, Math.max(world.height(x, z), 0) - 0.5, z), quat.setFromAxisAngle(scale.set(0, 1, 0), i * 1.9), clear ? scale.setScalar(0.001) : scale.set(1, tall * up, 1)));
    }
    fence.instanceMatrix.needsUpdate = true;
  };

  // ---- from half health on: hunting crystals and the ice shield
  const gem = new THREE.OctahedronGeometry(0.42, 0).scale(0.55, 0.55, 1.9);
  const gemMat = new THREE.MeshToonMaterial({ color: "#d9f6ff", emissive: "#4ab8ff", emissiveIntensity: 0.9 });
  const gems = Array.from({ length: CRYSTALS.count }, () => {
    const mesh = new THREE.Mesh(gem, gemMat);
    mesh.visible = false;
    mesh.castShadow = true;
    scene.add(mesh);
    return { mesh, v: new THREE.Vector3(), wait: 0, life: 0 };
  });
  const flying = () => gems.some((g) => g.mesh.visible);
  const stepGems = (dt: number, hero: THREE.Vector3) => {
    gems.forEach((g, i) => {
      if (!g.mesh.visible) return;
      const p = g.mesh.position;
      tmp.set(hero.x, hero.y + 0.9, hero.z).sub(p);
      const far = tmp.length();
      tmp.normalize();
      if (g.wait > 0) {
        // circles over the dragon until its turn, tip on the hero
        g.wait -= dt;
        const a = clock * 1.6 + (i / CRYSTALS.count) * Math.PI * 2;
        aim.set(root.position.x + Math.sin(a) * 3.4, ground() + 6.4 + Math.sin(clock * 3 + i) * 0.25, root.position.z + Math.cos(a) * 3.4);
        p.lerp(aim, 1 - Math.exp(-dt * 6));
        g.mesh.quaternion.setFromUnitVectors(Z, tmp);
        g.v.copy(tmp);
        if (g.wait <= 0) {
          g.life = CRYSTALS.life;
          on.sound("ice");
        }
        return;
      }
      // turns only so fast, so a sidestep at the last moment shakes it off
      const bend = g.v.angleTo(tmp);
      if (bend > 1e-4) g.v.lerp(tmp, Math.min(1, (CRYSTALS.turn * dt) / bend)).normalize();
      p.addScaledVector(g.v, CRYSTALS.speed * dt);
      g.mesh.quaternion.setFromUnitVectors(Z, g.v);
      if (Math.random() < dt * 30) on.spark(p, 1, "#bfeaff", 0.4, 0.8, 0);
      g.life -= dt;
      const struck = far < 0.85;
      if (!struck && g.life > 0 && p.y > Math.max(world.height(p.x, p.z), 0)) return;
      g.mesh.visible = false;
      on.spark(p, 12, "#d6f2ff", 3, 1.2, 8);
      if (struck) on.chill();
    });
  };
  const guard = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 3),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: "varying vec3 vP, vN, vV; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vV; uniform float uA, uT;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
          vec3 q = abs(fract(vP * 3.2 + 0.5) - 0.5);
          float facet = smoothstep(0.06, 0.0, min(q.x, min(q.y, q.z)));
          float sweep = smoothstep(0.9, 1.0, sin(vP.y * 4.0 - uT * 2.0));
          gl_FragColor = vec4(mix(vec3(0.35, 0.75, 1.0), vec3(0.95, 1.0, 1.0), rim), (rim * 0.7 + facet * 0.22 + sweep * 0.14 + 0.05) * uA);
          #include <colorspace_fragment>
        }`,
    }),
  );
  for (const m of [mark, breath, wall, shards, fence, guard, spark, chips]) {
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
  const UP = new THREE.Vector3(0, 1, 0);
  /** Where the breath goes, and where the dragon hovers during Zaman Es. */
  const goal = new THREE.Vector3();
  const perch = new THREE.Vector3();
  let bites = 0;
  let turning = 0;
  let wing = 0;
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
  /** The hero is in, and how far the lasting part of the fence has grown. */
  let locked = false;
  let bars = 0;
  /** Strength of the breath while the story moves the dragon. */
  let blowing = 0;
  let stride = 0;
  let forced: Move | "" = "";
  /** Health shares at which the glacier comes. */
  let omens = [0.66, 0.33];
  /** At half health: shield raised, the new moves it uses first, and rests between them. */
  let risen = false;
  let opening: Move[] = [];
  let gemRest = 0;
  let callRest = 0;
  let cued = false;
  /** Highest the hero was around the moment of impact. */
  let leapt = 0;
  const ground = () => world.height(root.position.x, root.position.z);
  root.position.set(home.x, world.height(home.x, home.z), home.z);
  root.rotation.y = facing;

  const enter = (next: State) => {
    state = next;
    t = 0;
    hit = burst = cued = false;
    leapt = 0;
    mark.visible = breath.visible = spark.visible = chips.visible = false;
    bites = 0;
    if (next in MOVES) {
      const m = MOVES[next as Move];
      const c = next === "zaman" ? home : root.position;
      if (m.reach) drape(markGeo, 36, c.x, c.z, m.reach * 1.05, world.height, 0.14);
      mark.material.uniforms.uYaw!.value = facing;
      // a full circle has no edges to draw, so open it past half a turn
      mark.material.uniforms.uCone!.value = m.cone > 3 ? 9 : m.cone;
      mark.visible = m.reach > 0;
      last = next as Move;
      if (next === "zaman") {
        on.sound("roar");
        on.say("Zaman Es! Pagar es menutup arena. Lompat saat esnya jatuh.", 3.2);
      } else if (next === "napas") on.sound("ice");
    }
  };
  const turnTo = (x: number, z: number, k: number) => {
    const want = Math.atan2(x - root.position.x, z - root.position.z);
    const by = clamp(Math.atan2(Math.sin(want - facing), Math.cos(want - facing)), -k, k);
    facing += by;
    turning = Math.max(turning, Math.min(Math.abs(by) / k, 1));
  };

  /** Pitch the head so the middle of the open mouth points at `goal`; positive looks down. */
  const aimHead = (p: Pose, gape: number, share: number) => {
    const flat = Math.hypot(goal.x - mouth.x, goal.z - mouth.z);
    const down = Math.atan2(mouth.y - goal.y, flat) - gape / 2;
    const body = (p.Body?.[0] ?? 0) + (p.Neck1?.[0] ?? 0) + (p.Neck2?.[0] ?? 0) + (p.Neck3?.[0] ?? 0);
    p.Head = [THREE.MathUtils.lerp(p.Head?.[0] ?? 0, clamp(down - body, -1.3, 1.3), share), p.Head?.[1] ?? 0, 0];
  };

  /** Blow from the mouth toward `to`; `gush` 0..1 is how far it has got. */
  const breathe = (to: THREE.Vector3, gush: number, wide: number, tall: number, alpha: number) => {
    breath.visible = alpha > 0.01;
    aim.copy(to).sub(mouth);
    const long = aim.length();
    breath.position.copy(mouth);
    breath.quaternion.setFromUnitVectors(Z, aim.normalize());
    breath.scale.set(wide * gush + 0.01, tall * gush + 0.01, long * gush + 0.01);
    breath.material.uniforms.uA!.value = alpha;
  };
  const throat = (alpha: number, size: number) => {
    spark.visible = alpha > 0.01;
    spark.position.copy(mouth);
    spark.quaternion.setFromRotationMatrix(m4.lookAt(eye, mouth, UP));
    spark.scale.setScalar(size * (0.6 + alpha * 0.7 + Math.sin(clock * 40) * 0.08) + 0.01);
    spark.material.uniforms.uA!.value = alpha;
  };

  const pose = (dt: number, speed: number) => {
    const s = Math.sin;
    const m = state in MOVES ? MOVES[state as Move] : null;
    const wound = m ? smootherstep(t / m.wind, 0, 1) : 0;
    const p: Pose = {};
    const staged = state === "fly";
    const air = staged || (state === "zaman" && t > 0.5 && t < FORGE.land + 0.85);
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
    // diagonal pairs; a foot lifts only while its leg swings forward
    const walk = Math.max(Math.min(speed / 3, 1), turning * 0.45);
    const step = s(stride) * walk;
    const lift = Math.cos(stride) * walk;
    p.FrontL = [-step * 0.42 - Math.max(0, lift) * 0.2, 0, 0];
    p.FrontR = [step * 0.42 - Math.max(0, -lift) * 0.2, 0, 0];
    p.HindL = [step * 0.4 - Math.max(0, -lift) * 0.25, 0, 0];
    p.HindR = [-step * 0.4 - Math.max(0, lift) * 0.25, 0, 0];
    p.ClawL = [Math.max(0, lift) * 0.75, 0, 0];
    p.ClawR = [Math.max(0, -lift) * 0.75, 0, 0];
    p.FootL = [Math.max(0, -lift) * 0.65, 0, 0];
    p.FootR = [Math.max(0, lift) * 0.65, 0, 0];
    // the weight rolls from side to side, the neck swings against it, the tail follows
    p.Body = [s(stride * 2) * 0.02 * walk, -step * 0.06, lift * 0.045];
    p.Neck1 = [p.Neck1[0] + s(stride * 2 + 0.6) * 0.045 * walk, p.Neck1[1] + step * 0.07, 0];
    if (walk > 0.05) for (let i = 1; i <= 5; i++) p[`Tail${i}`] = [0, s(clock * 1.5 - i * 0.7) * 0.13 + s(stride - i * 0.6) * 0.07 * walk, 0];
    crouch = Math.abs(lift) * 0.05 * walk;
    let lunge = 0;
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
    } else if (state === "wake" || state === "panggil") {
      const from = state === "panggil" ? 0.5 : 0.7;
      const roar = smoothstep(t, from, from + 0.4) * (1 - smoothstep(t, 2.1, 2.5));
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
      // rears back on the hind legs, rakes across and down with the weight behind it, then steps back
      const w = smootherstep(t, 0.6, 0.82);
      const back = smootherstep(t, 1.0, MOVES.cakar.end);
      const on2 = wound * (1 - back);
      snap = back > 0 ? 8 : t < 0.6 ? 8 : 24;
      lunge = (-0.35 * wound + w * 1.35) * (1 - back);
      crouch = (-0.25 * wound + w * 0.55) * (1 - back);
      p.Body = [(-0.30 * wound + w * 0.46) * (1 - back), (0.28 * wound - w * 0.55) * (1 - back), 0];
      p.FrontR = [(-1.75 * wound + w * 0.95) * (1 - back), 0, (-0.55 * wound + w * 0.85) * (1 - back)];
      p.ClawR = [(-0.35 * wound + w * 0.1) * (1 - back), 0, 0];
      p.FrontL = [(0.28 * wound - w * 0.5) * (1 - back), 0, 0];
      p.HindL = [(0.2 * wound + w * 0.25) * (1 - back), 0, 0];
      p.HindR = [(0.2 * wound - w * 0.35) * (1 - back), 0, 0];
      p.Neck1 = [(-0.2 * wound + w * 0.35) * (1 - back), (-0.25 * wound + w * 0.45) * (1 - back), 0];
      p.Head = [0.12 * on2, 0, (w - 0.5) * 0.25 * on2];
      p.Jaw = [0.04 + 0.5 * on2, 0, 0];
      flap = 0.1 + (0.45 - w * 0.5) * on2;
      fold = 0.75 - 0.45 * on2;
    } else if (state === "napas") {
      // draws a deep breath with the head thrown back, then leans into the blast
      const w = smootherstep(t, 0.85, 1.1) * (1 - smootherstep(t, 2.55, 2.95));
      const draw = wound * (1 - smootherstep(t, 0.85, 1.1));
      const gape = 0.08 + draw * 0.22 + w * 0.68;
      snap = t < 1.2 ? 12 : 9;
      crouch = -0.12 * draw + w * 0.22;
      lunge = -0.35 * draw + w * 0.3;
      p.Neck1 = [-0.42 * draw + w * 0.3, 0, 0];
      p.Neck2 = [-0.34 * draw + w * 0.25, 0, 0];
      p.Neck3 = [-0.1 * draw + w * 0.12, 0, 0];
      p.Head = [0.5 * draw, s(clock * 30) * 0.02 * w, 0];
      p.Jaw = [gape, 0, 0];
      p.Body = [-0.12 * draw + w * 0.05, 0, s(clock * 24) * 0.006 * w];
      p.FrontL = [-0.18 * w, 0, 0.12 * w];
      p.FrontR = [-0.18 * w, 0, -0.12 * w];
      flap = 0.1 + 0.3 * draw + w * 0.15;
      fold = 0.75 - 0.4 * Math.max(draw, w);
      aimHead(p, gape, w);
    } else if (state === "sayap") {
      const w = smoothstep(t, 0.9, 1.08);
      snap = t < 0.9 ? 8 : 30;
      flap = 0.85 * wound - w * 1.5 + smoothstep(t, 1.25, 1.6) * 0.8;
      fold = 0.75 - wound * 1.05;
      hand = 0.7 - wound * 0.75;
      p.Body = [-0.32 * wound + w * 0.42, 0, 0];
      p.FrontL = p.FrontR = [-0.5 * wound + w * 0.5, 0, 0];
      p.Neck1 = [0.1 * wound, 0, 0];
    } else if (state === "kristal") {
      // rears up with open wings while the crystals form
      snap = 9;
      p.Body = [-0.24 * wound, 0, 0];
      p.Neck1 = [-0.3 * wound, 0, 0];
      p.Head = [-0.3 * wound, 0, 0];
      p.Jaw = [0.45 * wound, 0, 0];
      flap = 0.1 + 0.6 * wound + s(clock * 9) * 0.05;
      fold = 0.75 - wound * 0.85;
      hand = 0.7 - wound * 0.7;
    } else if (state === "ekor") {
      const w = smoothstep(t, 0.85, 1.0) * (1 - smoothstep(t, 1.5, 1.8));
      snap = 14;
      crouch = 0.25 * wound;
      for (let i = 1; i <= 5; i++) p[`Tail${i}`] = [i === 1 ? 0.1 : 0.02, (-0.42 * wound + w * 0.74) * (0.7 + i * 0.1), 0];
      // looks back over the shoulder and twists the hips before it whips round
      const twist = wound * (1 - smoothstep(t, 1.5, 1.95));
      p.Body = [0.04 * twist, 0.3 * twist - w * 0.5, 0];
      p.Neck1 = [0.1, 0.4 * twist - w * 0.7, 0];
      p.Neck2 = [0.06, 0.3 * twist - w * 0.5, 0];
      p.Jaw = [0.04 + 0.35 * twist, 0, 0];
      fold = 0.5;
    }
    if (state === "zaman" && !air) {
      // gathers itself for the jump, or takes the weight of the landing
      crouch = t < 1 ? 0.75 * smoothstep(t, 0, 0.35) : 0.5 * (1 - smoothstep(t, FORGE.land + 0.85, 6.2));
      flap = t < 1 ? 0.95 : 0.4;
      fold = 0;
      hand = 0.1;
      p.HindL = p.HindR = [-0.45, 0, 0];
      p.FootL = p.FootR = [0.7, 0, 0];
      p.FrontL = p.FrontR = [-0.4, 0, 0];
      p.ClawL = p.ClawR = [0.6, 0, 0];
      snap = 10;
    }
    if (air) {
      // hard strokes on the way up, slow ones while it hovers, wide open on the way down
      const rise = staged ? 0.35 : 1 - smoothstep(t, 1.1, 1.6);
      const glide = staged ? 0 : smoothstep(t, FORGE.land - 0.2, FORGE.land + 0.2);
      wing += dt * (7 + rise * 4);
      const beat = s(wing) * (1 - glide * 0.75);
      // the hand trails the arm, so the wing folds as it lifts and spreads as it presses down
      const trail = Math.cos(wing) * (1 - glide * 0.75);
      const blow = staged ? blowing : smootherstep(t, FORGE.from - 0.25, FORGE.from) * (1 - smootherstep(t, FORGE.full - 0.05, FORGE.full + 0.1));
      const rear = staged ? 0 : smootherstep(t, FORGE.full, FORGE.throw - 0.08) * (1 - smootherstep(t, FORGE.throw - 0.06, FORGE.throw + 0.12));
      const hurl = staged ? 0 : smootherstep(t, FORGE.throw - 0.06, FORGE.throw + 0.12) * (1 - smootherstep(t, FORGE.throw + 0.4, FORGE.throw + 0.9));
      flap = 0.2 + beat * 0.62 + rear * 0.5 - hurl * 1.0;
      fold = -0.05 + Math.max(0, trail) * 0.22;
      hand = 0.05 + trail * 0.38 * (1 - rear) * (1 - hurl);
      snap = 18;
      const gape = 0.06 + blow * 0.7 + Math.max(rear, hurl) * 0.6;
      p.Body = [-0.32 * rise - 0.18 - rear * 0.3 + hurl * 0.55 + beat * 0.03, 0, 0];
      p.FrontL = [0.75 - rear * 1.9 - hurl * 1.6, 0, 0.1];
      p.FrontR = [0.75 - rear * 1.9 - hurl * 1.6, 0, -0.1];
      p.ClawL = p.ClawR = [0.7 - rear * 0.6 - hurl * 0.7, 0, 0];
      p.HindL = [0.75 + trail * 0.08, 0, 0];
      p.HindR = [0.75 - trail * 0.08, 0, 0];
      p.FootL = p.FootR = [0.6, 0, 0];
      p.Neck1 = [0.25 - rear * 0.6 + blow * 0.15, 0, 0];
      p.Neck2 = [0.15 - rear * 0.3 + blow * 0.15, 0, 0];
      p.Head = [0.1 - rear * 0.2, s(clock * 26) * 0.02 * blow, 0];
      p.Jaw = [gape, 0, 0];
      for (let i = 1; i <= 5; i++) p[`Tail${i}`] = [0.12 - s(wing - i * 0.6) * 0.07, s(clock * 1.5 - i * 0.7) * 0.12, 0];
      crouch = -s(wing - 0.9) * 0.28;
      if (blow > 0) aimHead(p, gape, blow);
    }
    p.WingL = [0, fold, flap];
    p.WingR = [0, -fold, -flap];
    p.HandL = [0, hand, flap * 0.35];
    p.HandR = [0, -hand, -flap * 0.35];
    const w = snap * 2;
    joints.forEach((o, name) => {
      const [x, y, z] = p[name] ?? [0, 0, 0];
      const v = speeds.get(name)!;
      o.rotation.x = follow(o.rotation.x, x, v, "x", w, dt);
      o.rotation.y = follow(o.rotation.y, y, v, "y", w, dt);
      o.rotation.z = follow(o.rotation.z, z, v, "z", w, dt);
    });
    spine.position.y = follow(spine.position.y, rest - crouch, sink, "y", w, dt);
    spine.position.z = follow(spine.position.z, lunge, sink, "z", w, dt);
    turning *= Math.exp(-dt * 6);
  };

  return {
    root,
    dressing,
    /** A block of ice like the one around a frozen hero. */
    ice: () => (block as THREE.Mesh).clone(),
    /** The story moves the dragon: it hangs in the air at `at`, and breathes toward `to` with strength `blow`. */
    fly(dt: number, at: THREE.Vector3, yaw: number, blow: number, to: THREE.Vector3) {
      if (state !== "fly") enter("fly");
      clock += dt;
      t += dt;
      facing = yaw;
      blowing = blow;
      root.visible = true;
      root.position.copy(at);
      root.rotation.y = yaw;
      goal.copy(to);
      findMouth(mouth);
      pose(dt, 0);
      breathe(goal, Math.min(1, blow * 1.3), 4.2, 3, blow);
      throat(blow, 0.8);
    },
    get awake() {
      return state !== "sleep" && state !== "dead";
    },
    /** True once it has dropped to half health. */
    get risen() {
      return risen;
    },
    /** Half its health is gone: from here on it also uses crystals and calls slimes. */
    rise() {
      risen = true;
      opening = ["panggil", "kristal"];
      gemRest = callRest = 0;
      on.say("Naga Es berlindung di balik perisai es!", 3);
      on.sound("ice");
      on.shake(0.3);
    },
    /** How far the ice fence is up, 0..1. */
    get fence() {
      return side > 0 ? fenced : 0;
    },
    /** Keep the hero on their side of the fence. */
    confine(hero: THREE.Vector3, dt: number, camera: THREE.Vector3) {
      eye.copy(camera);
      if (fenced < 0.05 && !locked) return;
      // nobody runs through its body while it stands
      const bx = hero.x - root.position.x;
      const bz = hero.z - root.position.z;
      const near = Math.hypot(bx, bz);
      if (locked && !this.flying && near < BODY && hero.y < root.position.y + 4) {
        const out = Math.min(BODY - near, 9 * dt) / (near || 1);
        hero.x += bx * out;
        hero.z += bz * out;
      }
      const x = hero.x - home.x;
      const z = hero.z - home.z;
      const r = Math.hypot(x, z) || 1;
      if (locked) {
        const to = Math.min(r, FENCE.inside);
        hero.x = home.x + (x / r) * to;
        hero.z = home.z + (z / r) * to;
        return;
      }
      if (!side) side = r < FENCE.at ? 1 : -1;
      // slides anyone standing in the fence's way, never snaps them
      const to = side > 0 ? Math.min(r, Math.max(FENCE.inside, r - 14 * dt)) : Math.max(r, Math.min(FENCE.outside, r + 14 * dt));
      hero.x = home.x + (x / r) * to;
      hero.z = home.z + (z / r) * to;
    },
    /** Whether the way from the hero to the camera, going along `dx, dz`, runs into its body here. */
    blocks(x: number, y: number, z: number, dx: number, dz: number) {
      const px = root.position.x - x;
      const pz = root.position.z - z;
      return !this.flying && y < root.position.y + 5.5 && Math.hypot(px, pz) < BODY + 1.4 && px * dx + pz * dz > 0;
    },
    /** How far the camera looks up, 0..1. It comes back down before the ice lands, so the hero is in view for the jump. */
    get gaze() {
      return state === "zaman" && t < FORGE.full - 0.2 ? 1 : 0;
    },
    get flying() {
      return state === "zaman" && t < FORGE.land;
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
      risen = false;
      opening = [];
      for (const g of gems) g.mesh.visible = false;
      locked = false;
      bars = 0;
      raiseFence(0);
      glacier.visible = false;
      enter("sleep");
    },
    die() {
      enter("dead");
      for (const g of gems) g.mesh.visible = false;
      locked = false;
      bars = 0;
      raiseFence(0);
      glacier.visible = false;
      on.sound("roar");
      on.shake(0.5);
    },
    /** `share` is health left, 0..1. */
    step(dt: number, hero: THREE.Vector3, high: number, busy: boolean, share: number) {
      if (state === "fly") return;
      clock += dt;
      t += dt;
      const dx = hero.x - root.position.x;
      const dz = hero.z - root.position.z;
      const d = Math.hypot(dx, dz);
      const fromHome = Math.hypot(hero.x - home.x, hero.z - home.z);
      const off = Math.atan2(dx, dz) - facing;
      const front = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      let speed = 0;
      let wallUp = 0;
      gemRest -= dt;
      callRest -= dt;
      stepGems(dt, hero);

      if (state === "sleep") {
        if (fromHome < FENCE.inside - 0.5) {
          enter("wake");
          on.say("Naga Es terbangun! Pagar es menutup jalan keluar.", 3.5);
          on.sound("ice");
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
        if (pause <= 0 && !busy) {
          let pick: Move | undefined;
          if (forced) pick = forced;
          else if (omens.length && share < omens[0]!) {
            omens = omens.filter((o) => share < 0 || o < share);
            pick = "zaman";
          } else if (opening.length) pick = opening.shift();
          else {
            const fit = (Object.keys(MOVES) as Move[]).filter((k) => k !== "zaman" && k !== last && (k !== "kristal" || (risen && gemRest <= 0 && !flying())) && (k !== "panggil" || (risen && callRest <= 0 && on.allies() === 0)) && d >= MOVES[k].from && d <= MOVES[k].to && (MOVES[k].cone > 3 || front < 0.5));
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
          const on1 = smoothstep(t, 1.0, 1.2) * (1 - smoothstep(t, 2.5, 2.75));
          if (t > m.wind) turnTo(hero.x, hero.z, dt * 0.42);
          goal.set(root.position.x + Math.sin(facing) * m.reach, ground() - 0.6, root.position.z + Math.cos(facing) * m.reach);
          findMouth(mouth);
          if (t > 0.25 && t < 0.95) {
            // the cold is drawn into the open mouth first
            const a = Math.random() * 6.283;
            tmp.set(mouth.x + Math.sin(facing) * 1.6 + Math.sin(a) * 1.3, mouth.y + (Math.random() - 0.5) * 2.2, mouth.z + Math.cos(facing) * 1.6 + Math.cos(a) * 1.3);
            on.spark(tmp, 1, "#d6f2ff", 0.3, 0.8, -1);
          }
          breathe(goal, smoothstep(t, 1.0, 1.35), 4.4, 3.0, on1);
          throat(smoothstep(t, 0.3, 1.0) * (1 - smoothstep(t, 2.5, 2.75)), 0.7);
          const long = goal.distanceTo(mouth);
          if (on1 > 0.4) {
            on.spark(tmp.copy(mouth).addScaledVector(aim, long * (0.3 + Math.random() * 0.7)), 2, "#e6f8ff", 3, 1.2, 4);
            if (!hit && t > 1.3 && d < m.reach && front < m.cone && high < 4) {
              hit = true;
              on.freeze(3, false, 12);
              pause = 1.4;
            }
          }
        } else if (state === "kristal") {
          turnTo(hero.x, hero.z, dt * 1.5);
          if (!hit && t > m.wind) {
            hit = true;
            gemRest = 14;
            on.sound("ice");
            on.shake(0.15);
            gems.forEach((g, i) => {
              g.mesh.visible = true;
              g.mesh.position.copy(root.position).setY(ground() + 5);
              g.wait = 1 + i * CRYSTALS.every;
            });
          }
        } else if (state === "panggil") {
          turnTo(hero.x, hero.z, dt * 1.5);
          if (!hit && t > m.wind) {
            hit = true;
            callRest = 20;
            on.sound("roar");
            on.shake(0.4);
            on.summon();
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
          // up behind the middle of the arena, breathe the glacier into being, hurl it down, land
          const floor = world.height(home.x, home.z);
          if (!bites) {
            bites = 1;
            const a = Math.atan2(hero.x - home.x, hero.z - home.z);
            perch.set(home.x - Math.sin(a) * SKY.back + Math.cos(a) * SKY.side, 0, home.z - Math.cos(a) * SKY.back - Math.sin(a) * SKY.side);
          }
          const up = smootherstep(t, 0.45, FORGE.aloft) * (1 - smootherstep(t, FORGE.land - 0.1, FORGE.land + 0.95));
          root.position.y = ground() + up * SKY.up;
          if (t > 0.45 && t < 2.2) {
            const k = 1 - Math.exp(-dt * 4);
            root.position.x += (perch.x - root.position.x) * k;
            root.position.z += (perch.z - root.position.z) * k;
          }
          turnTo(home.x, home.z, dt * 4);
          // it hangs there finished for a moment, shivers, then plunges and stands in the ground
          const drop = clamp((t - FORGE.throw) / (GLACIER - FORGE.throw), 0, 1);
          const size = grown();
          const shiver = smoothstep(t, FORGE.full, FORGE.throw) * (1 - smoothstep(drop, 0, 0.05)) * 0.12;
          glacier.visible = t > FORGE.from && t < GLACIER + 0.55;
          glacier.position.set(home.x + (Math.random() - 0.5) * shiver, floor + SKY.ice * (1 - drop ** 2.6) - drop ** 8 * 2.2, home.z + (Math.random() - 0.5) * shiver);
          glacier.rotation.y = Math.min(t, GLACIER) * 0.35;
          glacier.scale.set(1.5 * size + 0.01, 1.5 * (0.35 * size + 0.65 * size * size) + 0.01, 1.5 * size + 0.01);
          goal.set(home.x, floor + SKY.ice + 3 + size * 4, home.z);
          findMouth(mouth);
          const blow = smoothstep(t, FORGE.from - 0.1, FORGE.from + 0.1) * (1 - smoothstep(t, FORGE.full - 0.1, FORGE.full + 0.1));
          breathe(goal, smoothstep(t, FORGE.from - 0.1, FORGE.from + 0.2), 2.6, 2.6, blow);
          throat(smoothstep(t, FORGE.from - 0.6, FORGE.from) * (1 - smoothstep(t, FORGE.full - 0.1, FORGE.full + 0.1)), 0.9);
          forge(glacier.position);
          if (t < FORGE.full && t > FORGE.from && Math.floor(((t - FORGE.from) / (FORGE.full - FORGE.from)) * 5) >= bites) {
            bites++;
            on.sound("ice");
            on.spark(goal, 16, "#e6f8ff", 6, 2.4, 2);
          }
          if (t >= FORGE.throw && t - dt < FORGE.throw) {
            on.sound("roar");
            on.sound("wing");
            on.shake(0.25);
          }
          if (drop > 0 && drop < 1) on.spark(tmp.copy(glacier.position).add(scale.set((Math.random() - 0.5) * 8, 10, (Math.random() - 0.5) * 8)), 3, "#e6f8ff", 2, 2.6, 0);
          wallUp = smootherstep(t, 0.2, 1.1) * (1 - smoothstep(t, GLACIER + 0.9, GLACIER + 1.45));
          if (!cued && t >= GLACIER - CUE) {
            cued = true;
            if (fromHome < m.reach) on.cue();
          }
          // a little grace around the impact: being off the ground at any point of it counts
          if (t > GLACIER - 0.05 && !burst) leapt = Math.max(leapt, high);
          if (!hit && t >= GLACIER) {
            hit = true;
            mark.visible = false;
            gust(m.reach + 10, 7);
            wall.position.set(home.x, world.height(home.x, home.z) - 0.5, home.z);
            on.sound("boom");
            on.sound("ice");
            on.shake(0.9);
          }
          if (hit && leapt < 90 && t >= GLACIER + 0.12) {
            if (fromHome < m.reach) {
              if (leapt > 0.35) on.dodged();
              else on.freeze(5, true, 45);
            }
            leapt = 99;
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
      // one stride of the legs covers about 1.6 m
      stride += dt * Math.max(speed * 1.95, turning * 5);
      solid.x = root.position.x;
      solid.z = root.position.z;
      solid.top = state === "dead" || (inAir && t > 0.6 && t < FORGE.land + 0.8) ? -99 : root.position.y + 4;
      pose(dt, speed);
      // `die` and `reset` can run inside this step, when the last hit lands
      if (state === "sleep" || state === "dead") return;
      locked ||= fromHome <= FENCE.inside;
      if (locked) bars = Math.min(LOCK, bars + dt * 0.5);
      raiseFence(Math.max(bars, wallUp));
    },
    /** Effects that keep moving whatever the dragon does. `ice` shows the block around a frozen hero. */
    effects(dt: number, hero: THREE.Vector3, ice: boolean, armor: number) {
      const a = guard.material.uniforms.uA!;
      a.value += ((armor > 0 ? 0.5 + armor * 0.5 : 0) - a.value) * (1 - Math.exp(-dt * 5));
      guard.visible = a.value > 0.02;
      guard.material.uniforms.uT!.value += dt;
      guard.position.copy(root.position).setY(root.position.y + 2.4);
      guard.scale.set(5.6, 5.2, 5.6);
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
