import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createHero, toon, type Move } from "./hero";
import { buildWorld, PLACES, SIZE, SUN } from "./world";

export const ITEMS = ["Telur", "Cabai", "Bawang", "Beras", "Kecap"] as const;
export type Item = (typeof ITEMS)[number];

export type Hud = {
  hp: number;
  energy: number;
  skill: number;
  burst: number;
  found: Item[];
  target: Item | "camp";
  sealed: boolean;
  prompt: string;
  toast: string;
  boss: number;
  won: number;
};

export type Refs = { host: HTMLElement; numbers: HTMLElement; stamina: HTMLElement; marker: HTMLElement; map: HTMLCanvasElement };
export type Engine = {
  /** Touch joystick, -1..1; forward is positive y. */
  stick: (x: number, y: number) => void;
  look: (dx: number, dy: number) => void;
  press: (action: Action) => void;
  setPaused: (paused: boolean) => void;
  setMuted: (muted: boolean) => void;
  dispose: () => void;
};
export type Action = "attack" | "jump" | "skill" | "burst" | "use";

const KEYS: Record<string, Action> = { KeyJ: "attack", Space: "jump", KeyE: "skill", KeyQ: "burst", KeyF: "use" };
const GRAVITY = 22;
const STEEP = 1.25;
const FLOAT_Y = -1.02;
const SKILL_CD = 6;
const BURST_CD = 12;

type Slime = {
  root: THREE.Group;
  body: THREE.Object3D;
  bar: THREE.Object3D;
  fill: THREE.Object3D;
  home: THREE.Vector2;
  size: number;
  hp: number;
  max: number;
  water: boolean;
  guards: Item | null;
  boss: boolean;
  hop: number;
  wait: number;
  dir: THREE.Vector2;
  push: THREE.Vector2;
  bit: boolean;
  flash: number;
  back: number;
};

function sounds() {
  let ctx: AudioContext | undefined;
  let muted = false;
  const play = (from: number, to: number, time: number, type: OscillatorType, volume: number, delay = 0) => {
    if (muted) return;
    try {
      ctx ??= new AudioContext();
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + time);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + time);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + time);
    } catch {
      // Sound is optional.
    }
  };
  return {
    swing: () => play(520, 180, 0.13, "triangle", 0.06),
    hit: () => play(210, 70, 0.14, "square", 0.05),
    hurt: () => play(160, 60, 0.25, "sawtooth", 0.06),
    jump: () => play(260, 460, 0.12, "sine", 0.06),
    fire: () => play(120, 420, 0.4, "sawtooth", 0.05),
    pick: () => [523, 659, 784, 1047].forEach((f, i) => play(f, f, 0.3, "sine", 0.07, i * 0.09)),
    mute: (m: boolean) => {
      muted = m;
    },
    close: () => void ctx?.close(),
  };
}

export async function createEngine(refs: Refs, touch: boolean, onHud: (hud: Hud) => void, onLost: () => void): Promise<Engine> {
  const { host } = refs;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const loader = new GLTFLoader();
  let assets;
  try {
    assets = await Promise.all([loader.loadAsync("/game/hero.glb"), loader.loadAsync("/game/props.glb")]);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const [heroFile, propsFile] = assets;
  let ratio = Math.min(window.devicePixelRatio, touch ? 1.25 : 1.5);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "block h-full w-full";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1000);
  const props = propsFile.scene;
  props.updateMatrixWorld(true);
  toon(props, false);
  const world = buildWorld(scene, props, touch ? 9000 : 22000);
  scene.add(new THREE.HemisphereLight("#d6ecff", "#8fa860", 1.55));
  const sun = new THREE.DirectionalLight("#fff0d2", 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 });
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  const sfx = sounds();
  const hero = heroFile.scene;
  hero.rotation.order = "YXZ";
  scene.add(hero);
  const animate = createHero(hero);

  // ---- state
  const pos = new THREE.Vector3(PLACES.camp[0] + 0.5, 0, PLACES.camp[1] + 6);
  pos.y = world.height(pos.x, pos.z);
  const vel = new THREE.Vector3();
  const shore = pos.clone();
  let move: Move = "ground";
  let facing = Math.PI;
  let hp = 100;
  let stamina = 100;
  let tired = false;
  let rest = 0;
  let energy = 0;
  let skillCd = 0;
  let burstCd = 0;
  let cast = 0;
  let armed = 0;
  let safe = 0;
  let attack: { step: number; t: number; hit: boolean } | null = null;
  let combo = 0;
  let comboGap = 0;
  let queued = false;
  let climbSpeed = 0;
  let yaw = 0.25;
  let pitch = 0.24;
  let zoom = touch ? 6.2 : 5.4;
  let camDist = zoom;
  let shake = 0;
  let time = 0;
  let played = 0;
  let won = 0;
  let toast = "";
  let toastFor = 0;
  let paused = true;
  const found: Item[] = [];
  const say = (text: string, seconds = 3) => {
    toast = text;
    toastFor = seconds;
  };

  // ---- collectables and camp
  const camp = props.getObjectByName("Camp")!;
  camp.position.set(PLACES.camp[0], world.height(...PLACES.camp), PLACES.camp[1]);
  scene.add(camp);
  world.solids.push({ x: PLACES.camp[0], z: PLACES.camp[1], r: 1, top: 9 });
  const beamMat = (color: string) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) } },
      vertexShader: "varying float vY, vFade; void main() { vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vFade = pow(abs(dot(n, normalize(p.xyz))), 1.5) * smoothstep(3.0, 7.0, length(p.xyz)); gl_Position = projectionMatrix * p; }",
      fragmentShader: "varying float vY, vFade; uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, pow(1.0 - vY, 2.0) * 0.55 * vFade); }",
    });
  const beam = new THREE.CylinderGeometry(0.42, 0.55, 16, 18, 1, true).translate(0, 8, 0);
  const items = ITEMS.map((name) => {
    const node = new THREE.Group();
    const model = props.getObjectByName(name)!;
    model.position.set(0, 1, 0);
    const light = new THREE.Mesh(beam, beamMat("#ffd27a"));
    node.add(model, light);
    const [x, z] = PLACES[name];
    node.position.set(x, world.height(x, z), z);
    scene.add(node);
    return { name, node, model, light };
  });

  // ---- slimes
  const jelly = new THREE.SphereGeometry(0.5, 20, 14);
  const eye = new THREE.SphereGeometry(0.07, 10, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#15202e" });
  const plate = new THREE.PlaneGeometry(1, 0.1).translate(0.5, 0, 0);
  const slimes: Slime[] = [];
  const spawn = (x: number, z: number, water: boolean, guards: Item | null, size = 1) => {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const skin = new THREE.MeshToonMaterial({ color: water ? "#3fa9f0" : "#8fd14a", emissive: water ? "#1462a8" : "#3d7a14", emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });
    const blob = new THREE.Mesh(jelly, skin);
    blob.scale.y = 0.82;
    blob.position.y = 0.4;
    blob.castShadow = true;
    const core = new THREE.Mesh(jelly, new THREE.MeshBasicMaterial({ color: water ? "#c5ecff" : "#e6ffb8" }));
    core.scale.setScalar(0.32);
    core.position.set(0, 0.62, -0.1);
    body.add(blob, core);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eye, eyeMat);
      e.position.set(s * 0.16, 0.45, 0.45);
      e.scale.y = 1.5;
      body.add(e);
    }
    const bar = new THREE.Group();
    const back = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ color: "#1b2433" }));
    const fill = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ color: "#ff5a4d" }));
    back.position.x = fill.position.x = -0.5;
    fill.position.z = 0.01;
    bar.add(back, fill);
    bar.visible = false;
    body.scale.setScalar(size);
    root.add(body, bar);
    scene.add(root);
    const boss = size > 2;
    const max = boss ? 650 : 70;
    root.position.set(x, world.height(x, z), z);
    slimes.push({ root, body, bar, fill, home: new THREE.Vector2(x, z), size, hp: max, max, water, guards, boss, hop: -1, wait: 1 + Math.random() * 2, dir: new THREE.Vector2(0, 1), push: new THREE.Vector2(), bit: false, flash: 0, back: 0 });
  };
  const near = (place: Item, dx: number, dz: number): [number, number] => [PLACES[place][0] + dx, PLACES[place][1] + dz];
  spawn(...near("Telur", -5, -5), false, null);
  spawn(...near("Telur", 5, -6), false, null);
  spawn(...near("Cabai", 4, 3), false, null);
  spawn(...near("Cabai", -4, -4), true, null);
  spawn(...near("Beras", 4, 0), true, "Beras");
  spawn(...near("Beras", -3, 4), true, "Beras");
  spawn(...near("Beras", -3, -4), false, "Beras");
  spawn(...near("Bawang", 3, 1), true, null);
  spawn(...near("Kecap", 0, -3), true, "Kecap", 2.6);
  const sealed = (item: Item) => slimes.some((s) => s.guards === item && s.hp > 0);

  // ---- effects
  const SPARKS = 220;
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial(), SPARKS);
  sparks.frustumCulled = false;
  const bits = Array.from({ length: SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, span: 1, size: 1, fall: 0 }));
  const tone = new THREE.Color();
  for (let i = 0; i < SPARKS; i++) sparks.setColorAt(i, tone);
  scene.add(sparks);
  let nextBit = 0;
  const burstOf = (at: THREE.Vector3, count: number, color: string, speed: number, size = 1, fall = 9) => {
    for (let i = 0; i < count; i++) {
      const b = bits[nextBit]!;
      b.p.copy(at);
      b.v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(speed * 2);
      b.life = b.span = 0.35 + Math.random() * 0.45;
      b.size = size * (0.6 + Math.random());
      b.fall = fall;
      sparks.setColorAt(nextBit, tone.set(color));
      nextBit = (nextBit + 1) % SPARKS;
    }
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  };
  const slash = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 2.1, 40, 1, 0, Math.PI * 1.1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 1 } },
      vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform float uT;
        void main() {
          float a = atan(vP.y, vP.x); if (a < -0.4) a += 6.2832;
          float k = a / 3.4558, r = (length(vP) - 0.9) / 1.2;
          float head = uT * 1.7;
          float on = smoothstep(head - 0.75, head, k) * step(k, head) * smoothstep(0.0, 0.8, r) * smoothstep(1.0, 0.9, r);
          gl_FragColor = vec4(mix(vec3(0.35, 0.7, 1.0), vec3(1.0), r), on * (1.0 - uT * 0.6));
        }`,
    }),
  );
  slash.visible = false;
  scene.add(slash);
  const ringGeo = new THREE.RingGeometry(0.72, 1, 48).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 4 }, () => {
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#ff8a2a", transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, t: 1, to: 1 };
  });
  const ring = (to: number) => {
    const r = rings.find((q) => q.t >= 1) ?? rings[0]!;
    r.t = 0;
    r.to = to;
    r.mesh.position.set(pos.x, pos.y + 0.35, pos.z);
  };
  const blasts: { wait: number; at: THREE.Vector3 }[] = [];

  const screen = new THREE.Vector3();
  const project = (at: THREE.Vector3) => {
    screen.copy(at).project(camera);
    return { x: ((screen.x + 1) / 2) * host.clientWidth, y: ((1 - screen.y) / 2) * host.clientHeight, front: screen.z < 1 };
  };
  const floating = (at: THREE.Vector3, text: string, color: string) => {
    const p = project(at);
    if (!p.front) return;
    const el = document.createElement("span");
    el.textContent = text;
    el.style.cssText = `position:absolute;left:${p.x + (Math.random() - 0.5) * 40}px;top:${p.y}px;color:${color};font-weight:800;font-size:20px;text-shadow:0 0 3px #101a2c,0 1px 3px #101a2c;white-space:nowrap`;
    refs.numbers.appendChild(el);
    el.animate([{ transform: "translate(-50%,-50%) scale(1.5)", opacity: 1 }, { transform: "translate(-50%,-90%) scale(1)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-260%) scale(.9)", opacity: 0 }], { duration: 850, easing: "ease-out" }).onfinish = () => el.remove();
  };

  // ---- combat
  const mid = new THREE.Vector3();
  const strike = (s: Slime, amount: number, fire: boolean) => {
    if (s.hp <= 0) return;
    const boil = fire && s.water;
    const dealt = Math.round(amount * (boil ? 1.6 : 1) * (0.9 + Math.random() * 0.2));
    s.hp -= dealt;
    s.flash = 0.18;
    s.push.set(s.root.position.x - pos.x, s.root.position.z - pos.z).normalize().multiplyScalar(s.boss ? 1.5 : 6);
    s.wait = Math.max(s.wait, s.boss ? 0 : 0.35);
    mid.copy(s.root.position).setY(s.root.position.y + s.size * 0.8);
    floating(mid, boil ? `${dealt} Menguap` : String(dealt), boil ? "#ffd27a" : fire ? "#ff9a5c" : "#ffffff");
    burstOf(mid, 9, fire ? "#ff8a2a" : "#ffffff", 3);
    energy = Math.min(100, energy + (fire ? 4 : 7));
    sfx.hit();
    if (s.hp > 0) return;
    burstOf(mid, s.boss ? 60 : 24, s.water ? "#6cc6ff" : "#a8e05f", s.boss ? 6 : 4, 1.5);
    s.root.visible = false;
    s.back = s.guards ? Infinity : 45;
    if (s.guards && !sealed(s.guards)) say(s.boss ? "Raja Slime kalah. Kecap bisa diambil." : "Karung beras bisa diambil.");
  };
  const flatDist = (s: Slime) => Math.hypot(s.root.position.x - pos.x, s.root.position.z - pos.z) - s.size * 0.5;
  const reach = (range: number, tall: number) => slimes.filter((s) => s.hp > 0 && flatDist(s) < range && Math.abs(s.root.position.y - pos.y) < tall);
  const hurt = (amount: number) => {
    if (safe > 0 || won) return;
    hp -= amount;
    safe = 0.8;
    shake = 0.25;
    sfx.hurt();
    if (hp <= 0) revive("Kamu pingsan. Kembali ke dapur.", new THREE.Vector3(PLACES.camp[0] + 0.5, 0, PLACES.camp[1] + 6));
  };
  const revive = (text: string, to: THREE.Vector3) => {
    if (hp <= 0) hp = 100;
    pos.copy(to);
    pos.y = world.height(pos.x, pos.z);
    vel.set(0, 0, 0);
    move = "ground";
    stamina = 100;
    tired = false;
    attack = null;
    safe = 2;
    say(text);
  };

  const startAttack = () => {
    // turn to the closest slime so touch players can fight without aiming
    let best: Slime | undefined;
    for (const s of reach(4, 3)) if (!best || flatDist(s) < flatDist(best)) best = s;
    if (best) facing = Math.atan2(best.root.position.x - pos.x, best.root.position.z - pos.z);
    attack = { step: comboGap > 0 ? combo : 0, t: 0, hit: false };
    combo = (attack.step + 1) % 3;
    armed = 5;
    sfx.swing();
  };

  const nearestUse = (): { item: Item } | "cook" | null => {
    for (const it of items) if (it.node.visible && it.node.position.distanceTo(pos) < 2.6 && !sealed(it.name)) return { item: it.name };
    if (!won && found.length === ITEMS.length && Math.hypot(pos.x - PLACES.camp[0], pos.z - PLACES.camp[1]) < 3.6) return "cook";
    return null;
  };

  const press = (action: Action) => {
    if (paused || won) return;
    const free = move === "ground" || move === "air";
    if (action === "attack") {
      if (!free || cast > 0) return;
      if (attack) queued = attack.t > 0.35;
      else startAttack();
    } else if (action === "jump") {
      if (move === "ground") {
        vel.y = 8.4;
        move = "air";
        attack = null;
        sfx.jump();
      } else if (move === "climb") {
        world.slope(pos.x, pos.z, grad);
        grad.normalize();
        vel.set(-grad.x * 5, 6, -grad.y * 5);
        facing += Math.PI;
        climbLock = 0.5;
        move = "air";
        sfx.jump();
      } else if (move === "air") {
        if (!tired && pos.y - Math.max(world.height(pos.x, pos.z), 0) > 1.6) move = "glide";
      } else if (move === "glide") move = "air";
      else if (move === "swim") {
        vel.y = 5.5;
        pos.y += 0.15;
        move = "air";
      }
    } else if (action === "skill" && free && skillCd <= 0) {
      skillCd = SKILL_CD;
      cast = 0.45;
      attack = null;
      sfx.fire();
      ring(4.6);
      for (let i = 0; i < 26; i++) burstOf(mid.set(pos.x + Math.sin(i * 0.242) * 2.2, pos.y + 0.6, pos.z + Math.cos(i * 0.242) * 2.2), 2, i % 2 ? "#ffb52e" : "#ff5a1f", 2.6, 1.7, -3);
      for (const s of reach(4.6, 3)) strike(s, 38, true);
    } else if (action === "burst" && free && burstCd <= 0 && energy >= 100) {
      energy = 0;
      burstCd = BURST_CD;
      cast = 0.9;
      safe = 1.2;
      attack = null;
      sfx.fire();
      const targets = reach(13, 8);
      for (let i = 0; i < 14; i++) {
        const s = targets[i % Math.max(targets.length, 1)];
        const a = Math.random() * 6.283;
        const d = s ? Math.random() * 1.4 : 2 + Math.random() * 6;
        const o = s?.root.position ?? pos;
        blasts.push({ wait: 0.35 + i * 0.11, at: new THREE.Vector3(o.x + Math.sin(a) * d, 0, o.z + Math.cos(a) * d) });
      }
    } else if (action === "use") {
      const use = nearestUse();
      if (use === "cook") {
        won = Math.max(1, Math.round(played));
        cast = 1;
        sfx.pick();
        burstOf(mid.copy(camp.position).setY(camp.position.y + 1.4), 60, "#ffd27a", 4, 1.5);
      } else if (use) {
        const it = items.find((q) => q.name === use.item)!;
        it.node.visible = false;
        found.push(it.name);
        burstOf(mid.copy(it.node.position).setY(it.node.position.y + 1), 30, "#ffd27a", 3.5, 1.3);
        sfx.pick();
        hp = Math.min(100, hp + 25);
        say(found.length === ITEMS.length ? "Semua bahan lengkap. Bawa ke dapur untuk dimasak." : `${it.name} didapat. ${found.length} dari ${ITEMS.length} bahan.`, 4);
      }
    }
  };

  // ---- input
  const keys = new Set<string>();
  const stick = new THREE.Vector2();
  const look = (dx: number, dy: number) => {
    yaw -= dx * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.0036, -0.55, 1.3);
  };
  const onKey = (e: KeyboardEvent) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
    if (e.type === "keyup") return void keys.delete(e.code);
    keys.add(e.code);
    const action = KEYS[e.code];
    if (action && !e.repeat) press(action);
  };
  const onUp = (e: KeyboardEvent) => void keys.delete(e.code);
  const onBlur = () => keys.clear();
  const onWheel = (e: WheelEvent) => {
    zoom = THREE.MathUtils.clamp(zoom + Math.sign(e.deltaY) * 0.6, 2.6, 10);
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onUp);
  window.addEventListener("blur", onBlur);
  host.addEventListener("wheel", onWheel, { passive: true });

  // ---- simulation
  const grad = new THREE.Vector2();
  const wish = new THREE.Vector2();
  let climbLock = 0;
  const collide = () => {
    for (const o of world.solids) {
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const min = o.r + 0.32;
      const d = Math.hypot(dx, dz);
      if (d >= min || pos.y > o.top) continue;
      const k = d > 0.001 ? min / d : 0;
      pos.x = o.x + dx * k;
      pos.z = o.z + dz * k;
    }
    const r = Math.hypot(pos.x, pos.z);
    const max = SIZE / 2 - 4;
    if (r > max) {
      pos.x *= max / r;
      pos.z *= max / r;
    }
  };
  const turn = (to: number, k: number) => {
    facing += Math.atan2(Math.sin(to - facing), Math.cos(to - facing)) * k;
  };

  const stepHero = (dt: number) => {
    let ix = stick.x + Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
    let iy = stick.y + Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    if (won) ix = iy = 0;
    const mag = Math.min(len, 1) * (won ? 0 : 1);
    wish.set(Math.cos(yaw) * ix - Math.sin(yaw) * iy, -Math.sin(yaw) * ix - Math.cos(yaw) * iy);
    const sprint = (keys.has("ShiftLeft") || keys.has("ShiftRight") || stick.length() > 0.97) && !tired && mag > 0.5;
    let drain = 0;
    climbLock -= dt;
    climbSpeed = 0;
    const ease = 1 - Math.exp(-dt * 12);

    if (move === "climb") {
      const s = world.slope(pos.x, pos.z, grad);
      if (s < 0.95) move = "ground";
      else {
        grad.divideScalar(s);
        const along = (2.9 * iy) / Math.hypot(1, s);
        pos.x += (grad.x * along - grad.y * ix * 1.9) * dt;
        pos.z += (grad.y * along + grad.x * ix * 1.9) * dt;
        collide();
        pos.y = world.height(pos.x, pos.z);
        turn(Math.atan2(grad.x, grad.y), ease);
        climbSpeed = Math.hypot(ix, iy) * Math.sign(iy || 1);
        drain = 2 + 8 * mag;
        vel.set(0, 0, 0);
        if (tired) {
          vel.set(-grad.x * 3, 0, -grad.y * 3);
          climbLock = 1;
          move = "air";
        } else if (pos.y < FLOAT_Y) move = "swim";
      }
    } else if (move === "swim") {
      const speed = sprint ? 5 : 3.3;
      vel.x += (wish.x * speed - vel.x) * ease * 0.5;
      vel.z += (wish.y * speed - vel.z) * ease * 0.5;
      pos.addScaledVector(vel.setY(0), dt);
      collide();
      pos.y += (FLOAT_Y + Math.sin(time * 2) * 0.05 - pos.y) * ease;
      if (mag > 0.1) turn(Math.atan2(wish.x, wish.y), ease * 0.6);
      drain = 1.5 + mag * (sprint ? 8 : 4);
      const g = world.height(pos.x, pos.z);
      if (g > FLOAT_Y) {
        move = "ground";
        pos.y = g;
      } else if (tired) {
        hp = Math.max(1, hp - 15);
        revive("Tenaga habis di air. Kembali ke tepi.", shore);
      }
    } else {
      const grounded = move === "ground";
      const speed = move === "glide" ? 8.5 : (sprint && !attack ? 8.4 : 5.2) * (attack || cast > 0 ? 0.18 : 1);
      const grip = grounded ? ease : ease * 0.22;
      vel.x += (wish.x * speed - vel.x) * grip;
      vel.z += (wish.y * speed - vel.z) * grip;
      if (attack && attack.t > 0.15 && attack.t < 0.4) {
        vel.x = Math.sin(facing) * 3;
        vel.z = Math.cos(facing) * 3;
      }
      if (mag > 0.1 && !attack) turn(Math.atan2(wish.x, wish.y), move === "glide" ? ease * 0.35 : ease);
      if (sprint && grounded && !attack) drain = 13;
      if (move === "glide") {
        vel.y += (-1.7 - vel.y) * ease * 0.6;
        drain = 3.5;
        if (tired) move = "air";
      } else if (!grounded) vel.y -= GRAVITY * dt;

      const oldX = pos.x;
      const oldZ = pos.z;
      pos.x += vel.x * dt;
      pos.z += vel.z * dt;
      collide();
      const g = world.height(pos.x, pos.z);
      const s = world.slope(pos.x, pos.z, grad);
      const wall = s > STEEP;
      if (wall) grad.divideScalar(s);
      const into = wall ? wish.x * grad.x + wish.y * grad.y : 0;
      if (!grounded) pos.y += vel.y * dt;
      if (grounded ? wall : g > pos.y - 0.05 && wall) {
        if (into > 0.3 && !tired && climbLock <= 0 && g > FLOAT_Y) {
          move = "climb";
          attack = null;
          pos.y = g;
        } else {
          // too steep to stand on: slide down
          pos.x = oldX - grad.x * 4.5 * dt;
          pos.z = oldZ - grad.y * 4.5 * dt;
          const low = world.height(pos.x, pos.z);
          pos.y = grounded ? low : Math.max(pos.y, low);
          if (!grounded && vel.y < -4) vel.y = -4;
        }
      } else if (grounded) {
        if (g < pos.y - 0.4) {
          move = "air";
          vel.y = 0;
        } else pos.y = g;
      } else if (pos.y <= g && vel.y <= 0) {
        pos.y = g;
        move = "ground";
        if (vel.y < -9) burstOf(pos, 10, "#e8dcc0", 2);
        vel.y = 0;
      } else if (pos.y < g) pos.y = g;
      if (move !== "climb" && g < FLOAT_Y && pos.y <= FLOAT_Y) {
        move = "swim";
        attack = null;
        burstOf(mid.set(pos.x, 0.1, pos.z), 18, "#e8fbff", 3);
      }
      if (move === "ground" && g > 0.4 && !wall) shore.copy(pos);
    }

    if (drain > 0) {
      stamina = Math.max(0, stamina - drain * dt);
      rest = 0.6;
      if (stamina === 0) tired = true;
    } else if ((rest -= dt) <= 0 && move === "ground") stamina = Math.min(100, stamina + 32 * dt);
    if (tired && stamina > 25) tired = false;

    if (attack) {
      attack.t += dt / 0.46;
      if (!attack.hit && attack.t > 0.3) {
        attack.hit = true;
        const strong = attack.step === 2;
        slash.visible = true;
        slash.material.uniforms.uT!.value = 0;
        slash.position.set(pos.x, pos.y + 0.95, pos.z);
        slash.rotation.set(0, 0, 0);
        slash.rotation.order = "YXZ";
        slash.rotation.y = facing;
        if (strong) slash.rotation.set(0.1, facing - Math.PI / 2, 0.2);
        else slash.rotation.set(Math.PI / 2 + (attack.step ? 0.25 : -0.25), facing, attack.step ? 0 : 0.2);
        for (const s of reach(strong ? 2.6 : 2.2, 2.4)) {
          const a = Math.atan2(s.root.position.x - pos.x, s.root.position.z - pos.z) - facing;
          if (Math.cos(a) > -0.1) {
            strike(s, strong ? 26 : 15, false);
            shake = Math.max(shake, strong ? 0.14 : 0.06);
          }
        }
      }
      if (attack.t >= 1 || (queued && attack.t > 0.72)) {
        attack = null;
        comboGap = 0.6;
        if (queued) startAttack();
        queued = false;
      }
    } else comboGap -= dt;
  };

  const stepSlimes = (dt: number) => {
    for (const s of slimes) {
      if (s.hp <= 0) {
        if ((s.back -= dt) <= 0 && Math.hypot(s.home.x - pos.x, s.home.y - pos.z) > 25) {
          s.hp = s.max;
          s.root.visible = true;
          s.root.position.set(s.home.x, world.height(s.home.x, s.home.y), s.home.y);
        }
        continue;
      }
      const p = s.root.position;
      const toX = pos.x - p.x;
      const toZ = pos.z - p.z;
      const d = Math.hypot(toX, toZ);
      if (d > 60) continue;
      const strayed = Math.hypot(p.x - s.home.x, p.z - s.home.y);
      const angry = d < (s.boss ? 9 : 11) && Math.abs(pos.y - p.y) < 4 && strayed < (s.boss ? 7 : 16) && move !== "climb" && !won;
      s.flash -= dt;
      if (s.hop < 0) {
        s.wait -= dt;
        if (s.wait <= 0) {
          if (angry) s.dir.set(toX, toZ).normalize();
          else if (strayed > 4) s.dir.set(s.home.x - p.x, s.home.y - p.z).normalize();
          else s.dir.set(Math.random() - 0.5, Math.random() - 0.5).normalize();
          s.hop = 0;
          s.bit = false;
          s.wait = angry ? (s.boss ? 0.9 : 0.55) + Math.random() * 0.5 : 1.5 + Math.random() * 2;
          if (!angry && !s.boss) s.hp = Math.min(s.max, s.hp + 5);
        }
      } else {
        s.hop += dt / (s.boss ? 0.8 : 0.55);
        const speed = angry ? (s.boss ? 5 : 4.6) : 2;
        const nx = p.x + s.dir.x * speed * dt;
        const nz = p.z + s.dir.y * speed * dt;
        // slimes stay off walls and out of deep water
        if (Math.abs(world.height(nx, nz) - world.height(p.x, p.z)) < speed * dt * 1.2 && world.height(nx, nz) > -0.3) {
          p.x = nx;
          p.z = nz;
        }
        if (!s.bit && d < s.size * 0.5 + 0.55 && Math.abs(pos.y - p.y) < 1.3 * s.size) {
          s.bit = true;
          hurt(s.boss ? 20 : 9);
          vel.x += (toX / (d || 1)) * 7;
          vel.z += (toZ / (d || 1)) * 7;
        }
        if (s.hop >= 1) {
          s.hop = -1;
          if (s.boss && angry) {
            burstOf(p, 26, "#9ad8ff", 5, 1.3);
            shake = Math.max(shake, 0.18);
            if (d < 3.4 && move === "ground") hurt(14);
          }
        }
      }
      const nx = p.x + s.push.x * dt;
      const nz = p.z + s.push.y * dt;
      if (Math.abs(world.height(nx, nz) - world.height(p.x, p.z)) < 0.4) {
        p.x = nx;
        p.z = nz;
      }
      s.push.multiplyScalar(Math.exp(-dt * 7));
      const jump = s.hop >= 0 ? Math.sin(Math.min(s.hop, 1) * Math.PI) : 0;
      p.y = world.height(p.x, p.z) + jump * 0.9 * Math.sqrt(s.size);
      const squash = s.hop >= 0 ? 1 + jump * 0.22 : 1 + Math.sin(time * 4 + s.home.x) * 0.05 - (s.wait < 0.25 ? 0.18 : 0);
      const pop = s.flash > 0 ? 1.12 : 1;
      s.body.scale.set((s.size * pop) / Math.sqrt(squash), s.size * squash, (s.size * pop) / Math.sqrt(squash));
      const to = angry ? Math.atan2(toX, toZ) : Math.atan2(s.dir.x, s.dir.y);
      s.body.rotation.y += Math.atan2(Math.sin(to - s.body.rotation.y), Math.cos(to - s.body.rotation.y)) * Math.min(1, dt * 6);
      s.bar.visible = s.hp < s.max && !s.boss;
      s.bar.position.y = s.size * 1.15;
      s.bar.quaternion.copy(camera.quaternion);
      s.fill.scale.x = Math.max(0.001, s.hp / s.max);
    }
  };

  const m4 = new THREE.Matrix4();
  const q0 = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  const stepEffects = (dt: number) => {
    for (let i = 0; i < SPARKS; i++) {
      const b = bits[i]!;
      if (b.life > 0) {
        b.life -= dt;
        b.v.y -= b.fall * dt;
        b.p.addScaledVector(b.v, dt);
      }
      sparks.setMatrixAt(i, m4.compose(b.p, q0, v3.setScalar(b.life > 0 ? (b.size * b.life) / b.span : 0)));
    }
    sparks.instanceMatrix.needsUpdate = true;
    for (const r of rings) {
      r.t += dt / 0.55;
      r.mesh.visible = r.t < 1;
      r.mesh.scale.setScalar(0.5 + r.to * (1 - (1 - Math.min(r.t, 1)) ** 3));
      r.mesh.material.opacity = Math.max(0, 1 - r.t);
    }
    const u = slash.material.uniforms.uT!;
    u.value += dt / 0.24;
    if (u.value >= 1) slash.visible = false;
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i]!;
      if ((b.wait -= dt) > 0) continue;
      blasts.splice(i, 1);
      b.at.y = world.height(b.at.x, b.at.z) + 0.3;
      burstOf(b.at, 14, i % 2 ? "#ff4a1c" : "#ffc23d", 4.5, 2.2, 6);
      sfx.hit();
      shake = Math.max(shake, 0.1);
      for (const s of slimes) if (s.hp > 0 && Math.hypot(s.root.position.x - b.at.x, s.root.position.z - b.at.z) < 1.8 + s.size * 0.5) strike(s, 24, true);
    }
    for (const it of items) {
      it.model.rotation.y += dt * 1.2;
      it.model.position.y = 1 + Math.sin(time * 2 + it.node.position.x) * 0.12;
      it.light.material.uniforms.uColor!.value.set(sealed(it.name) ? "#ff5a4d" : "#ffd27a");
    }
    if (!won && Math.random() < dt * 8 && pos.distanceTo(camp.position) < 40) burstOf(mid.copy(camp.position).setY(camp.position.y + 0.5), 1, "#ff9a3c", 0.8, 0.7, -3);
  };

  const eyeAt = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const placeCamera = (dt: number) => {
    yaw += (Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight"))) * dt * 2.2;
    pitch = THREE.MathUtils.clamp(pitch + (Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"))) * dt * 1.5, -0.55, 1.3);
    if (won) yaw += dt * 0.25;
    const lift = move === "swim" ? 1.3 : 1.35;
    if (aim.lengthSq() === 0) aim.set(pos.x, pos.y + lift, pos.z);
    aim.x = pos.x;
    aim.z = pos.z;
    aim.y += (pos.y + lift - aim.y) * (1 - Math.exp(-dt * 14));
    const dir = v3.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let free = move === "glide" ? zoom + 1.8 : zoom;
    for (let d = 0.6; d < free; d += 0.35) {
      const x = aim.x + dir.x * d;
      const z = aim.z + dir.z * d;
      if (Math.max(world.height(x, z), 0) + 0.25 > aim.y + dir.y * d) {
        free = Math.max(0.9, d - 0.35);
        break;
      }
    }
    camDist = free < camDist ? free : camDist + (free - camDist) * (1 - Math.exp(-dt * 4));
    eyeAt.copy(aim).addScaledVector(dir, camDist);
    shake = Math.max(0, shake - dt);
    if (shake > 0) eyeAt.add(mid.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake * 0.8));
    eyeAt.y = Math.max(eyeAt.y, Math.max(world.height(eyeAt.x, eyeAt.z), 0) + 0.2);
    camera.position.copy(eyeAt);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  };

  // ---- interface
  const goal = (): Item | "camp" => {
    let best: Item | "camp" = "camp";
    let dist = Infinity;
    for (const it of items) {
      const d = it.node.position.distanceTo(pos);
      if (it.node.visible && d < dist) {
        dist = d;
        best = it.name;
      }
    }
    return best;
  };
  const mapCtx = refs.map.getContext("2d");
  const drawMap = () => {
    if (!mapCtx) return;
    const S = refs.map.width;
    const k = (S / 130) * (SIZE / world.map.width);
    const unit = S / 130;
    mapCtx.setTransform(1, 0, 0, 1, 0, 0);
    mapCtx.fillStyle = "#408cc4";
    mapCtx.fillRect(0, 0, S, S);
    mapCtx.drawImage(world.map, S / 2 - (pos.x + SIZE / 2) * unit, S / 2 - (pos.z + SIZE / 2) * unit, world.map.width * k, world.map.width * k);
    const dot = (x: number, z: number, color: string, r: number) => {
      let dx = (x - pos.x) * unit;
      let dz = (z - pos.z) * unit;
      const d = Math.hypot(dx, dz);
      const max = S / 2 - r - 3;
      if (d > max) {
        dx *= max / d;
        dz *= max / d;
      }
      mapCtx.beginPath();
      mapCtx.arc(S / 2 + dx, S / 2 + dz, r, 0, 7);
      mapCtx.fillStyle = color;
      mapCtx.fill();
      mapCtx.lineWidth = 2;
      mapCtx.strokeStyle = "#fff";
      mapCtx.stroke();
    };
    dot(PLACES.camp[0], PLACES.camp[1], "#2557e6", 7);
    for (const it of items) if (it.node.visible) dot(it.node.position.x, it.node.position.z, "#f0a020", 6);
    mapCtx.translate(S / 2, S / 2);
    mapCtx.rotate(Math.PI - facing);
    mapCtx.beginPath();
    mapCtx.moveTo(0, -11);
    mapCtx.lineTo(8, 9);
    mapCtx.lineTo(0, 4);
    mapCtx.lineTo(-8, 9);
    mapCtx.closePath();
    mapCtx.fillStyle = "#fff";
    mapCtx.strokeStyle = "#0b1220";
    mapCtx.fill();
    mapCtx.stroke();
  };

  let hudKey = "";
  let hudWait = 0;
  const showHud = (dt: number) => {
    const target = goal();
    const p = project(mid.set(pos.x, pos.y + 1.2, pos.z));
    refs.stamina.style.opacity = stamina < 99.5 ? "1" : "0";
    refs.stamina.style.transform = `translate(${p.x + 46}px, ${p.y - 34}px)`;
    refs.stamina.style.setProperty("--s", String(stamina));
    refs.stamina.style.setProperty("--c", tired ? "#ff5a4d" : "#ffd23d");

    const spot = target === "camp" ? camp.position : items.find((i) => i.name === target)!.node.position;
    const far = Math.hypot(spot.x - pos.x, spot.z - pos.z);
    const at = project(mid.set(spot.x, spot.y + 2.6, spot.z));
    const w = host.clientWidth;
    const h = host.clientHeight;
    const side = at.front ? at.x : at.x < w / 2 ? w : 0;
    refs.marker.style.opacity = far > 5 && !won ? "1" : "0";
    refs.marker.style.transform = `translate(${THREE.MathUtils.clamp(side, 50, w - 50)}px, ${at.front ? THREE.MathUtils.clamp(at.y, 130, h - 190) : h * 0.4}px) translate(-50%, -100%)`;
    const label = refs.marker.lastElementChild;
    const text = `${Math.round(far)} m`;
    if (label && label.textContent !== text) label.textContent = text;

    if ((hudWait -= dt) > 0) return;
    hudWait = 0.1;
    drawMap();
    const use = nearestUse();
    const boss = slimes.find((s) => s.boss);
    const hud: Hud = {
      hp: Math.ceil(hp),
      energy: Math.floor(energy),
      skill: Math.max(0, Math.ceil(skillCd)),
      burst: Math.max(0, Math.ceil(burstCd)),
      found: [...found],
      target,
      sealed: target !== "camp" && sealed(target),
      prompt: use === "cook" ? "Masak nasi goreng" : use ? `Ambil ${use.item.toLowerCase()}` : "",
      toast: toastFor > 0 ? toast : "",
      boss: boss && boss.hp > 0 && boss.root.position.distanceTo(pos) < 16 ? boss.hp / boss.max : 0,
      won,
    };
    const key = JSON.stringify(hud);
    if (key !== hudKey) {
      hudKey = key;
      onHud(hud);
    }
  };

  // ---- loop
  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    camera.aspect = w / h;
    camera.fov = w < h ? 64 : 52;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  resize();

  let last = 0;
  let frames = 0;
  let spent = 0;
  let level = 0;
  const update = (dt: number) => {
    time += dt;
    if (!won) played += dt;
    toastFor -= dt;
    skillCd -= dt;
    burstCd -= dt;
    cast -= dt;
    armed -= dt;
    safe -= dt;
    if (Math.hypot(pos.x - PLACES.camp[0], pos.z - PLACES.camp[1]) < 6) hp = Math.min(100, hp + 12 * dt);
    stepHero(dt);
    stepSlimes(dt);
    stepEffects(dt);
  };
  const pose = (dt: number) => {
    const speed = Math.hypot(vel.x, vel.z);
    animate(dt, time, { move, speed, vy: vel.y, climb: climbSpeed, attack, cast: Math.max(cast, won ? 1 : 0), armed: armed > 0 });
    let lean = 0;
    hero.position.copy(pos);
    if (move === "climb") {
      const s = world.slope(pos.x, pos.z, grad);
      lean = Math.PI / 2 - Math.atan(s);
      hero.position.x -= Math.sin(facing) * 0.32;
      hero.position.z -= Math.cos(facing) * 0.32;
    } else if (move === "swim") {
      lean = 0.5 + Math.min(speed / 3.3, 1) * 0.75;
      hero.position.y += lean * 0.5 - 0.1;
    } else if (move === "glide") lean = 0.35;
    hero.rotation.y = facing;
    hero.rotation.x += (lean - hero.rotation.x) * (1 - Math.exp(-dt * 10));
    hero.visible = safe <= 0 || safe > 1.2 || Math.floor(time * 16) % 3 > 0;
  };
  const frame = (now: number) => {
    const raw = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (paused) {
      time += raw;
      yaw += raw * 0.05;
      stepEffects(raw);
    } else {
      // small fixed-size bites keep collisions stable on slow frames
      const bites = Math.ceil(raw / 0.0335) || 1;
      for (let i = 0; i < bites; i++) update(raw / bites);
      frames++;
      spent += raw;
      if (spent > 3) {
        if (frames / spent < 42 && level < 3) {
          level++;
          ratio = Math.max(0.7, ratio * 0.8);
          renderer.setPixelRatio(ratio);
          resize();
          world.setGrass(1 - level * 0.22);
        }
        frames = spent = 0;
      }
    }
    pose(raw);
    placeCamera(raw);
    world.update(time, pos);
    sun.target.position.copy(pos);
    sun.position.copy(pos).addScaledVector(SUN, 60);
    renderer.render(scene, camera);
    showHud(raw);
  };
  const lost = (e: Event) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    onLost();
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  await renderer.compileAsync(scene, camera);
  renderer.setAnimationLoop(frame);
  if (process.env.NODE_ENV !== "production") {
    // Handles for automated play-throughs in development.
    Object.assign(window, { __game: { pos, slimes, world, get: () => ({ move, hp, stamina, found: [...found], won, energy, ratio, level }), face: (y: number) => (yaw = y), fill: () => (energy = 100) } });
  }

  return {
    stick: (x, y) => void stick.set(x, y),
    look,
    press,
    setPaused: (p) => {
      paused = p;
      keys.clear();
      stick.set(0, 0);
      frames = spent = 0;
    },
    setMuted: sfx.mute,
    dispose: () => {
      renderer.setAnimationLoop(null);
      watch.disconnect();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      host.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        (o.geometry as THREE.BufferGeometry).dispose();
        for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
      });
      sfx.close();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
