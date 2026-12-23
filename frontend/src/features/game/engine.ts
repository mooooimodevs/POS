import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createCurses, createRift, RAGE, RIFT } from "./dark";
import { createDragon, DRAGON_HP, type DragonHooks, type Move as DragonMove } from "./dragon";
import { bundle } from "./fuse";
import { lighter, type Quality, ratioFor, recommend, TIERS } from "./graphics";
import { type Act, createHero, toon, type Move } from "./hero";
import { AID, boltMaker, createLight, DAWN, FAIRY, HOVER, soar, twirl } from "./light";
import { addLow, byDistance, detail, lodReady } from "./lod";
import { createArrows, createLaser, createMoonfall, FALL, LASER } from "./moon";
import { createProfile, profiling } from "./profile";
import { createSkills, LOOKS, SLIME, type SkillName, type Slime, type SlimeKind } from "./slimes";
import { type Caption, createStory, type SceneName } from "./story";
import { CINE, LEAP, createUltimate } from "./ultimate";
import { createChess, type ChessHooks } from "./chess";
import { ARENA, BOARD, buildWorld, type Isle, ISLE_RISE, PLACES, polish, SIZE, type Solid, SUN, toonRamp } from "./world";

export const ITEMS = ["Telur", "Cabai", "Bawang", "Beras", "Kecap"] as const;
export type Item = (typeof ITEMS)[number];

export type Hud = {
  /** Per character, in party order: health, seconds frozen, seconds knocked out of the fight. */
  hp: number[];
  frozen: number[];
  out: number[];
  /** Seconds of poison and fire left on each character. */
  poison: number[];
  burn: number[];
  /** Stacks of cold per character: each slows walking and attacks by 5%. */
  slow: number[];
  /** Extra health per character, lost before their own. */
  shield: number[];
  /** Seconds the fairy keeps guarding the active character. */
  aid: number;
  /** Active character: 0 the cook, 1 the moon archer, 2 the dark knight, 3 the light fairy. */
  who: number;
  energy: number;
  skill: number;
  burst: number;
  found: Item[];
  /** Where the story is: gathering, after the dragon, after the queen, finished. */
  chapter: Chapter;
  target: Target;
  sealed: boolean;
  prompt: string;
  toast: string;
  /** Health bars at the top: name, health and shield as shares. */
  bosses: { name: string; hp: number; shield: number }[];
  won: number;
};

/** 0 gather the ingredients, 1 win them back from the dragon, 2 from the queen, 3 the end. */
export type Chapter = 0 | 1 | 2 | 3;
export type Target = Item | "camp" | Isle;

export type Refs = { host: HTMLElement; numbers: HTMLElement; stamina: HTMLElement; marker: HTMLElement; map: HTMLCanvasElement };
export type Engine = {
  /** Touch joystick, -1..1; forward is positive y. */
  stick: (x: number, y: number) => void;
  look: (dx: number, dy: number) => void;
  press: (action: Action) => void;
  /** End the running cutscene. */
  skip: () => void;
  setPaused: (paused: boolean) => void;
  setMuted: (muted: boolean) => void;
  /** With `auto` the engine steps down by itself when frames come too slowly. */
  setQuality: (quality: Quality, auto: boolean) => void;
  dispose: () => void;
};
export type Action = "attack" | "jump" | "skill" | "burst" | "use" | "hero1" | "hero2" | "hero3" | "hero4";

const KEYS: Record<string, Action> = { KeyJ: "attack", Space: "jump", KeyE: "skill", KeyQ: "burst", KeyF: "use", Digit1: "hero1", Digit2: "hero2", Numpad1: "hero1", Numpad2: "hero2", Digit3: "hero3", Numpad3: "hero3", Digit4: "hero4", Numpad4: "hero4" };
/** What dealt the damage: number color, spark color, energy gained. */
const KINDS = { blade: ["#ffffff", "#ffffff", 7], fire: ["#ff9a5c", "#ff8a2a", 4], arrow: ["#cfe6ff", "#9fd0ff", 6], moon: ["#9fd0ff", "#7fb8ff", 3], dark: ["#e2c6ff", "#9a4dff", 7], curse: ["#b57bff", "#6a24d9", 1], light: ["#fff0a8", "#ffd34d", 7] } as const;
type Kind = keyof typeof KINDS;
const NAMES = ["Koki", "Candra", "Kelam", "Pelita"] as const;
const ULTS = ["Hujan Cabai", "Bulan Jatuh", "Belah Cakrawala", "Sayap Fajar"] as const;
const ALL = [0, 1, 2, 3] as const;
/** Banner ink, edge and glow per character. */
const INKS = [["#fff3d6", "#b3260b", "#ff5a1f"], ["#f1f7ff", "#23408f", "#4f8dff"], ["#f3e6ff", "#3a0f78", "#9a4dff"], ["#fffbe6", "#a8620a", "#ffc93d"]] as const;
/** Seconds a character sits out after the dragon's tail. */
const OUT = 6;
/** Cold from the dragon's crystals: share lost per stack, most stacks, seconds until it wears off. */
const CHILL = { each: 0.05, most: 6, time: 8 };
/** Chance that one of the slimes the dragon calls is a big one. */
const BIG_CHANCE = 0.4;
const GRAVITY = 22;
const STEEP = 1.25;
const FLOAT_Y = -1.02;
const SKILL_CD = [6, 6, 14, 14];
const BURST_CD = 12;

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
    charge: () => {
      play(70, 520, 1.1, "sawtooth", 0.045);
      [392, 523, 659].forEach((f, i) => play(f, f * 1.5, 0.5, "triangle", 0.05, 0.55 + i * 0.08));
    },
    shoot: () => play(900, 300, 0.12, "triangle", 0.05),
    laser: () => {
      play(300, 1200, 0.3, "sine", 0.05);
      play(880, 220, 1, "sawtooth", 0.035, 0.3);
    },
    roar: () => {
      play(150, 48, 1.3, "sawtooth", 0.09);
      play(210, 60, 1.1, "square", 0.04, 0.05);
    },
    ice: () => [2100, 1650, 2500].forEach((f, i) => play(f, f * 0.6, 0.18, "triangle", 0.045, i * 0.05)),
    wing: () => play(320, 60, 0.45, "sawtooth", 0.05),
    dark: () => {
      play(90, 45, 0.9, "sawtooth", 0.07);
      play(300, 140, 0.6, "sine", 0.05);
    },
    root: () => play(70, 190, 0.5, "sawtooth", 0.05),
    slide: () => play(140, 260, 0.3, "triangle", 0.06),
    sob: () => [620, 540, 430].forEach((f, i) => play(f, f * 0.8, 0.28, "sine", 0.05, i * 0.24)),
    dig: () => play(130, 40, 0.5, "square", 0.04),
    leap: () => play(150, 620, 0.35, "sine", 0.06),
    stone: () => [170, 120].forEach((f, i) => play(f, f * 0.6, 0.2, "square", 0.05, i * 0.1)),
    throw: () => play(340, 160, 0.16, "triangle", 0.05),
    spell: () => {
      play(1250, 700, 0.16, "sine", 0.05);
      play(1870, 1400, 0.12, "triangle", 0.025, 0.03);
    },
    heal: () => [784, 1175].forEach((f, i) => play(f, f, 0.28, "sine", 0.04, i * 0.07)),
    dawn: () => [523, 659, 784, 1047, 1319].forEach((f, i) => play(f, f * 1.01, 0.9, "sine", 0.05, i * 0.06)),
    swap: () => play(440, 880, 0.12, "sine", 0.05),
    boom: (big: boolean) => play(big ? 130 : 190, 32, big ? 0.9 : 0.3, big ? "sawtooth" : "square", big ? 0.1 : 0.045),
    pick: () => [523, 659, 784, 1047].forEach((f, i) => play(f, f, 0.3, "sine", 0.07, i * 0.09)),
    mute: (m: boolean) => {
      muted = m;
    },
    close: () => void ctx?.close(),
  };
}

export type Setup = {
  touch: boolean;
  /** The player's own choice; null lets the engine pick and adjust. */
  chosen: Quality | null;
  onHud: (hud: Hud) => void;
  /** The line spoken in a cutscene, or null when the player is back in control. */
  onScene: (caption: Caption | null) => void;
  onLost: () => void;
  /** The tier that suits this device: a first guess, then lower if frames come too slowly. */
  onAdvice: (quality: Quality) => void;
};

export async function createEngine(refs: Refs, { touch, chosen, onHud, onScene, onLost, onAdvice }: Setup): Promise<Engine> {
  const { host } = refs;
  const renderer = new THREE.WebGLRenderer({ antialias: chosen !== "super", powerPreference: "high-performance" });
  let auto = !chosen;
  const advice = recommend(renderer.getContext() as WebGL2RenderingContext, touch);
  let quality = chosen ?? advice;
  onAdvice(advice);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const fetchModel = async (name: string) => (await loader.loadAsync(`/game/${name}.glb`)).scene as THREE.Group;
  let firstModels;
  try {
    firstModels = await Promise.all([fetchModel("hero"), fetchModel("props"), lodReady]);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const [heroModel, props] = firstModels;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "block h-full w-full";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1000);
  /** Of the page area, kept here because asking the page forces it to lay itself out. */
  const size = new THREE.Vector2(1, 1);
  props.updateMatrixWorld(true);
  toon(props, false);
  const world = buildWorld(scene, props, 22000);
  const air = new THREE.HemisphereLight("#d6ecff", "#8fa860", 1.55);
  scene.add(air);
  const sun = new THREE.DirectionalLight("#fff0d2", 2.5);
  const sunlight = sun.color.clone();
  const moonlight = new THREE.Color("#8fb4ff");
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 });
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  // stands in for the shadow on the lightest tier, so jumps can still be judged
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#10202c", transparent: true, opacity: 0.32, depthWrite: false }));
  scene.add(patch);
  const setQuality = (to: Quality) => {
    quality = to;
    const { shadow, grass, trees } = TIERS[to];
    detail.scale = TIERS[to].detail;
    world.setDetail(grass, trees);
    sun.castShadow = shadow > 0;
    if (shadow && sun.shadow.mapSize.x !== shadow) {
      sun.shadow.mapSize.setScalar(shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  };
  setQuality(quality);

  const sfx = sounds();
  const enlist = (model: THREE.Object3D, i: number) => {
    model.rotation.order = "YXZ";
    if (i === FAIRY) model.scale.setScalar(0.86);
    return { model, animate: createHero(model, i), here: true };
  };
  // only the cook is needed to start; the others arrive while the player reads the menu
  const party = [enlist(heroModel, 0), ...[1, 2, 3].map(() => ({ model: new THREE.Group() as THREE.Object3D, animate: (() => {}) as ReturnType<typeof createHero>, here: false }))];
  for (const { model, here } of party) {
    model.visible = here;
    scene.add(model);
  }
  let who = 0;

  // ---- state
  const pos = new THREE.Vector3(PLACES.camp[0] + 0.5, 0, PLACES.camp[1] + 6);
  pos.y = world.height(pos.x, pos.z);
  const vel = new THREE.Vector3();
  const shore = pos.clone();
  let move: Move = "ground";
  let facing = Math.PI;
  const hp = [100, 100, 100, 100];
  const frozen = [0, 0, 0, 0];
  const out = [0, 0, 0, 0];
  const shield = [0, 0, 0, 0];
  /** Seconds until each shield fades. */
  const shieldFor = [0, 0, 0, 0];
  const poison = [0, 0, 0, 0];
  const burn = [0, 0, 0, 0];
  const slow = [0, 0, 0, 0];
  const slowFor = [0, 0, 0, 0];
  /** Speed left under the cold. */
  const pace = () => 1 - slow[who]! * CHILL.each;
  /** Seconds the fairy still guards the active character, until her next heal, and where she floats. */
  let aid = 0;
  let aidTick = 0;
  const aidAt = new THREE.Vector3();
  /** Seconds without control after being flung. */
  let stun = 0;
  /** Seconds of the knight's buff left. */
  let rage = 0;
  let stamina = 100;
  let tired = false;
  let rest = 0;
  // each character keeps their own energy and cooldowns
  const energy = [0, 0, 0, 0];
  const skillCd = [0, 0, 0, 0];
  const burstCd = [0, 0, 0, 0];
  let swapCd = 0;
  /** Seconds into the archer's laser, or -1. */
  let laser = -1;
  let cast = 0;
  let act: Act = "cheer";
  /** Seconds into the ultimate's cutscene, or -1. */
  let cine = -1;
  let guard = 0;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  let chapter: Chapter = 0;
  /** Seconds until the next scene starts, once a boss has fallen. */
  let nextScene = -1;
  const say = (text: string, seconds = 3) => {
    toast = text;
    toastFor = seconds;
  };

  // ---- collectables and camp
  const camp = props.getObjectByName("Camp")!;
  camp.position.set(PLACES.camp[0], world.height(...PLACES.camp), PLACES.camp[1]);
  scene.add(camp);
  /** Where the kitchen is, also while the pot is gone. */
  const hearth = camp.position.clone();
  const potSolid = { x: hearth.x, z: hearth.z, r: 1, top: 9 };
  world.solids.push(potSolid);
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
  const jelly = new THREE.SphereGeometry(0.5, 36, 24);
  addLow(jelly, 0.3, 0.02);
  const plate = new THREE.PlaneGeometry(1, 0.1).translate(0.5, 0, 0);
  const slimes: Slime[] = [];
  const leaf = new THREE.ConeGeometry(0.1, 0.36, 14).translate(0, 0.18, 0);
  const stone = new THREE.IcosahedronGeometry(0.17, 2);
  const flat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const stoneInk = polish(new THREE.MeshToonMaterial({ color: "#8c7560", gradientMap: toonRamp() }));
  /** Per kind, shared by every slime of it: eyes and heart, and the token on the head that tells the kinds apart without relying on color. */
  const dress = (kind: SlimeKind) => {
    const face: Parameters<typeof bundle>[0] = [{ shape: jelly, at: [0, 0.62, -0.1], size: 0.32, color: LOOKS[kind][2] }];
    for (const s of [-1, 1]) face.push({ shape: new THREE.SphereGeometry(0.07, 16, 12), at: [s * 0.16, 0.45, 0.45], size: [1, 1.5, 1], color: "#15202e" });
    if (kind === "merah") for (const lean of [-0.35, 0, 0.35]) face.push({ shape: leaf, at: [-lean * 0.12, 0.76, 0], turn: [0, 0, -lean], size: lean ? 1 : 1.35, color: "#ffb02e" });
    const token =
      kind === "coklat"
        ? bundle([{ shape: stone, at: [0, 0.82, 0] }, { shape: stone, at: [0.2, 0.74, -0.08], size: 0.65 }, { shape: stone, at: [-0.19, 0.75, 0.04], size: 0.55 }])
        : kind === "hijau"
          ? bundle([-0.7, 0.7].map((lean) => ({ shape: leaf, at: [-lean * 0.12, 0.76, 0], turn: [0, 0, -lean], size: [1, 1, 0.35] })))
          : kind === "biru"
            ? bundle([{ shape: leaf, at: [0, 0.76, 0] }])
            : null;
    const made = { face: bundle(face), token };
    for (const g of [made.face, token]) if (g) addLow(g, 0.3, 0.02);
    return made;
  };
  const dresses = { hijau: dress("hijau"), biru: dress("biru"), merah: dress("merah"), coklat: dress("coklat") } satisfies Record<SlimeKind, unknown>;
  const tokenInk = {
    hijau: polish(new THREE.MeshToonMaterial({ color: "#3f8f2a", gradientMap: toonRamp() })),
    biru: polish(new THREE.MeshToonMaterial({ color: "#bfe8ff", emissive: "#5fb8f0", emissiveIntensity: 0.4, gradientMap: toonRamp() }), 1),
    merah: flat,
    coklat: stoneInk,
  } satisfies Record<SlimeKind, THREE.Material>;
  const armorRing = bundle(
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2;
      return { shape: stone, at: [Math.sin(a) * 0.78, 0.4 + Math.sin(a * 3) * 0.16, Math.cos(a) * 0.78], size: [1.5, 1.9, 1.1], turn: [0, a, 0] };
    }),
  );
  /** `at` is the ingredient it stands beside; guards keep that ingredient sealed until they fall. */
  const makeBar = () => {
    const bar = new THREE.Group();
    const strip = (color: string) => new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ color }));
    const back = strip("#1b2433");
    const fill = strip("#ff5a4d");
    const armor = strip("#e8c48c");
    back.position.x = fill.position.x = armor.position.x = -0.5;
    fill.position.z = 0.01;
    armor.position.y = 0.12;
    bar.add(back, fill, armor);
    bar.visible = false;
    return { bar, fill, armor };
  };
  const spawn = (kind: SlimeKind, at: Item | null, dx: number, dz: number, size = 1, parent?: Slime, summoned = false): Slime => {
    const [x, z] = at ? [PLACES[at][0] + dx, PLACES[at][1] + dz] : [dx, dz];
    const root = new THREE.Group();
    const body = new THREE.Group();
    const [ink, shade] = LOOKS[kind];
    const skin = polish(new THREE.MeshToonMaterial({ color: ink, emissive: shade, emissiveIntensity: 0.22, transparent: true, opacity: 0.92, gradientMap: toonRamp() }), 1.4);
    const blob = new THREE.Mesh(jelly, skin);
    blob.scale.y = 0.82;
    blob.position.y = 0.4;
    blob.castShadow = true;
    const { face, token } = dresses[kind];
    body.add(blob, new THREE.Mesh(face, flat));
    if (token) body.add(new THREE.Mesh(token, tokenInk[kind]));
    for (const m of body.children) byDistance(m as THREE.Mesh, 13 * size);
    let shell: THREE.Mesh | null = null;
    if (kind === "coklat") {
      shell = new THREE.Mesh(armorRing, stoneInk);
      shell.visible = false;
      root.add(shell);
    }
    const { bar, fill, armor } = makeBar();
    body.scale.setScalar(size);
    root.add(body, bar);
    scene.add(root);
    const boss = size > 2;
    const max = boss ? 650 : parent ? (parent.boss ? 65 : parent.size > 1.5 ? 40 : 21) : size > 1.5 ? 220 : 70;
    root.position.set(x, world.height(x, z), z);
    root.visible = !parent;
    const made: Slime = { root, body, bar, fill, plate: armor, shell, home: new THREE.Vector2(x, z), size, hp: parent ? 0 : max, max, armor: 0, kind, guards: parent ? parent.guards : at, boss, dragon: false, chess: false, brood: [], small: Boolean(parent), summoned, spent: false, hidden: false, skill: null, cd: 1, provoked: 0, fuse: 0, curse: 0, bite: 0, hop: -1, wait: 1 + Math.random() * 2, dir: new THREE.Vector2(0, 1), push: new THREE.Vector2(), bit: false, flash: 0, back: parent ? Infinity : 0 };
    slimes.push(made);
    if (kind === "biru" && !parent) made.brood = [0, 1, 2].map(() => spawn(kind, null, x, z, size * 0.55, made, summoned));
    return made;
  };
  // every ingredient has at least two different kinds on guard
  spawn("hijau", "Telur", -4, -3);
  spawn("biru", "Telur", 4, -4);
  spawn("merah", "Cabai", 4, 3);
  spawn("coklat", "Cabai", -4, -4);
  spawn("coklat", "Beras", 4, 0);
  spawn("hijau", "Beras", -3, 4);
  spawn("merah", "Beras", -3, -4);
  spawn("biru", "Bawang", 3, 1);
  spawn("hijau", "Bawang", -3, -1);
  spawn("biru", "Kecap", 0, -3, 2.6);
  spawn("merah", "Kecap", 5, 1);
  spawn("coklat", "Kecap", -5, 1);
  // two strangers near the kitchen that come back, handy for charging an ultimate
  spawn("hijau", null, -18, 36);
  spawn("merah", null, 24, 44);
  const sealed = (item: Item) => slimes.some((s) => s.guards === item && s.hp > 0);

  // ---- effects
  const SPARKS = 420;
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
      uniforms: { uT: { value: 1 }, uInk: { value: new THREE.Color(0.35, 0.7, 1) }, uTip: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform float uT; uniform vec3 uInk, uTip;
        void main() {
          float a = atan(vP.y, vP.x); if (a < -0.4) a += 6.2832;
          float k = a / 3.4558, r = (length(vP) - 0.9) / 1.2;
          float head = uT * 1.7;
          float on = smoothstep(head - 0.75, head, k) * step(k, head) * smoothstep(0.0, 0.8, r) * smoothstep(1.0, 0.9, r);
          gl_FragColor = vec4(mix(uInk, uTip, r), on * (1.0 - uT * 0.6));
        }`,
    }),
  );
  slash.visible = false;
  scene.add(slash);
  const ringGeo = new THREE.RingGeometry(0.72, 1, 48).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 8 }, () => {
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#ff8a2a", transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, t: 1, to: 1 };
  });
  const ring = (to: number, at = pos, color = "#ff8a2a", dark = false) => {
    const r = rings.find((q) => q.t >= 1) ?? rings[0]!;
    r.t = 0;
    r.to = to;
    r.mesh.material.color.set(color);
    r.mesh.material.blending = dark ? THREE.NormalBlending : THREE.AdditiveBlending;
    r.mesh.position.set(at.x, at.y + 0.35, at.z);
  };

  const screen = new THREE.Vector3();
  const project = (at: THREE.Vector3) => {
    screen.copy(at).project(camera);
    return { x: ((screen.x + 1) / 2) * size.x, y: ((1 - screen.y) / 2) * size.y, front: screen.z < 1 };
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
  const strike = (s: Slime, amount: number, kind: Kind) => {
    const [ink, bits, gain] = KINDS[kind];
    if (s.hp <= 0 || s.hidden) return;
    // fire boils water slimes and melts the dragon
    const boil = kind === "fire" && (s.kind === "biru" || s.dragon);
    const dealt = Math.round(amount * (boil ? (s.dragon ? 1.3 : 1.6) : 1) * (0.9 + Math.random() * 0.2));
    const soaked = Math.min(s.armor, dealt);
    s.armor -= soaked;
    s.hp -= dealt - soaked;
    s.flash = 0.18;
    if (kind !== "curse") s.push.set(s.root.position.x - pos.x, s.root.position.z - pos.z).normalize().multiplyScalar(s.boss ? 1.5 : 6);
    if (kind !== "curse" && !s.dragon && !s.chess) {
      // the first blow makes it turn on us at once; later ones only make it flinch
      s.wait = s.provoked > 0 ? Math.max(s.wait, s.boss ? 0 : 0.12) : 0.2;
      if (s.provoked <= 0) s.cd = Math.min(s.cd, 0.6);
      s.provoked = 12;
    }
    mid.copy(s.root.position).setY(s.root.position.y + s.size * 0.8);
    floating(mid, boil ? `${dealt} ${s.dragon ? "Meleleh" : "Menguap"}` : String(dealt), boil ? "#ffd27a" : ink);
    burstOf(mid, kind === "curse" ? 4 : 9, bits, 3);
    for (const i of ALL) energy[i] = Math.min(100, energy[i]! + (i === who ? gain : gain / 2));
    if (kind !== "curse") sfx.hit();
    if (s.chess) {
      s.hp = Math.max(s.hp, chess!.floor(s));
      return chess!.struck(s, pos);
    }
    if (soaked > 0 && s.armor <= 0) {
      burstOf(mid, s.dragon ? 70 : 26, s.dragon ? "#bfeaff" : "#94765a", s.dragon ? 9 : 4.5, s.dragon ? 2.4 : 1.6);
      floating(mid, "Perisai pecah", s.dragon ? "#d6f2ff" : "#f3dcb4");
      if (s.dragon) sfx.ice();
    }
    if (s.dragon && dragon && !dragon.risen && s.hp > 0 && s.hp <= s.max / 2) {
      s.armor = s.max / 2;
      dragon.rise();
    }
    // a blue slime breaks apart at a tenth of its health, even if one blow would have finished it
    if (s.brood.length && s.hp <= s.max * 0.1) return split(s);
    if (s.hp > 0) return;
    s.curse = 0;
    if (s.dragon) {
      s.back = Infinity;
      dragon?.die();
      dismiss();
      if (chapter === 1) nextScene = 3.4;
      slow.fill(0);
      hp.fill(100);
      energy.fill(100);
      frozen.fill(0);
      out.fill(0);
      return say("Naga Es kalah! Semua karakter pulih dan ultinya penuh.", 6);
    }
    skills.stop(s);
    s.armor = 0;
    s.back = s.guards || s.small || s.summoned ? Infinity : 45;
    if (s.kind === "merah") s.fuse = SLIME.fuse;
    else {
      burstOf(mid, 24, LOOKS[s.kind ?? "hijau"][0], 4, 1.5);
      s.root.visible = false;
    }
    if (s.guards && !sealed(s.guards as Item)) say(`Penjaga ${s.guards.toLowerCase()} habis. ${s.guards} bisa diambil.`);
  };
  const split = (s: Slime) => {
    skills.stop(s);
    s.hp = s.curse = 0;
    s.root.visible = false;
    s.back = s.guards || s.summoned ? Infinity : 45;
    const p = s.root.position;
    p.y = world.height(p.x, p.z);
    burstOf(mid, s.boss ? 60 : 24, "#6cc6ff", s.boss ? 6 : 4, 1.5);
    s.brood.forEach((b, i) => {
      const a = Math.atan2(p.x - pos.x, p.z - pos.z) + (i - 1) * 1.6;
      const x = p.x + Math.sin(a) * s.size * 0.5;
      const z = p.z + Math.cos(a) * s.size * 0.5;
      const flat = Math.abs(world.height(x, z) - p.y) < 1;
      b.root.position.set(flat ? x : p.x, flat ? world.height(x, z) : p.y, flat ? z : p.z);
      b.root.visible = true;
      b.hp = b.max;
      b.curse = b.flash = 0;
      b.hop = -1;
      b.wait = 0.5 + i * 0.25;
      b.provoked = 12;
      b.push.set(Math.sin(a), Math.cos(a)).multiplyScalar(5);
    });
    say(s.boss ? "Raja Slime pecah jadi tiga!" : "Slime biru pecah jadi tiga!", 2);
  };
  const flatDist = (s: Slime) => Math.hypot(s.root.position.x - pos.x, s.root.position.z - pos.z) - s.size * 0.5;
  const reach = (range: number, tall: number) => slimes.filter((s) => s.hp > 0 && !s.hidden && flatDist(s) < range && Math.abs(s.root.position.y - pos.y) < tall);
  /** Take health, shield first. */
  const wound = (i: number, amount: number) => {
    const soaked = Math.min(shield[i]!, amount);
    shield[i]! -= soaked;
    hp[i]! -= amount - soaked;
  };
  const hurt = (amount: number) => {
    if (safe > 0 || guard > 0 || cine >= 0 || won) return;
    wound(who, amount);
    safe = 0.8;
    shake = 0.25;
    sfx.hurt();
    if (hp[who]! <= 0) faint();
  };
  /** Poison and fire bite once a second and ignore the brief safety after a hit. */
  const stepAilments = (dt: number) => {
    let fell = false;
    for (const i of ALL) {
      for (const [left, amount, color] of [[poison, 3, "#b6f04a"], [burn, 4, "#ff9a5c"]] as const) {
        const before = left[i]!;
        if (before <= 0) continue;
        left[i] = Math.max(0, before - dt);
        if (Math.ceil(before - 1e-6) === Math.ceil(left[i]! - 1e-6) || hp[i]! <= 0 || won) continue;
        wound(i, amount);
        // off the field it can weaken, not finish
        if (i !== who) hp[i] = Math.max(1, hp[i]!);
        else {
          floating(mid.set(pos.x, pos.y + 1.7, pos.z), `-${amount}`, color);
          fell = hp[i]! <= 0;
        }
      }
    }
    if (poison[who]! > 0 && Math.random() < dt * 14) burstOf(mid.set(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 0.4 + Math.random(), pos.z + (Math.random() - 0.5) * 0.6), 1, "#8fd14a", 0.5, 0.8, -2);
    if (burn[who]! > 0 && Math.random() < dt * 40) burstOf(mid.set(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 0.2 + Math.random() * 1.2, pos.z + (Math.random() - 0.5) * 0.6), 1, Math.random() < 0.5 ? "#ff5a1f" : "#ffb52e", 0.7, 1.1, -5);
    if (fell) faint();
  };
  /** The active character is down: the next one steps in, or everyone wakes up at the kitchen. */
  const faint = () => {
    hp[who] = poison[who] = burn[who] = 0;
    const next = ready();
    if (next >= 0) {
      say(`${NAMES[who]} pingsan. Pulihkan di dapur.`, 3);
      switchTo(next);
      safe = 1.5;
    } else if (hp.some((h) => h > 0)) {
      // whoever is left is frozen or knocked out; they come back early
      const left = hp.findIndex((h) => h > 0);
      frozen[left] = out[left] = 0;
      switchTo(left);
      safe = 1.5;
    } else {
      calmDragon();
      if (chess?.awake) chess.reset();
      revive("Semua pingsan. Kembali ke dapur.", new THREE.Vector3(PLACES.camp[0] + 0.5, 0, PLACES.camp[1] + 6));
    }
  };
  /** The next character able to fight, or -1. */
  const ready = () => {
    const able = [1, 2, 3].map((k) => (who + k) % 4).filter((i) => hp[i]! > 0 && frozen[i]! <= 0 && out[i]! <= 0);
    // a guarding fairy only steps in when nobody else can
    return able.find((i) => i !== FAIRY || aid <= 0) ?? able[0] ?? -1;
  };
  const revive = (text: string, to: THREE.Vector3) => {
    if (hp.every((h) => h <= 0)) hp.fill(100);
    frozen.fill(0);
    out.fill(0);
    shield.fill(0);
    poison.fill(0);
    burn.fill(0);
    slow.fill(0);
    aid = 0;
    stun = 0;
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

  /** The slime an archer most likely means: near, and close to where the camera looks. */
  const markFor = (range: number) => {
    let best: Slime | undefined;
    let least = Infinity;
    for (const s of reach(range, 9)) {
      const off = Math.atan2(s.root.position.x - pos.x, s.root.position.z - pos.z) - (yaw + Math.PI);
      const cost = (flatDist(s) + 2) * (1.7 - Math.cos(off));
      if (cost < least) {
        least = cost;
        best = s;
      }
    }
    return best;
  };
  const heart = (s: Slime, out: THREE.Vector3) => out.copy(s.root.position).setY(s.root.position.y + s.size * 0.45);
  /** Flight check shared by arrows and spells: hits the first slime on the way, or the ground. */
  const flight = (damage: () => number, kind: Kind, color: string) => (from: THREE.Vector3, to: THREE.Vector3) => {
    for (const s of slimes) {
      if (s.hp <= 0 || s.hidden) continue;
      heart(s, mid);
      // closest point of this frame's flight to the slime
      const k = THREE.MathUtils.clamp(v3.copy(to).sub(from).dot(mid.sub(from)) / Math.max(v3.lengthSq(), 1e-6), 0, 1);
      if (mid.distanceTo(v3.multiplyScalar(k)) > s.size * 0.5 + 0.3) continue;
      strike(s, damage(), kind);
      return true;
    }
    if (to.y > Math.max(world.height(to.x, to.z), 0)) return false;
    burstOf(to, 5, color, 2);
    return true;
  };
  const arrows = createArrows(scene, flight(() => 14, "arrow", "#9fd0ff"));
  const bolts = createArrows(scene, flight(() => 13, "light", "#ffd34d"), boltMaker(), 21);
  const light = createLight(scene, world.height);
  /** One spell from the lamp on her staff; the third in a row throws two. */
  const cantrip = (strong: boolean) => {
    const mark = markFor(17);
    const staff = party[FAIRY]!.model.getObjectByName("Staff");
    if (staff) staff.localToWorld(shootFrom.set(0, 0, 0.74));
    else shootFrom.set(pos.x, pos.y + 1.4, pos.z);
    for (const side of strong ? [-0.22, 0.22] : [0]) {
      if (mark) heart(mark, shootDir).sub(shootFrom).normalize();
      else shootDir.set(Math.sin(facing), -0.03, Math.cos(facing)).normalize();
      shootDir.applyAxisAngle(camera.up, side);
      bolts.shoot(shootFrom, shootDir, mark ? () => (mark.hp > 0 && !mark.hidden ? heart(mark, v3) : null) : null);
    }
    burstOf(shootFrom, strong ? 9 : 5, "#ffe08a", 1.4, 0.6, 0);
    sfx.spell();
  };
  const shootFrom = new THREE.Vector3();
  const shootDir = new THREE.Vector3();
  const loose = (strong: boolean) => {
    const mark = markFor(17);
    shootFrom.set(pos.x + Math.sin(facing) * 0.7, pos.y + 1.15, pos.z + Math.cos(facing) * 0.7);
    for (const side of strong ? [-0.16, 0, 0.16] : [0]) {
      if (mark) heart(mark, shootDir).sub(shootFrom).normalize();
      else shootDir.set(Math.sin(facing), 0.02, Math.cos(facing)).normalize();
      shootDir.applyAxisAngle(camera.up, side);
      arrows.shoot(shootFrom, shootDir, mark ? () => (mark.hp > 0 && !mark.hidden ? heart(mark, v3) : null) : null);
    }
    burstOf(shootFrom, strong ? 10 : 4, "#cfe6ff", 1.6, 0.6, 0);
    sfx.shoot();
  };

  // ---- laser
  const ray = createLaser(scene);
  let rayTurn = 0;
  let rayRise = 0;
  let rayTick = 0;
  const startLaser = () => {
    const mark = markFor(LASER.reach);
    facing = yaw + Math.PI;
    rayRise = 0;
    if (mark) {
      facing = Math.atan2(mark.root.position.x - pos.x, mark.root.position.z - pos.z);
      // graze the top of the slime instead of digging into the ground behind it
      rayRise = Math.atan2(mark.root.position.y + mark.size * 0.45 + 0.6 - pos.y - 1.2, Math.max(flatDist(mark) + mark.size * 0.5, 0.5));
    }
    rayTurn = facing - yaw;
    laser = 0;
    rayTick = 0;
    sfx.laser();
  };
  const stepLaser = (dt: number) => {
    if (laser < 0) return;
    laser += dt;
    if (laser >= LASER.end || (move !== "ground" && move !== "air")) {
      laser = -1;
      ray.hide();
      return;
    }
    // turning the camera sweeps the beam
    facing = yaw + rayTurn;
    armed = 5;
    shootDir.set(Math.sin(facing) * Math.cos(rayRise), Math.sin(rayRise), Math.cos(facing) * Math.cos(rayRise));
    shootFrom.set(pos.x, pos.y + 1.2, pos.z).addScaledVector(shootDir, 0.95);
    let far = 1;
    while (far < LASER.reach && shootFrom.y + shootDir.y * far > Math.max(world.height(shootFrom.x + shootDir.x * far, shootFrom.z + shootDir.z * far), 0)) far += 0.4;
    ray.show(laser, dt, shootFrom, shootDir, far);
    if (laser < LASER.charge) return;
    if (!calm) shake = Math.max(shake, 0.05);
    if ((rayTick -= dt) > 0) return;
    rayTick = 0.12;
    burstOf(mid.copy(shootFrom).addScaledVector(shootDir, far), 5, "#cfe6ff", 3, 0.9);
    for (const s of slimes) {
      if (s.hp <= 0) continue;
      const along = THREE.MathUtils.clamp(heart(s, mid).sub(shootFrom).dot(shootDir), 0, far);
      if (mid.addScaledVector(shootDir, -along).length() < s.size * 0.5 + 0.45) strike(s, 9, "moon");
    }
  };

  const ranged = () => who === 1 || who === FAIRY;
  const startAttack = () => {
    // turn to the closest slime so touch players can fight without aiming
    const best = ranged() ? markFor(17) : reach(who ? 5.5 : 4, 3).sort((a, b) => flatDist(a) - flatDist(b))[0];
    if (ranged() && !best) facing = yaw + Math.PI;
    if (best) facing = Math.atan2(best.root.position.x - pos.x, best.root.position.z - pos.z);
    attack = { step: comboGap > 0 ? combo : 0, t: 0, hit: false };
    combo = (attack.step + 1) % 3;
    armed = 5;
    if (!ranged()) sfx.swing();
  };

  // ---- ultimate
  const ultimate = createUltimate(scene, props.getObjectByName("Cabai") ?? items[1]!.model, world.height, (at, big) => {
    burstOf(at, big ? 70 : 12, big ? "#ffc23d" : "#ff5a1f", big ? 9 : 4.5, big ? 3 : 2, 7);
    ring(big ? 7 : 2.4, at);
    sfx.boom(big);
    if (!calm) shake = Math.max(shake, big ? 0.55 : 0.12);
    for (const s of slimes) if (s.hp > 0 && Math.hypot(s.root.position.x - at.x, s.root.position.z - at.z) < (big ? 4.5 : 1.8) + s.size * 0.5) strike(s, big ? 48 : 24, "fire");
  });
  const hudRoot = refs.numbers.parentElement;
  const banner = () => {
    const show = [CINE - 0.4, FALL.shot + 0.55, RIFT.swing + 0.1, DAWN.end - 0.4][who]!;
    const [ink, edge, halo] = INKS[who]!;
    const el = document.createElement("div");
    el.textContent = ULTS[who]!;
    el.style.cssText = `position:absolute;left:0;right:0;bottom:14%;text-align:center;color:${ink};font:800 clamp(44px,9vw,104px)/1 var(--font-outfit);text-shadow:0 3px 0 ${edge},0 0 28px ${halo}`;
    refs.numbers.appendChild(el);
    const off = calm ? "none" : "translateX(-9%) skewX(-8deg)";
    const out = calm ? "none" : "translateX(5%) skewX(-8deg)";
    const rest = calm ? "none" : "translateX(0) skewX(-8deg)";
    el.animate(
      [
        { transform: off, opacity: 0, easing: "cubic-bezier(0.05,0.7,0.1,1)" },
        { transform: rest, opacity: 1, offset: 0.35 },
        { transform: rest, opacity: 1, offset: 0.8, easing: "cubic-bezier(0.3,0,1,1)" },
        { transform: out, opacity: 0 },
      ],
      { duration: show * 1000, delay: 400, fill: "both" },
    ).onfinish = () => el.remove();
  };
  /** Turn the hero toward the first direction with a clear view for the cutscene camera. */
  const openSide = () => {
    for (const turnBy of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
      const a = facing + turnBy;
      const clear = [1, 2, 3, 4].every((d) => {
        const x = pos.x + Math.sin(a) * d;
        const z = pos.z + Math.cos(a) * d;
        return world.height(x, z) < pos.y + 0.5 && !world.solids.some((o) => o.top > pos.y && Math.hypot(o.x - x, o.z - z) < o.r + 0.8);
      });
      if (clear) return a;
    }
    return facing;
  };
  const moonfall = createMoonfall(scene, world.height, world.solids, (at) => {
    burstOf(mid.copy(at).setY(at.y + 2), 90, "#cfe6ff", 13, 4, 8);
    sfx.boom(true);
    sfx.boom(false);
    if (!calm) shake = 1;
    for (const s of slimes) if (s.hp > 0 && Math.hypot(s.root.position.x - at.x, s.root.position.z - at.z) < 10 + s.size * 0.5) strike(s, 230, "moon");
  });
  const rift = createRift(scene, world, (at, dir) => {
    sfx.boom(true);
    sfx.dark();
    if (!calm) shake = 1.1;
    for (const s of slimes) {
      const dx = s.root.position.x - at.x;
      const dz = s.root.position.z - at.z;
      const along = dx * dir.x + dz * dir.z;
      if (s.hp <= 0 || s.hidden || along < -1 || along > 120 || Math.abs(dx * dir.z - dz * dir.x) > 3.4 + s.size * 0.5) continue;
      strike(s, 260, "dark");
      if (s.hp > 0) s.curse = RAGE.curse;
    }
  });
  const showCurses = createCurses(scene);
  const stepCurses = (dt: number) => {
    const cursed: { at: THREE.Vector3; size: number }[] = [];
    for (const s of slimes) {
      if (s.hp <= 0 || s.curse <= 0) continue;
      s.curse -= dt;
      if ((s.bite -= dt) <= 0) {
        s.bite = 0.5;
        strike(s, s.dragon || (s.chess && s.boss) ? 14 : 7, "curse");
      }
      if (s.hp > 0) cursed.push({ at: s.root.position, size: s.dragon ? 3 : s.size });
    }
    showCurses(dt, cursed);
  };
  const cineEnd = () => [CINE, FALL.end, RIFT.end, DAWN.end][who]!;
  let dawned = false;
  /** Sayap Fajar: a big heal for everyone standing, and one fallen character wakes with a little health. */
  const dawn = () => {
    dawned = true;
    light.bloom();
    sfx.dawn();
    const fallen = [1, 2, 3].map((k) => (who + k) % 4).find((i) => hp[i]! <= 0);
    for (const i of ALL) if (hp[i]! > 0) hp[i] = Math.min(100, hp[i]! + DAWN.heal);
    if (fallen !== undefined) {
      hp[fallen] = DAWN.rise;
      frozen[fallen] = out[fallen] = 0;
    }
    mid.set(pos.x, pos.y + 1.6, pos.z);
    burstOf(mid, 80, "#ffd34d", 6, 1.8, -1);
    burstOf(mid, 40, "#fffbe6", 4, 1.4, -2);
    ring(9, pos, "#ffd34d");
    ring(5, pos, "#fffbe6");
    say(fallen === undefined ? "Semua karakter dipulihkan." : `Semua dipulihkan. ${NAMES[fallen]} bangkit lagi!`, 3.5);
  };
  const startUltimate = () => {
    energy[who] = 0;
    burstCd[who] = BURST_CD;
    cine = 0;
    attack = null;
    queued = false;
    armed = 5;
    vel.set(0, 0, 0);
    if (who === FAIRY) {
      facing = openSide();
      dawned = false;
      light.begin(pos);
    } else if (who === 2) {
      const mark = markFor(26);
      facing = mark ? Math.atan2(mark.root.position.x - pos.x, mark.root.position.z - pos.z) : yaw + Math.PI;
      rift.begin(pos, facing);
    } else if (who) {
      const mark = markFor(22);
      facing = mark ? Math.atan2(mark.root.position.x - pos.x, mark.root.position.z - pos.z) : yaw + Math.PI;
      moonfall.begin(pos, mark ? mark.root.position : { x: pos.x + Math.sin(facing) * 13, z: pos.z + Math.cos(facing) * 13 }, facing, camera.aspect < 1);
    } else {
      facing = openSide();
      ultimate.begin(pos);
    }
    sfx.charge();
    banner();
    if (hudRoot) hudRoot.dataset.ult = "on";
  };
  const releaseUltimate = () => {
    cine = -1;
    cast = who ? 0 : 0.7;
    act = "call";
    guard = 1.2;
    if (!who) ultimate.cine(1);
    light.cine(-1);
    if (hudRoot) delete hudRoot.dataset.ult;
    if (who) return;
    const targets = reach(13, 8).sort((a, b) => Number(b.boss) - Number(a.boss) || flatDist(a) - flatDist(b));
    // with nobody around, rain where the player is looking
    const last = targets[0]?.root.position ?? { x: pos.x - Math.sin(yaw) * 6, z: pos.z - Math.cos(yaw) * 6 };
    const spots = Array.from({ length: 12 }, (_, i) => {
      const o = targets.length ? targets[i % targets.length]!.root.position : last;
      const a = Math.random() * 6.283;
      const d = Math.random() * (targets.length ? 1.4 : 4.5);
      return { x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d };
    });
    ultimate.rain(spots, last, yaw);
  };
  const stepCine = (dt: number) => {
    cine += dt;
    const t = cine / cineEnd();
    if (t >= 1) return releaseUltimate();
    if (who === FAIRY) {
      light.cine(cine);
      if (!dawned && cine >= DAWN.bloom) dawn();
      const a = Math.random() * 6.283;
      const r = 0.5 + Math.random() * 2.4;
      return burstOf(mid.set(pos.x + Math.sin(a) * r, pos.y + 0.1, pos.z + Math.cos(a) * r), 1, Math.random() < 0.5 ? "#ffd34d" : "#fffbe6", 0.8, 0.6, -6);
    }
    if (who === 2) return rift.cine(cine);
    const nock = party[1]!.model.getObjectByName("Arrow");
    if (who) return moonfall.cine(cine, camera, nock ? nock.localToWorld(mid.set(0.02, -0.34, 0)) : mid.copy(pos).setY(pos.y + 1.8));
    ultimate.cine(t);
    const a = Math.random() * 6.283;
    const r = 0.8 + Math.random() * 1.4;
    burstOf(mid.set(pos.x + Math.sin(a) * r, pos.y + 0.1, pos.z + Math.cos(a) * r), 1, Math.random() < 0.5 ? "#ffc23d" : "#ff5a1f", 1, 0.55, -9);
    if (!calm && t > LEAP.coil + 0.03 && t < LEAP.coil + 0.08) shake = 0.16;
    if (t >= LEAP.hit && t - dt / CINE < LEAP.hit) {
      sfx.boom(false);
      ring(5, pos, "#ffb52e");
      burstOf(mid.copy(pos).setY(pos.y + 0.2), 34, "#ff8a1f", 6, 1.8, 6);
      if (!calm) shake = 0.3;
    }
  };

  const nearestUse = (): { item: Item } | "cook" | null => {
    for (const it of items) if (it.node.visible && it.node.position.distanceTo(pos) < 2.6 && !sealed(it.name)) return { item: it.name };
    if (!chapter && found.length === ITEMS.length && Math.hypot(pos.x - PLACES.camp[0], pos.z - PLACES.camp[1]) < 3.6) return "cook";
    return null;
  };

  const swap = (to: number) => {
    if (to === who || swapCd > 0) return;
    if (!party[to]!.here) return say(`${NAMES[to]} masih dimuat.`, 1.5);
    if (to === FAIRY && aid > 0) return say(`Pelita sedang menjaga, kembali dalam ${Math.ceil(aid)} detik.`, 1.5);
    if (hp[to]! <= 0) return say(`${NAMES[to]} pingsan. Pulihkan di dapur.`, 2);
    if (frozen[to]! > 0) return say(`${NAMES[to]} masih beku.`, 1.5);
    if (out[to]! > 0) return say(`${NAMES[to]} kembali dalam ${Math.ceil(out[to]!)} detik.`, 1.5);
    switchTo(to);
  };
  const switchTo = (to: number) => {
    laser = -1;
    ray.hide();
    party[who]!.model.visible = false;
    who = to;
    if (who === FAIRY) aid = 0;
    swapCd = 0.4;
    attack = null;
    queued = false;
    combo = 0;
    cast = 0;
    sfx.swap();
    burstOf(mid.set(pos.x, pos.y + 0.9, pos.z), 22, ["#ffb52e", "#9fd0ff", "#9a4dff", "#ffe08a"][to]!, 2.6, 1.1, 1);
  };

  /** Peri Penjaga: she stays on the field while the next character takes over. */
  const startAid = () => {
    const next = ready();
    if (next < 0) return say("Tidak ada karakter lain yang siap maju.", 2);
    skillCd[FAIRY] = SKILL_CD[FAIRY]!;
    aidAt.copy(pos).setY(pos.y + HOVER);
    ring(3, pos, "#ffd34d");
    switchTo(next);
    aid = AID.time;
    aidTick = 1;
    say(`Pelita menjaga ${NAMES[next]} selama ${AID.time} detik.`, 2.5);
  };
  const stepAid = (dt: number) => {
    if (aid <= 0) return;
    // time keeps running while she is frozen, so ice costs her heals
    const iced = frozen[FAIRY]! > 0;
    aid -= dt;
    aidTick -= dt;
    if (!iced) {
      v3.set(pos.x - Math.cos(yaw) * 1.15, pos.y + 0.55, pos.z + Math.sin(yaw) * 1.15);
      v3.y = Math.max(v3.y, Math.max(world.height(v3.x, v3.z), 0) + 0.3);
      aidAt.lerp(v3, 1 - Math.exp(-dt * 6));
      if (Math.random() < dt * 14) burstOf(mid.copy(aidAt).setY(aidAt.y + 0.5 + Math.random()), 1, "#ffe08a", 0.5, 0.6, 1);
    }
    if (aidTick <= 1e-6) {
      aidTick += 1;
      if (!iced && hp[who]! > 0) {
        mid.set(pos.x, pos.y + 1.7, pos.z);
        if (hp[who]! < 100) {
          const gain = Math.min(AID.heal, 100 - hp[who]!);
          hp[who]! += gain;
          floating(mid, `+${Math.ceil(gain)}`, "#8dff9a");
        } else {
          if (shield[who]! < AID.maxShield) floating(mid, "Perisai", "#ffe08a");
          shield[who] = Math.min(AID.maxShield, shield[who]! + AID.shield);
          shieldFor[who] = AID.shieldFor;
        }
        ring(1.5, pos, "#ffd34d");
        for (let i = 1; i < 7; i++) burstOf(mid.set(pos.x, pos.y + 1, pos.z).lerp(aidAt, i / 7), 1, "#fff0a8", 0.4, 0.8, -1);
        sfx.heal();
      }
    }
    if (aid <= 0) {
      aid = 0;
      burstOf(mid.copy(aidAt).setY(aidAt.y + 0.8), 24, "#ffe08a", 2.4, 1, 0);
    }
  };

  const press = (action: Action) => {
    if (paused || won || cine >= 0 || story.on) return;
    if (action === "hero1" || action === "hero2" || action === "hero3" || action === "hero4") return laser >= 0 && frozen[who]! <= 0 ? undefined : swap(Number(action.slice(4)) - 1);
    if (laser >= 0 || frozen[who]! > 0 || stun > 0) return;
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
    } else if (action === "skill" && free && skillCd[who]! <= 0) {
      if (who === FAIRY) return startAid();
      skillCd[who] = SKILL_CD[who]!;
      if (who === 2) {
        rage = RAGE.time;
        cast = 0.5;
        act = "rage";
        attack = null;
        sfx.dark();
        ring(3.4, pos, "#5a1cc4", true);
        for (let i = 0; i < 20; i++) burstOf(mid.set(pos.x + Math.sin(i * 0.314) * 1.1, pos.y + 0.2, pos.z + Math.cos(i * 0.314) * 1.1), 2, i % 2 ? "#9a4dff" : "#3a0f78", 1.6, 1.5, -8);
        return say("Murka Kelam: serangan lebih cepat dan mengutuk musuh.", 2.5);
      }
      if (who) {
        attack = null;
        return startLaser();
      }
      cast = 0.5;
      act = "wok";
      attack = null;
      sfx.fire();
      ring(4.6);
      for (let i = 0; i < 26; i++) burstOf(mid.set(pos.x + Math.sin(i * 0.242) * 2.2, pos.y + 0.6, pos.z + Math.cos(i * 0.242) * 2.2), 2, i % 2 ? "#ffb52e" : "#ff5a1f", 2.6, 1.7, -3);
      for (const s of reach(4.6, 3)) strike(s, 38, "fire");
    } else if (action === "burst") {
      if (burstCd[who]! > 0) say(`${ULTS[who]} siap dalam ${Math.ceil(burstCd[who]!)} detik.`, 1.5);
      else if (energy[who]! < 100) say(`Energi ${ULTS[who]} ${Math.floor(energy[who]!)}%. Serang musuh untuk mengisi.`, 2);
      else if (!free) say(`${ULTS[who]} dipakai saat berdiri di darat.`, 2);
      else startUltimate();
    } else if (action === "use") {
      const use = nearestUse();
      if (use === "cook") {
        begin("naga");
      } else if (use) {
        const it = items.find((q) => q.name === use.item)!;
        it.node.visible = false;
        found.push(it.name);
        burstOf(mid.copy(it.node.position).setY(it.node.position.y + 1), 30, "#ffd27a", 3.5, 1.3);
        sfx.pick();
        for (const i of ALL) hp[i] = Math.min(100, hp[i]! + 25);
        // both the scene at the pot and the fight after it need the dragon
        if (found.length >= ITEMS.length - 1) void wakeNest();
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
    if (e.code === "Enter" && story.on) return story.skip();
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
    const flies = who === FAIRY;
    const floor = (x: number, z: number) => (flies ? Math.max(world.height(x, z), 0) : world.height(x, z));
    if (flies && move === "swim") move = "ground";
    const held = won || frozen[who]! > 0 || stun > 0;
    if (held) ix = iy = 0;
    const mag = Math.min(len, 1) * (held ? 0 : 1);
    ix *= pace();
    iy *= pace();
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
        } else if (flies && pos.y < 0) move = "ground";
        else if (pos.y < FLOAT_Y) move = "swim";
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
        hp[who] = Math.max(1, hp[who]! - 15);
        revive("Tenaga habis di air. Kembali ke tepi.", shore);
      }
    } else {
      const grounded = move === "ground";
      const speed = move === "glide" ? 8.5 : (sprint && !attack ? 8.4 : 5.2) * (laser >= 0 ? 0.12 : attack || cast > 0 ? (ranged() ? 0.5 : who && rage > 0 ? 0.4 : 0.18) : 1);
      const grip = grounded ? ease : ease * 0.22;
      vel.x += (wish.x * speed - vel.x) * grip;
      vel.z += (wish.y * speed - vel.z) * grip;
      if (!ranged() && attack && attack.t > 0.15 && attack.t < 0.4) {
        vel.x = Math.sin(facing) * 3;
        vel.z = Math.cos(facing) * 3;
      }
      if (mag > 0.1 && !attack && laser < 0) turn(Math.atan2(wish.x, wish.y), move === "glide" ? ease * 0.35 : ease);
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
      const g = floor(pos.x, pos.z);
      const s = world.slope(pos.x, pos.z, grad);
      // the sea is flat to someone flying over it
      const wall = s > STEEP && !(flies && world.height(pos.x, pos.z) < 0);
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
          const low = floor(pos.x, pos.z);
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
        if (vel.y < -9 && !flies) burstOf(pos, 10, "#e8dcc0", 2);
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
      attack.t += (dt * pace()) / (who < 2 ? 0.46 : flies ? 0.5 : rage > 0 ? 0.28 : 0.54);
      if (!attack.hit && attack.t > 0.3) {
        attack.hit = true;
        const strong = attack.step === 2;
        if (who === 1) loose(strong);
        else if (flies) cantrip(strong);
        slash.visible = !ranged();
        slash.scale.setScalar(who ? 1.4 : 1);
        // light adds up, darkness covers
        slash.material.blending = who ? THREE.NormalBlending : THREE.AdditiveBlending;
        if (who) {
          slash.material.uniforms.uInk!.value.setRGB(0.05, 0, 0.16);
          slash.material.uniforms.uTip!.value.setRGB(0.42, 0.1, 1);
        } else {
          slash.material.uniforms.uInk!.value.setRGB(0.35, 0.7, 1);
          slash.material.uniforms.uTip!.value.setRGB(1, 1, 1);
        }
        slash.material.uniforms.uT!.value = 0;
        slash.position.set(pos.x, pos.y + 0.95, pos.z);
        slash.rotation.set(0, 0, 0);
        slash.rotation.order = "YXZ";
        slash.rotation.y = facing;
        // the ring is drawn from its +X side round; turn it so the light runs with the blade
        if (strong) slash.rotation.set(0.1, facing + Math.PI / 2, 0.75);
        else slash.rotation.set(Math.PI / 2 + (attack.step ? 0.2 : -0.2), facing, 0);
        if (attack.step === 1) slash.scale.x *= -1;
        for (const s of ranged() ? [] : reach((strong ? 2.6 : 2.2) * (who ? 1.35 : 1), 2.4)) {
          const a = Math.atan2(s.root.position.x - pos.x, s.root.position.z - pos.z) - facing;
          if (Math.cos(a) > -0.1) {
            if (who) strike(s, strong ? 32 : 19, "dark");
            else strike(s, strong ? 26 : 15, "blade");
            if (who && rage > 0) s.curse = RAGE.curse;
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

  const open = () => safe <= 0 && guard <= 0 && cine < 0 && !won;
  const halt = () => {
    attack = null;
    queued = false;
    laser = -1;
    ray.hide();
  };
  const skills = createSkills(scene, world, {
    hit: (amount) => {
      if (!open()) return false;
      const target = who;
      hurt(amount);
      return who === target && hp[who]! > 0;
    },
    knock: (x, z, power) => {
      vel.set(x * power, 7, z * power);
      move = "air";
      halt();
      stun = 0.4;
    },
    poison: () => {
      // standing in the roots keeps it going without skipping bites
      if (guard <= 0 && !won && poison[who]! <= 3) poison[who] = 4;
    },
    burn: () => void (burn[who] = 3),
    stun: (seconds) => {
      stun = Math.max(stun, seconds);
      vel.x = vel.z = 0;
      halt();
    },
    spark: burstOf,
    ring: (to, at, color) => ring(to, at, color),
    shake: (amount) => {
      if (!calm) shake = Math.max(shake, amount);
    },
    sound: (name) => (name === "boom" ? sfx.boom(false) : sfx[name]()),
  });

  const stepSlimes = (dt: number) => {
    skills.step(dt, pos);
    for (const s of slimes) {
      if (s.dragon || s.chess) continue;
      if (s.hp <= 0) {
        if (s.fuse > 0) {
          // swells and flickers, then bursts
          s.fuse -= dt;
          const k = 1 - s.fuse / SLIME.fuse;
          s.bar.visible = false;
          s.body.scale.setScalar(s.size * (1 + k * 0.7 + Math.sin(k * k * 60) * 0.08));
          if (Math.random() < dt * 50) burstOf(mid.copy(s.root.position).setY(s.root.position.y + 0.6), 1, "#ffd23d", 2, 1, -3);
          if (s.fuse <= 0) {
            s.root.visible = false;
            skills.burst(s, pos);
          }
          continue;
        }
        if ((s.back -= dt) <= 0 && Math.hypot(s.home.x - pos.x, s.home.y - pos.z) > 25) {
          s.hp = s.max;
          s.spent = false;
          s.provoked = 0;
          s.root.visible = true;
          s.root.position.set(s.home.x, world.height(s.home.x, s.home.y), s.home.y);
        }
        continue;
      }
      const p = s.root.position;
      const toX = pos.x - p.x;
      const toZ = pos.z - p.z;
      const d = Math.hypot(toX, toZ);
      if (d > 60) {
        if (s.skill) skills.stop(s);
        continue;
      }
      s.cd -= dt;
      s.provoked -= dt;
      const strayed = Math.hypot(p.x - s.home.x, p.z - s.home.y);
      const within = !won && Math.abs(pos.y - p.y) < 4 && move !== "climb";
      const angry = within && (s.provoked > 0 ? d < 34 : d < (s.boss ? 9 : 11) && strayed < (s.boss ? 7 : 16));
      s.flash -= dt;
      if (s.shell) {
        s.shell.visible = s.armor > 0;
        s.shell.rotation.y += dt * 1.5;
      }
      if (s.skill) {
        skills.act(s, dt, pos);
        showBar(s);
        continue;
      }
      if (!angry && strayed > 10 && d > 30) p.set(s.home.x, world.height(s.home.x, s.home.y), s.home.y);
      if (s.hop < 0) {
        s.wait -= dt;
        if (s.wait <= 0 && angry && skills.choose(s, pos)) continue;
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
      showBar(s);
    }
  };
  const showBar = (s: Slime) => {
    s.bar.visible = (s.hp < s.max || s.armor > 0) && !s.boss && !s.hidden;
    s.bar.position.y = s.size * 1.15 + 0.12;
    s.bar.quaternion.copy(camera.quaternion);
    s.fill.scale.x = Math.max(0.001, s.hp / s.max);
    s.plate.visible = s.armor > 0;
    s.plate.scale.x = Math.max(0.001, s.armor / (s.max * SLIME.armor));
  };

  // ---- the ice dragon; slimes and dragon share one list so every weapon can hit both
  const dragonHooks: DragonHooks = {
    hurt,
    freeze: (seconds, everyone, amount) => {
      if (guard > 0 || cine >= 0 || won) return;
      // while she guards someone the fairy takes no damage, but ice still holds her
      for (const i of everyone ? ALL : aid > 0 ? [who, FAIRY] : [who]) {
        if (hp[i]! <= 0) continue;
        if (i !== FAIRY || aid <= 0) wound(i, amount);
        hp[i] = Math.max(0, hp[i]!);
        if (hp[i]! > 0) frozen[i] = seconds;
      }
      attack = null;
      queued = false;
      laser = -1;
      ray.hide();
      vel.set(0, 0, 0);
      if (move === "climb" || move === "glide") move = "air";
      guard = 1;
      sfx.ice();
      if (hp[who]! <= 0) return faint();
      say(everyone ? "Semua karakter beku!" : `${NAMES[who]} beku. Ganti karakter!`, 2.5);
    },
    chill: () => {
      // cold holds the fairy too, like the freezing does
      if (guard > 0 || won) return;
      slow[who] = Math.min(CHILL.most, slow[who]! + 1);
      slowFor[who] = CHILL.time;
      floating(mid.set(pos.x, pos.y + 1.8, pos.z), `Lambat ${Math.round(slow[who]! * CHILL.each * 100)}%`, "#bfeaff");
      sfx.ice();
    },
    allies: () => slimes.filter((s) => s.summoned && s.hp > 0).length,
    summon: () => {
      const kinds = Object.keys(LOOKS) as SlimeKind[];
      const big = Math.random() < BIG_CHANCE;
      for (let i = 0; i < 3; i++) {
        const kind = kinds[Math.floor(Math.random() * kinds.length)]!;
        const size = big && i === 0 ? 1.9 : 1;
        // fallen ones are used again
        const s = slimes.find((q) => q.summoned && !q.small && q.kind === kind && q.size === size && q.hp <= 0 && q.fuse <= 0 && q.brood.every((b) => b.hp <= 0)) ?? spawn(kind, null, ARENA.x, ARENA.z, size, undefined, true);
        const a = Math.atan2(pos.x - ARENA.x, pos.z - ARENA.z) + (i - 1) * 1.5;
        const x = ARENA.x + Math.sin(a) * 9;
        const z = ARENA.z + Math.cos(a) * 9;
        s.root.position.set(x, world.height(x, z), z);
        s.home.set(x, z);
        s.root.visible = true;
        s.hp = s.max;
        s.armor = s.curse = 0;
        s.spent = false;
        s.hop = -1;
        s.wait = 0.8 + i * 0.3;
        s.cd = 1.5 + i;
        s.provoked = 60;
        burstOf(mid.copy(s.root.position).setY(s.root.position.y + 0.5), 26, "#bfeaff", 4, 1.5);
        ring(2.2 * size, s.root.position, "#9fd8ff");
      }
      say(big ? "Naga Es memanggil 3 slime, satu di antaranya besar!" : "Naga Es memanggil 3 slime!", 3);
    },
    cue: () => {
      const el = document.createElement("div");
      el.textContent = "LOMPAT!";
      el.style.cssText = "position:absolute;left:0;right:0;top:34%;text-align:center;color:#ffffff;font-weight:800;font-size:clamp(56px,12vw,132px);line-height:1;text-shadow:0 4px 0 #c2181f,0 0 30px #ff3b3b,0 2px 10px #0b1220";
      refs.numbers.appendChild(el);
      el.animate(calm ? [{ opacity: 1 }, { opacity: 1 }] : [{ transform: "scale(1.5)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.12 }, { transform: "scale(1.06)", opacity: 1, offset: 0.85 }, { transform: "scale(1.1)", opacity: 0 }], { duration: 800, easing: "ease-out" }).onfinish = () => el.remove();
      sfx.pick();
    },
    dodged: () => floating(mid.set(pos.x, pos.y + 1.8, pos.z), "Terhindar!", "#b6ffcf"),
    fling: (x, z) => {
      if (guard > 0 || won) return;
      vel.set(x * 23, 9.5, z * 23);
      move = "air";
      attack = null;
      stun = 0.7;
    },
    eject: () => {
      if (guard > 0 || won || hp[who]! <= 0) return;
      const next = ready();
      if (next < 0) return;
      const gone = who;
      out[gone] = OUT;
      switchTo(next);
      safe = 1;
      say(`${NAMES[gone]} terpental keluar. ${NAMES[next]} maju!`, 2.5);
    },
    shake: (amount) => {
      if (!calm) shake = Math.max(shake, amount);
    },
    spark: burstOf,
    sound: (name) => (name === "boom" ? sfx.boom(true) : sfx[name]()),
    say,
  };
  let dragon: ReturnType<typeof createDragon> | null = null;
  // stands in until the model is here
  const nest = new THREE.Group();
  nest.visible = false;
  nest.position.set(ARENA.x, world.height(ARENA.x, ARENA.z), ARENA.z);
  slimes.push({ root: nest, body: nest, bar: new THREE.Group(), fill: new THREE.Group(), plate: new THREE.Group(), shell: null, home: new THREE.Vector2(ARENA.x, ARENA.z), size: 6, hp: DRAGON_HP, max: DRAGON_HP, armor: 0, kind: null, guards: null, boss: true, dragon: true, chess: false, brood: [], small: false, summoned: false, spent: false, hidden: false, skill: null, cd: 0, provoked: 0, fuse: 0, curse: 0, bite: 0, hop: -1, wait: 0, dir: new THREE.Vector2(), push: new THREE.Vector2(), bit: false, flash: 0, back: 0 });
  const foe = slimes.at(-1)!;
  // nobody can aim at what is not there yet
  foe.hidden = true;
  const isles: Record<Isle, { up: number; dressing: THREE.Object3D | null; solids: Solid[]; stands: boolean }> = {
    naga: { up: 0, dressing: null, solids: [], stands: false },
    ratu: { up: 0, dressing: null, solids: [], stands: false },
  };
  /** Bring an isle up with everything on it. */
  const raise = (isle: Isle, up: number) => {
    const it = isles[isle];
    if (it.up !== up) world.raise(isle, up);
    it.up = up;
    if (it.dressing) {
      it.dressing.visible = up > 0;
      it.dressing.position.y = (up - 1) * ISLE_RISE[isle];
    }
    if (up === 1 && !it.stands && it.dressing) {
      it.stands = true;
      world.solids.push(...it.solids);
    }
  };
  /** Bosses measure the ground when they are made, so for that moment their isle stands. */
  const settleOn = <T extends { dressing: THREE.Object3D }>(isle: Isle, make: () => T) => {
    const { up } = isles[isle];
    const before = world.solids.length;
    world.raise(isle, 1);
    const made = make();
    world.raise(isle, up);
    isles[isle].solids = world.solids.splice(before);
    isles[isle].dressing = made.dressing;
    return made;
  };
  let gone = false;
  /** Try again a few times; phones lose their connection for a moment all the time. */
  const stream = async (name: string) => {
    for (let wait = 1000; ; wait *= 2) {
      try {
        return await fetchModel(name);
      } catch (error) {
        if (gone || wait > 30_000) throw error;
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  };
  /** Shaders are built before the model shows up, so nothing stalls. */
  const settle = async (o: THREE.Object3D) => {
    if (!gone) await renderer.compileAsync(o, camera, scene);
    if (!gone) scene.add(o);
  };
  let nestling: Promise<void> | null = null;
  /** The dragon loads when the last ingredient is close, and only then. */
  const wakeNest = () =>
    (nestling ??= (async () => {
      const file = await stream("dragon");
      if (gone) return;
      const stage = new THREE.Group();
      const made = settleOn("naga", () => createDragon(stage, file, world, dragonHooks));
      made.root.visible = isles.naga.up === 1;
      await settle(stage);
      raise("naga", isles.naga.up);
      foe.root = foe.body = made.root as THREE.Group;
      dragon = made;
    })().catch(() => void (nestling = null)));
  const callParty = async () => {
    for (const [i, name] of [[1, "archer"], [FAIRY, "fairy"], [2, "knight"]] as const) {
      const file = await stream(name);
      if (gone) return;
      const member = enlist(file, i);
      file.visible = false;
      await settle(file);
      party[i] = member;
    }
  };
  /** Slimes the dragon called melt away with it. */
  const dismiss = () => {
    for (const s of slimes) {
      if (!s.summoned) continue;
      if (s.hp > 0) burstOf(mid.copy(s.root.position).setY(s.root.position.y + 0.5), 14, "#bfeaff", 3, 1.2);
      skills.stop(s);
      s.hp = s.fuse = s.armor = 0;
      s.back = Infinity;
      s.root.visible = false;
    }
  };
  const calmDragon = () => {
    dismiss();
    foe.hp = foe.max;
    foe.armor = foe.curse = 0;
    dragon?.reset();
  };
  const stepDragon = (dt: number) => {
    if (!chapter) return;
    if (!dragon) return void wakeNest();
    const before = safe;
    dragon.step(dt, pos, pos.y - Math.max(world.height(pos.x, pos.z), 0), won > 0 || frozen[who]! > 1.2, foe.hp / foe.max);
    // asleep it cannot be shot from outside the ring
    foe.hidden = !dragon.awake;
    dragon.confine(pos, dt, camera.position);
    if (safe > before) shake = Math.max(shake, 0.2);
  };

  // ---- the chess queen and her court
  const chessHooks: ChessHooks = {
    enlist: (root, size, max, royal, tall) => {
      const { bar, fill, armor: plate } = makeBar();
      bar.position.y = tall;
      root.add(bar);
      const made: Slime = { ...foe, root, body: root, bar, fill, plate, home: new THREE.Vector2(BOARD.x, BOARD.z), size, hp: 0, max, armor: 0, boss: royal, dragon: false, chess: true, brood: [], hidden: true, dir: new THREE.Vector2(), push: new THREE.Vector2(), back: Infinity };
      slimes.push(made);
      return made;
    },
    toss: (x, z, up, amount, first) => {
      if (guard > 0 || cine >= 0 || won || (first && safe > 0)) return false;
      const thrown = who;
      safe = 0;
      hurt(amount);
      // whoever steps in for a fallen character starts on their feet
      if (who !== thrown || !chess?.awake) return false;
      safe = 0;
      vel.set(x * 21, up, z * 21);
      move = "air";
      attack = null;
      queued = false;
      laser = -1;
      ray.hide();
      stun = 0.7;
      return true;
    },
    landed: () => {
      stun = Math.min(stun, 0.15);
      safe = 1.1;
    },
    crush: () => {
      if (guard > 0 || cine >= 0 || won) return;
      shield.fill(0);
      for (const i of ALL) hp[i] = Math.min(hp[i]!, i === who ? 10 : 50);
      sfx.hurt();
      floating(mid.set(pos.x, pos.y + 1.8, pos.z), "Tersisa 10%", "#ff8a7a");
      attack = null;
      vel.set(0, 6, 0);
      move = "air";
      stun = 0.8;
      safe = 1.6;
      say("Terkena lompatan Raja! Aktif tersisa 10%, lainnya 50%.", 3);
    },
    cue: dragonHooks.cue,
    dodged: dragonHooks.dodged,
    won: () => {
      hp.fill(100);
      energy.fill(100);
      frozen.fill(0);
      out.fill(0);
      if (chapter === 2) nextScene = 5;
      say("Skakmat! Raja dan Ratu kalah. Semua karakter pulih dan ultinya penuh.", 6);
    },
    shake: dragonHooks.shake,
    spark: burstOf,
    ring: (to, at, color) => ring(to, at, color),
    note: floating,
    sound: (name) => (name === "boom" ? sfx.boom(true) : sfx[name]()),
    say,
  };
  let chess: ReturnType<typeof createChess> | null = null;
  let gathering: Promise<void> | null = null;
  /** The court loads while the dragon is fought. */
  const wakeCourt = () =>
    (gathering ??= (async () => {
      const file = await stream("chess");
      if (gone) return;
      const stage = new THREE.Group();
      const made = settleOn("ratu", () => createChess(stage, file, world, chessHooks));
      made.queen.root.visible = isles.ratu.up === 1;
      await settle(stage);
      chess = made;
      raise("ratu", isles.ratu.up);
    })().catch(() => void (gathering = null)));
  const stepChess = (dt: number) => {
    if (!chapter) return;
    if (!chess) return void wakeCourt();
    if (chapter < 2) return;
    chess.step(dt, pos, vel, pos.y - Math.max(world.height(pos.x, pos.z), 0), won > 0);
    chess.confine(pos);
    for (const s of slimes) {
      if (!s.chess || s.boss) continue;
      s.bar.visible = s.hp > 0 && s.hp < s.max && !s.hidden;
      s.bar.quaternion.copy(camera.quaternion);
      s.fill.scale.x = Math.max(0.001, s.hp / s.max);
      s.plate.visible = false;
    }
  };

  // ---- the story
  const story = createStory({
    scene,
    world,
    calm,
    party: () => party,
    camp,
    items,
    dragon: () => {
      if (!dragon) void wakeNest();
      return dragon;
    },
    chess: () => {
      if (!chess) void wakeCourt();
      return chess;
    },
    raise,
    caption: onScene,
    done: (name) => endScene(name),
    spark: burstOf,
    ring: (to, at, color) => ring(to, at, color),
    shake: (amount) => {
      if (!calm) shake = Math.max(shake, amount);
    },
    sound: sfx,
  });
  /** Hand the stage to a scene: whatever the fight left hanging in the air ends here. */
  const begin = (name: SceneName) => {
    nextScene = -1;
    halt();
    skills.clear();
    aid = rage = cast = stun = toastFor = 0;
    toast = "";
    for (const state of [frozen, out, poison, burn, slow, shield]) state.fill(0);
    refs.numbers.replaceChildren();
    story.play(name);
  };
  const endScene = (name: SceneName) => {
    chapter = name === "jatuh" ? 0 : name === "naga" ? 1 : name === "ratu" ? 2 : 3;
    const pot = world.solids.indexOf(potSolid);
    if (camp.visible && pot < 0) world.solids.push(potSolid);
    else if (!camp.visible && pot >= 0) world.solids.splice(pot, 1);
    if (name === "jatuh") for (const it of items) it.light.visible = true;
    pos.set(hearth.x + 0.5, 0, hearth.z + 6);
    pos.y = world.height(pos.x, pos.z);
    shore.copy(pos);
    vel.set(0, 0, 0);
    move = "ground";
    hp.fill(100);
    stamina = 100;
    tired = false;
    safe = guard = shake = 0;
    // look at where the next part leads
    const next = name === "naga" ? ARENA : name === "ratu" ? BOARD : { x: 0, z: 0 };
    facing = Math.atan2(next.x - pos.x, next.z - pos.z);
    yaw = facing + Math.PI;
    pitch = 0.24;
    camDist = zoom;
    aim.set(0, 0, 0);
    faced = facing;
    if (name === "naga") say("Pulau es muncul di barat laut. Kalahkan Naga Es!", 5);
    if (name === "ratu") say("Papan catur muncul di tenggara. Kalahkan Ratu Catur!", 5);
    if (name !== "tamat") return;
    won = Math.max(1, Math.round(played));
    cast = 1;
    act = "cheer";
  };

  const m4 = new THREE.Matrix4();
  const q0 = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  const stepEffects = (dt: number) => {
    // nothing in the air: nothing to move, upload or draw
    const lively = bits.some((b) => b.life > 0);
    if (lively) sparks.instanceMatrix.needsUpdate = true;
    sparks.visible = lively;
    for (let i = 0; lively && i < SPARKS; i++) {
      const b = bits[i]!;
      if (b.life > 0) {
        b.life -= dt;
        b.v.y -= b.fall * dt;
        b.p.addScaledVector(b.v, dt);
      }
      sparks.setMatrixAt(i, m4.compose(b.p, q0, v3.setScalar(b.life > 0 ? (b.size * b.life) / b.span : 0)));
    }
    for (const r of rings) {
      r.t += dt / 0.55;
      r.mesh.visible = r.t < 1;
      r.mesh.scale.setScalar(0.5 + r.to * (1 - (1 - Math.min(r.t, 1)) ** 3));
      r.mesh.material.opacity = Math.max(0, 1 - r.t);
    }
    const u = slash.material.uniforms.uT!;
    u.value += dt / 0.24;
    if (u.value >= 1) slash.visible = false;
    for (const it of items) {
      it.model.rotation.y += dt * 1.2;
      it.model.position.y = 1 + Math.sin(time * 2 + it.node.position.x) * 0.12;
      it.light.material.uniforms.uColor!.value.set(sealed(it.name) ? "#ff5a4d" : "#ffd27a");
    }
    if (!won && Math.random() < dt * 8 && (story.on ? story.focus : pos).distanceTo(hearth) < 40) burstOf(mid.copy(hearth).setY(hearth.y + 0.5), 1, "#ff9a3c", 0.8, 0.7, -3);
  };

  const eyeAt = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const look3 = new THREE.Vector3();
  let shoulder = 0;
  /** Looks up while the dragon calls the glacier. */
  let gaze = 0;
  const placeCamera = (dt: number) => {
    yaw += (Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight"))) * dt * 2.2;
    pitch = THREE.MathUtils.clamp(pitch + (Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"))) * dt * 1.5, -0.55, 1.3);
    if (won) yaw += dt * 0.25;
    const lift = move === "swim" ? 1.3 : 1.35;
    if (aim.lengthSq() === 0) aim.set(pos.x, pos.y + lift, pos.z);
    aim.x = pos.x;
    aim.z = pos.z;
    aim.y += (pos.y + lift - aim.y) * (1 - Math.exp(-dt * 14));
    // look past the archer's shoulder while the bow is out, so the shot stays in view
    shoulder += (Number(ranged() && armed > 0 && cine < 0) - shoulder) * (1 - Math.exp(-dt * 6));
    const beside = shoulder * (camera.aspect < 1 ? 0.5 : 1);
    aim.x += Math.cos(yaw) * beside;
    aim.z -= Math.sin(yaw) * beside;
    const dir = v3.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let free = move === "glide" ? zoom + 1.8 : ultimate.raining() ? zoom + 3 : dragon?.awake ? zoom + (dragon.flying ? 5 : 2.5) : chess?.awake ? zoom + 3 : zoom;
    for (let d = 0.6; d < free; d += 0.35) {
      const x = aim.x + dir.x * d;
      const z = aim.z + dir.z * d;
      if (Math.max(world.height(x, z), 0) + 0.25 > aim.y + dir.y * d || (dragon?.awake && dragon.blocks(x, aim.y + dir.y * d, z, dir.x, dir.z))) {
        free = Math.max(0.9, d - 0.35);
        break;
      }
    }
    gaze += ((dragon && pos.distanceTo(dragon.root.position) < 60 ? dragon.gaze : (chess?.gaze ?? 0)) - gaze) * (1 - Math.exp(-dt * 2.5));
    camDist = free < camDist ? free : camDist + (free - camDist) * (1 - Math.exp(-dt * 4));
    eyeAt.copy(aim).addScaledVector(dir, camDist);
    if (cine >= 0 && who === FAIRY) {
      if (!light.camera(cine, calm, pos, facing, eyeAt, look3)) look3.copy(aim);
    } else if (cine >= 0 && who === 2) {
      if (!rift.camera(cine, calm, pos, eyeAt, look3)) look3.copy(aim);
    } else if (cine >= 0 && who) {
      if (!moonfall.camera(cine, calm, pos, facing, eyeAt, look3)) look3.copy(aim);
    } else if (cine >= 0 && !calm) {
      // low in front of the hero: push in on the crouch, sweep out and up on the leap
      const t = cine / CINE;
      const leap = THREE.MathUtils.smootherstep(t, LEAP.coil, 0.55);
      const down = THREE.MathUtils.smootherstep(t, LEAP.slam, LEAP.hit);
      const a = facing - 0.65 + t * 0.4 + leap * 0.5 - down * 0.35;
      const d = 2.5 - t * 0.5 + leap * 1.9 - down * 0.9;
      eyeAt.set(pos.x + Math.sin(a) * d, pos.y + 1.05 + leap * 0.1, pos.z + Math.cos(a) * d);
      look3.set(pos.x, pos.y + 1.05 + leap * 0.8 - down * 0.6, pos.z);
    } else look3.copy(aim).setY(aim.y + gaze * 3.1);
    shake = Math.max(0, shake - dt);
    if (shake > 0) eyeAt.add(mid.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake * 0.8));
    eyeAt.y = Math.max(eyeAt.y, Math.max(world.height(eyeAt.x, eyeAt.z), 0) + 0.2);
    camera.position.copy(eyeAt);
    camera.lookAt(look3);
    camera.updateMatrixWorld();
  };

  /** The story chose the picture; only the ground and the shaking have a say in it. */
  const filmScene = (dt: number) => {
    patch.visible = false;
    light.step(dt, pos, 0, null);
    shake = Math.max(0, shake - dt);
    eyeAt.copy(story.eye);
    if (shake > 0) eyeAt.add(mid.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(Math.min(shake, 0.8) * 0.6));
    eyeAt.y = Math.max(eyeAt.y, Math.max(world.height(eyeAt.x, eyeAt.z), 0) + 0.3);
    camera.position.copy(eyeAt);
    camera.lookAt(story.look);
    camera.updateMatrixWorld();
  };

  // ---- interface
  const goal = (): Target => {
    if (chapter === 1) return "naga";
    if (chapter === 2) return "ratu";
    let best: Target = "camp";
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
    if (chapter === 2 && chess?.phase !== "done") dot(BOARD.x, BOARD.z, "#c98bff", 7);
    dot(PLACES.camp[0], PLACES.camp[1], "#2557e6", 7);
    if (chapter === 1 && foe.hp > 0) dot(ARENA.x, ARENA.z, "#38c6ff", 7);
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

  const court = new THREE.Vector3(BOARD.x, 2.6, BOARD.z);
  let hudKey = "";
  let hudWait = 0;
  const showHud = (dt: number) => {
    const target = goal();
    const p = project(mid.set(pos.x, pos.y + 1.2, pos.z));
    refs.stamina.style.opacity = stamina < 99.5 ? "1" : "0";
    refs.stamina.style.transform = `translate(${p.x + 46}px, ${p.y - 34}px)`;
    refs.stamina.style.setProperty("--s", String(stamina));
    refs.stamina.style.setProperty("--c", tired ? "#ff5a4d" : "#ffd23d");

    const spot = target === "camp" ? hearth : target === "naga" ? nest.position : target === "ratu" ? court : items.find((i) => i.name === target)!.node.position;
    const far = Math.hypot(spot.x - pos.x, spot.z - pos.z);
    const at = project(mid.set(spot.x, spot.y + 2.6, spot.z));
    const { x: w, y: h } = size;
    const side = at.front ? at.x : at.x < w / 2 ? w : 0;
    refs.marker.style.opacity = far > (target === "naga" || target === "ratu" ? 24 : 5) && !won && nextScene < 0 ? "1" : "0";
    refs.marker.style.transform = `translate(${THREE.MathUtils.clamp(side, 50, w - 50)}px, ${at.front ? THREE.MathUtils.clamp(at.y, 130, h - 190) : h * 0.4}px) translate(-50%, -100%)`;
    const label = refs.marker.lastElementChild;
    const text = `${Math.round(far)} m`;
    if (label && label.textContent !== text) label.textContent = text;

    if ((hudWait -= dt) > 0) return;
    hudWait = 0.1;
    drawMap();
    const use = nearestUse();
    const boss = dragon?.awake ? foe : slimes.find((s) => s.boss && !s.dragon && !s.chess);
    const hud: Hud = {
      hp: hp.map((h) => Math.ceil(h)),
      frozen: frozen.map((f) => Math.max(0, Math.ceil(f))),
      out: out.map((f) => Math.max(0, Math.ceil(f))),
      poison: poison.map((v) => Math.ceil(v)),
      burn: burn.map((v) => Math.ceil(v)),
      slow: [...slow],
      shield: shield.map((v) => Math.ceil(v)),
      aid: Math.max(0, Math.ceil(aid)),
      who,
      energy: Math.floor(energy[who]!),
      skill: Math.max(0, Math.ceil(skillCd[who]!)),
      burst: Math.max(0, Math.ceil(burstCd[who]!)),
      found: [...found],
      chapter,
      target,
      sealed: (ITEMS as readonly string[]).includes(target) && sealed(target as Item),
      prompt: use === "cook" ? "Masak nasi goreng" : use ? `Ambil ${use.item.toLowerCase()}` : "",
      toast: toastFor > 0 ? toast : "",
      bosses: chess?.awake
        ? chess.bars
        : boss && boss.hp > 0 && (boss.dragon || boss.root.position.distanceTo(pos) < 16)
          ? [{ name: boss.dragon ? "Naga Es" : "Raja Slime", hp: boss.hp / boss.max, shield: Math.max(0, boss.armor / (boss.max / 2)) }]
          : [],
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
    size.set(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 64 : 52;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratioFor(quality, w, h));
    renderer.setSize(w, h, false);
  };
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  resize();

  let last = 0;
  let frames = 0;
  let spent = 0;
  let slow3s = 0;
  const update = (dt: number) => {
    time += dt;
    if (!won) played += dt;
    toastFor -= dt;
    if (cine >= 0) {
      stepCine(dt);
      ultimate.step(dt);
      moonfall.step(dt);
      rift.step(dt);
      arrows.step(dt);
      bolts.step(dt);
      stepEffects(dt);
      return;
    }
    for (const i of ALL) {
      if ((slowFor[i]! -= dt) <= 0) slow[i] = 0;
      if ((shieldFor[i]! -= dt) <= 0) shield[i] = 0;
      skillCd[i]! -= dt;
      burstCd[i]! -= dt;
      frozen[i]! -= dt;
      out[i]! -= dt;
    }
    stun -= dt;
    rage -= dt;
    swapCd -= dt;
    cast -= dt;
    armed -= dt;
    safe -= dt;
    guard -= dt;
    if (Math.hypot(pos.x - PLACES.camp[0], pos.z - PLACES.camp[1]) < 6) for (const i of ALL) hp[i] = Math.min(100, hp[i]! + 12 * dt);
    stepHero(dt);
    stepSlimes(dt);
    stepAilments(dt);
    stepDragon(dt);
    stepChess(dt);
    stepCurses(dt);
    if (nextScene > 0 && (nextScene -= dt) <= 0) return begin(chapter === 1 ? "ratu" : "tamat");
    if (who === 2 && Math.random() < dt * (rage > 0 ? 46 : 20)) burstOf(mid.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + 0.2 + Math.random() * 1.4, pos.z + (Math.random() - 0.5) * 0.5), 1, Math.random() < 0.6 ? "#7a2cff" : "#2a0b52", 0.7, rage > 0 ? 1.1 : 0.8, -4);
    stepAid(dt);
    stepLaser(dt);
    arrows.step(dt);
    bolts.step(dt);
    ultimate.step(dt);
    moonfall.step(dt);
    rift.step(dt);
    stepEffects(dt);
  };
  /** The fall from the sky plays once, when the player first presses start. */
  let started = false;
  let faced = 0;
  const pose = (dt: number) => {
    const speed = Math.hypot(vel.x, vel.z);
    const { model: hero, animate } = party[who]!;
    const iced = frozen[who]! > 0;
    dragon?.effects(dt, pos, iced, foe.armor / (foe.max / 2));
    chess?.effects(dt);
    animate(iced ? 0 : dt, time, { move, speed, vy: vel.y, climb: climbSpeed, attack, cast: Math.max(cast, won ? 1 : 0), act: won ? "cheer" : act, armed: armed > 0, ult: cine < 0 ? -1 : cine / cineEnd(), aim: laser >= 0, rage: rage > 0 });
    let lean = 0;
    hero.position.copy(pos);
    if (move === "climb") {
      const s = world.slope(pos.x, pos.z, grad);
      lean = Math.PI / 2 - Math.atan(s);
      hero.position.x -= Math.sin(facing) * 0.32;
      hero.position.z -= Math.cos(facing) * 0.32;
    } else if (move === "swim") {
      lean = 0.5 + Math.min(speed / 3.3, 1) * 0.75;
      hero.position.y += lean * 0.5 + 0.06;
    } else if (move === "glide") lean = 0.35;
    if (who === FAIRY) {
      lean *= 0.3;
      hero.position.y += HOVER + Math.sin(time * 2.4) * 0.06;
    }
    hero.rotation.y = facing;
    if (cine >= 0 && who === 0) {
      const t = cine / CINE;
      const leap = THREE.MathUtils.smootherstep(t, LEAP.coil, LEAP.high);
      const fall = THREE.MathUtils.clamp((t - LEAP.slam) / (LEAP.hit - LEAP.slam), 0, 1) ** 2;
      hero.position.y += leap * (1 - fall) * (0.95 + Math.sin(time * 5) * 0.03);
      if (!calm) hero.rotation.y += leap * Math.PI * 2;
    }
    if (cine >= 0 && who === FAIRY && !calm) {
      hero.position.y += soar(cine);
      hero.rotation.y += twirl(cine);
    }
    if (cast > 0 && act === "wok" && !calm) hero.rotation.y -= THREE.MathUtils.smootherstep(1 - cast / 0.5, 0, 0.9) * Math.PI * 2;
    // leans into turns like a runner, more so under the glider
    const swerve = dt > 0 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(facing - faced), Math.cos(facing - faced)) / dt, -7, 7) : 0;
    faced = facing;
    const bank = cine < 0 && (move === "ground" || move === "glide") ? -swerve * Math.min(speed, 8) * (move === "glide" ? 0.014 : 0.0055) : 0;
    hero.rotation.z += (bank - hero.rotation.z) * (1 - Math.exp(-dt * 8));
    hero.rotation.x += (lean - hero.rotation.x) * (1 - Math.exp(-dt * 10));
    hero.visible = cine >= 0 || safe <= 0 || safe > 1.2 || Math.floor(time * 16) % 3 > 0;

    const guarding = aid > 0 && cine < 0;
    const iceBound = guarding && frozen[FAIRY]! > 0;
    if (who !== FAIRY) {
      const { model: fairy, animate: flutter } = party[FAIRY]!;
      fairy.visible = guarding;
      if (guarding) {
        fairy.position.copy(aidAt);
        if (!iceBound) fairy.position.y += Math.sin(time * 2.4) * 0.06;
        fairy.rotation.set(0, facing, 0);
        // staff lifts with every heal
        flutter(iceBound ? 0 : dt, time, { move: "ground", speed: speed * 0.6, vy: 0, climb: 0, attack: null, cast: aidTick > 0.65 ? 1 : 0, act: "cheer", armed: true, ult: -1, aim: false, rage: false });
      }
    }
    const floor = world.height(pos.x, pos.z);
    patch.visible = !sun.castShadow && hero.visible && floor > 0;
    patch.position.set(pos.x, floor + 0.05, pos.z);
    patch.scale.setScalar(Math.max(0.4, 1 - (pos.y - floor) * 0.08));
    light.step(dt, pos, cine < 0 ? shield[who]! : 0, iceBound ? aidAt : null);
  };
  const profile = profiling() ? createProfile(renderer, host) : null;
  const frame = (now: number) => {
    profile?.begin();
    const raw = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (story.on) {
      if (!paused) {
        time += raw;
        story.step(raw);
        stepEffects(raw);
      }
    } else if (paused) {
      time += raw;
      yaw += raw * 0.05;
      stepEffects(raw);
    } else {
      // small fixed-size bites keep collisions stable on slow frames
      const bites = Math.ceil(raw / 0.0335) || 1;
      for (let i = 0; i < bites && !story.on; i++) update(raw / bites);
      frames++;
      spent += raw;
      if (spent > 3) {
        const next = lighter(quality);
        // the lightest tier gives up the shadows, so only a truly struggling device gets it
        slow3s = frames / spent < (next === "super" ? 30 : 42) ? slow3s + 1 : 0;
        // twice in a row: a single stall says nothing about the device
        if (slow3s > 1 && next) {
          slow3s = 0;
          onAdvice(next);
          if (auto) {
            setQuality(next);
            resize();
          }
        }
        frames = spent = 0;
      }
    }
    const staged = story.on;
    if (staged) filmScene(paused ? 0 : raw);
    else {
      pose(raw);
      placeCamera(raw);
    }
    const wide = who === 1 && cine > FALL.wide;
    const focus = staged ? story.focus : wide ? moonfall.spot : pos;
    const dark = staged ? story.night : [0, moonfall.night(cine), rift.night(cine), light.dusk(cine)][who]!;
    const mono = rift.mono();
    const filter = mono > 0 ? `grayscale(${mono.toFixed(2)}) contrast(${(1 + mono * 0.55).toFixed(2)})` : "";
    if (renderer.domElement.style.filter !== filter) renderer.domElement.style.filter = filter;
    world.setNight(dark);
    air.intensity = 1.55 - dark * 0.95;
    sun.intensity = 2.5 - dark * 1.5;
    sun.color.lerpColors(sunlight, moonlight, dark);
    world.update(time, focus, camera);
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(SUN, 60);
    // too far to make out: left out of this frame only, so the game logic never sees it
    const { reach } = TIERS[quality];
    const remote = slimes.filter((s) => {
      if (!s.root.visible) return false;
      const { x, y, z } = s.root.position;
      if (s.root.position.distanceTo(camera.position) > (s.dragon || s.chess ? 115 : (40 + s.size * 25) * reach)) return true;
      return !s.dragon && !s.chess && world.occlusion.enabled && world.occlusion.hides(x, y + s.size * 1.4, z, s.size * 0.6);
    });
    for (const s of remote) s.root.visible = false;
    // what is not drawn needs no fresh matrices either
    for (const s of slimes) s.root.matrixWorldAutoUpdate = s.root.visible;
    for (const { model } of party) model.matrixWorldAutoUpdate = model.visible;
    profile?.draw();
    renderer.render(scene, camera);
    profile?.end(quality);
    for (const s of remote) s.root.visible = true;
    showHud(raw);
  };
  const lost = (e: Event) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    onLost();
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  await renderer.compileAsync(scene, camera);
  // draw everything once behind the loading screen; hidden effects would otherwise stall their first use
  const hidden: THREE.Object3D[] = [];
  const culled: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) hidden.push(o);
    if (o.frustumCulled) culled.push(o);
  });
  for (const o of hidden) o.visible = true;
  for (const o of culled) o.frustumCulled = false;
  renderer.render(scene, camera);
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
  renderer.setAnimationLoop(frame);
  const arrived = callParty().catch(() => {});
  if (process.env.NODE_ENV !== "production") {
    // Handles for automated play-throughs in development.
    Object.assign(window, { __game: { pos, slimes, world, renderer, scene, sun, camera, turn: (y: number) => (facing = y), get dragon() { return dragon!; }, get chess() { return chess!; }, story, begin, items,
      /** Everything loaded and both isles up, without the story. */
      load: async () => {
        await Promise.all([arrived, wakeNest(), wakeCourt()]);
        if (story.on) story.skip();
        for (const name of ["naga", "ratu"] as const) {
          story.play(name);
          story.skip();
        }
        camp.visible = true;
        for (const it of items) it.node.visible = it.light.visible = true;
      }, foe, hps: hp, boss: (m: DragonMove) => dragon?.force(m), get: () => ({ move, hp: [...hp], frozen: [...frozen], out: [...out], rage, stun, shield: [...shield], poison: [...poison], burn: [...burn], slow: [...slow], armor: foe.armor, foe: foe.hp, fence: dragon?.fence ?? 0, swing: attack?.t ?? -1, aid, skillCd: [...skillCd], swapCd, stamina, found: [...found], won, energy: energy[who], who, cine, laser, quality, ratio: renderer.getPixelRatio() }), face: (y: number) => (yaw = y), cast: (s: Slime, name: SkillName) => skills.begin(s, name, pos), hit: (s: Slime, n: number) => strike(s, n, "blade"), calm: () => ((safe = guard = 0), poison.fill(0), burn.fill(0), skills.clear()), fill: () => energy.fill(100), cool: () => (skillCd.fill(0), burstCd.fill(0)) } });
  }

  return {
    stick: (x, y) => void stick.set(x, y),
    look,
    press,
    skip: () => story.skip(),
    setPaused: (p) => {
      if (!p && !started) {
        started = true;
        begin("jatuh");
      }
      paused = p;
      keys.clear();
      stick.set(0, 0);
      frames = spent = 0;
    },
    setMuted: sfx.mute,
    setQuality: (to, free) => {
      auto = free;
      slow3s = frames = spent = 0;
      if (to === quality) return;
      setQuality(to);
      resize();
    },
    dispose: () => {
      gone = true;
      profile?.dispose();
      renderer.setAnimationLoop(null);
      if (hudRoot) delete hudRoot.dataset.ult;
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
