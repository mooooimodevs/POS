import * as THREE from "three";
import { kindle, RIFT } from "./dark";
import { fuse } from "./fuse";
import { DAWN, FAIRY } from "./light";
import { coarsen, release } from "./lod";
import { FALL } from "./moon";
import { LEAP } from "./ultimate";
import { polish, toonRamp } from "./world";

export type Move = "ground" | "air" | "glide" | "climb" | "swim";
type Joint = "Hips" | "Torso" | "Head" | "ArmL" | "ArmR" | "ForeL" | "ForeR" | "LegL" | "LegR" | "ShinL" | "ShinR" | "Cape";
type Pose = Partial<Record<Joint, [number, number, number]>>;

const outline = new THREE.MeshBasicMaterial({ color: "#2a1a1c", side: THREE.BackSide });
outline.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normal * 0.0065;");
};

/** Parts that catch a highlight from the sun. */
const GLOSS: Record<string, number> = { Blade: 1, Gold: 0.8, Iron: 0.7, Scale: 0.55, ScaleDark: 0.6, Belly: 0.3, Claw: 0.8, Ice: 1, Leather: 0.25, Boot: 0.3, Shell: 0.4, Red: 0.15, Onion: 0.5, Soy: 0.9 };

const LIT = new Set(["Fire", "Moonlight", "Glow"]);

/** Cel-shade a model loaded from Blender; optionally ink its outline. `whole` joins all colors of a joint into one mesh. */
export function toon(root: THREE.Object3D, inked: boolean, whole = false) {
  if (whole) fuse(root, (name) => (name === "Wing" || LIT.has(name) ? name : "solid"), (name) => GLOSS[name] ?? 0);
  const made = new Map<string, THREE.MeshToonMaterial>();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const old = mesh.material as THREE.MeshStandardMaterial;
    if (old.name === "Wing") {
      // thin and see-through: no outline, no shadow
      mesh.material = new THREE.MeshBasicMaterial({ name: old.name, color: "#ffeeb0", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
      continue;
    }
    const lit = LIT.has(old.name);
    const key = whole && !lit ? "solid" : old.name;
    let mat = made.get(key);
    if (!mat) {
      const plain = { name: key, vertexColors: mesh.geometry.hasAttribute("color"), gradientMap: toonRamp(), side: THREE.DoubleSide };
      mat = whole ? polish(new THREE.MeshToonMaterial({ ...plain, emissive: "#ffffff", emissiveIntensity: lit ? 1.4 : 0.1 }), "vertex") : polish(new THREE.MeshToonMaterial({ ...plain, color: old.color, emissive: old.color, emissiveIntensity: lit ? 1.4 : 0.1 }), GLOSS[old.name]);
      mat.shadowSide = THREE.FrontSide;
      made.set(key, mat);
    }
    mesh.material = mat;
    mesh.castShadow = mesh.receiveShadow = true;
    // ink on the thin wing veins breaks into dashes
    const vein = old.name === "Glow" && /^Wing/.test(mesh.name + (mesh.parent?.name ?? ""));
    if (inked && !vein) mesh.add(new THREE.Mesh(mesh.geometry, outline));
  }
}

/** Poses held while `cast` runs: the spinning pan, the knight's fury, pointing the chilies down, joy at the finished dish. */
export type Act = "wok" | "rage" | "call" | "cheer" | "stir";
export type HeroState = { move: Move; speed: number; vy: number; climb: number; attack: { step: number; t: number } | null; /** Seconds left of a skill pose, and which one. */ cast: number; act: Act; armed: boolean; /** Ultimate cutscene progress 0..1, or -1. */ ult: number; /** Holding the bow drawn. */ aim: boolean; /** The knight's attack buff. */ rage: boolean };

/** Critically damped follow: eases in as well as out and never overshoots. `v` keeps the velocity. */
export function follow(at: number, to: number, v: THREE.Vector3, axis: "x" | "y" | "z", w: number, dt: number) {
  const d = at - to;
  const c = (v[axis] + w * d) * dt;
  const e = Math.exp(-w * dt);
  v[axis] = (v[axis] - w * c) * e;
  return to + (d + c) * e;
}

/** Procedural animation: every frame picks target joint angles and eases toward them. */
/** `kind` follows `Hud.who`: 0 the cook, 1 the moon archer, 2 the dark knight, 3 the light fairy. */
export function createHero(model: THREE.Object3D, kind = 0) {
  const archer = kind === 1;
  const fire = kind === 2 ? kindle(model) : null;
  if (!fire) toon(model, true, true);
  coarsen(model, 12);
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) release(o.geometry);
  });
  const joints = new Map<Joint, THREE.Object3D>();
  for (const name of ["Hips", "Torso", "Head", "ArmL", "ArmR", "ForeL", "ForeR", "LegL", "LegR", "ShinL", "ShinR", "Cape"] as Joint[]) {
    const node = model.getObjectByName(name);
    if (node) joints.set(name, node);
  }
  const speeds = new Map([...joints.keys()].map((name) => [name, new THREE.Vector3()]));
  /** x: how fast the hips sink, y: how fast the blade turns in the hand. */
  const loose = new THREE.Vector3();
  /** Knees give after a landing, 0..1. */
  let land = 0;
  let before: Move = "ground";
  let falling = 0;
  const fairy = kind === FAIRY;
  const weapon = model.getObjectByName(archer ? "Bow" : fairy ? "Staff" : "Sword");
  const wings = [model.getObjectByName("WingL"), model.getObjectByName("WingR")];
  let spread = 1;
  // her own light: without it the sun behind her leaves the face gray during the ultimate
  const skin = new Set<THREE.MeshToonMaterial>();
  if (fairy)
    model.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshToonMaterial && o.material.emissiveIntensity < 1) skin.add(o.material);
    });
  const arrow = model.getObjectByName("Arrow");
  const glider = model.getObjectByName("Glider");
  const hipsAt = joints.get("Hips")?.position.y ?? 0.78;
  let phase = 0;
  let open = 0;

  return (dt: number, time: number, s: HeroState) => {
    if (fire) {
      fire.uTime.value = time;
      fire.uHot.value += ((s.rage || s.ult >= 0 ? 1 : 0) - fire.uHot.value) * (1 - Math.exp(-dt * 5));
    }
    // the blade sits across the fist; past 1.2 it points along the arm
    let grip = 0.5;
    const run = THREE.MathUtils.clamp(s.speed / 5.2, 0, 1.5);
    const pace = Math.min(run, 1.25);
    const gait = Math.min(pace ** 0.7, 1.17);
    // one step covers what the legs reach plus the flight, so the feet keep to the ground
    const reach = Math.max(0.25, 1.48 * Math.sin(0.95 * gait) * (1 + 0.35 * pace));
    phase += dt * (s.move === "ground" ? (s.speed * Math.PI) / reach : s.move === "swim" ? 5 : 0);
    if (s.move === "ground" && before === "air" && !fairy) land = THREE.MathUtils.clamp(-falling / 13, 0.3, 1);
    before = s.move;
    falling = s.move === "air" ? s.vy : 0;
    land *= Math.exp(-dt * 6);
    if (s.move === "climb") phase += s.climb * dt * 5;
    const a = Math.sin(phase);
    const b = Math.cos(phase);
    const breath = Math.sin(time * 2) * 0.02;
    let pose: Pose;
    let bob = 0;
    if (s.move === "glide") {
      const sway = Math.sin(time * 2.2) * 0.08;
      pose = { Torso: [0.12, 0, 0], Head: [-0.3, 0, 0], ArmL: [-2.75, 0, 0.35], ArmR: [-2.75, 0, -0.35], ForeL: [-0.25, 0, 0], ForeR: [-0.25, 0, 0], LegL: [0.35 + sway, 0, 0.06], LegR: [0.15 - sway, 0, -0.06], ShinL: [0.55, 0, 0], ShinR: [0.35, 0, 0], Cape: [0.9 + sway, 0, 0] };
    } else if (s.move === "climb") {
      pose = { Torso: [0.05, a * 0.08, 0], Head: [-0.35, 0, 0], ArmL: [-2.5 - a * 0.45, 0, 0.3], ArmR: [-2.5 + a * 0.45, 0, -0.3], ForeL: [-0.7 + a * 0.4, 0, 0], ForeR: [-0.7 - a * 0.4, 0, 0], LegL: [-0.9 + a * 0.45, 0, 0.3], LegR: [-0.9 - a * 0.45, 0, -0.3], ShinL: [1.3 - a * 0.4, 0, 0], ShinR: [1.3 + a * 0.4, 0, 0], Cape: [0.1, 0, 0] };
    } else if (s.move === "swim") {
      const k = 0.35 + Math.min(run, 1) * 0.65;
      pose = { Torso: [-0.1, 0, 0], Head: [-0.75, 0, 0], ArmL: [-2.0 + a * 0.95 * k, 0, 0.55 + b * 0.55 * k], ArmR: [-2.0 + a * 0.95 * k, 0, -0.55 - b * 0.55 * k], ForeL: [-0.35 - Math.max(0, a) * 0.7 * k, 0, 0], ForeR: [-0.35 - Math.max(0, a) * 0.7 * k, 0, 0], LegL: [Math.sin(phase * 2) * 0.4 * k, 0, 0.08], LegR: [-Math.sin(phase * 2) * 0.4 * k, 0, -0.08], ShinL: [0.3, 0, 0], ShinR: [0.3, 0, 0], Cape: [0.15, 0, 0] };
    } else if (s.move === "air") {
      // knees tuck on the way up and reach for the ground on the way down
      const up = THREE.MathUtils.smoothstep(s.vy, -5, 4);
      const m = (down: number, rise: number) => THREE.MathUtils.lerp(down, rise, up);
      const flail = Math.sin(time * 13) * 0.16 * THREE.MathUtils.smoothstep(-s.vy, 9, 16);
      pose = { Torso: [m(0.16, 0.08), 0, 0], Head: [m(0.22, -0.12), 0, 0], ArmL: [m(-0.5, -1.0) + flail, 0, m(1.15, 0.45)], ArmR: [m(-0.5, 0.5) - flail, 0, m(-1.15, -0.5)], ForeL: [m(-0.45, -0.9), 0, 0], ForeR: [m(-0.45, -0.7), 0, 0], LegL: [m(-0.55, -1.15), 0, 0.04], LegR: [m(-0.05, 0.3), 0, -0.04], ShinL: [m(0.6, 1.35), 0, 0], ShinR: [m(0.3, 0.75), 0, 0], Cape: [m(1.25, 0.25) + flail, 0, 0] };
    } else {
      const k = pace;
      const g = gait;
      const still = 1 - Math.min(run * 3, 1);
      // a walk is highest as the legs pass, a run while both feet are off the ground
      const fast = THREE.MathUtils.smoothstep(run, 0.45, 0.9);
      bob = k * THREE.MathUtils.lerp(Math.abs(b) * 0.045 - 0.03, Math.abs(a) * 0.075 - 0.05, fast);
      const shift = Math.sin(time * 0.8) * still;
      const look = Math.sin(time * 0.43) * Math.sin(time * 0.31) * 0.35 * still;
      const ready = s.armed ? still : 0;
      pose = {
        Hips: [0, -a * 0.16 * g, shift * 0.025 + b * 0.05 * k],
        Torso: [0.04 + 0.2 * k + breath, a * 0.24 * g, -shift * 0.03 - b * 0.03 * k],
        Head: [-0.14 * k - breath, -a * 0.1 * g + look, 0],
        ArmL: [a * 0.95 * g - 0.12 * ready, 0, 0.15 + 0.08 * k + breath + 0.1 * ready],
        ArmR: [-a * 0.95 * g - 0.28 * ready, 0, -0.15 - 0.08 * k - breath - 0.12 * ready],
        ForeL: [-0.2 - 1.15 * k + a * 0.2 * k - 0.35 * ready, 0, 0],
        ForeR: [-0.2 - 1.15 * k - a * 0.2 * k - 0.35 * ready, 0, 0],
        LegL: [-a * 0.95 * g - 0.12 * k - 0.05 * still - 0.2 * ready, 0, 0.03 + 0.04 * still - shift * 0.025],
        LegR: [a * 0.95 * g - 0.12 * k + 0.05 * still + 0.16 * ready, 0, -0.03 - 0.04 * still - shift * 0.025],
        ShinL: [0.06 + Math.max(0, b * 1.4 + 0.3) * g + Math.max(0, -b) * 0.28 * fast + 0.24 * ready, 0, 0],
        ShinR: [0.06 + Math.max(0, -b * 1.4 + 0.3) * g + Math.max(0, b) * 0.28 * fast + 0.1 * ready, 0, 0],
        Cape: [0.05 + 0.75 * k + Math.sin(phase * 2) * 0.09 * k + breath + Math.sin(time * 1.3) * 0.03 * still, 0, 0],
      };
    }
    let snap = 14;
    if (fairy) {
      // she never lands: legs trail, the body tips into the flight, the staff stays upright
      const k = Math.min(run, 1.4);
      const sway = Math.sin(time * 2.4) * 0.07;
      const climb = s.move === "climb" ? 1 : 0;
      pose = {
        Hips: [0.06 + 0.3 * k, 0, 0], Torso: [0.04 + 0.22 * k, 0, sway * 0.4], Head: [-0.06 - 0.45 * k - climb * 0.35, 0, 0],
        ArmL: [0.15 + 0.35 * k + sway, 0, 0.5 + 0.12 * k], ForeL: [-0.45, 0, 0], ArmR: [-0.2 + sway * 0.5, 0, -0.3], ForeR: [-1.15 - 0.4 * k, -0.5, 0],
        LegL: [0.12 + 0.25 * k + sway, 0, 0.04], LegR: [-0.42 + 0.6 * k - sway, 0, -0.04], ShinL: [0.35 + 0.1 * k, 0, 0], ShinR: [0.95 - 0.55 * k, 0, 0],
      };
    }
    // side-on stance, left arm at the mark, right hand back by the cheek; `up` tips it toward the sky
    const draw = (up: number, held: boolean): Pose => ({
      Torso: [-up * 0.45, -0.9, 0], Head: [-up * 0.35, 0.85, 0], ArmL: [-1.57 - up * 0.45, 0, 0.9], ForeL: [0, 0, 0],
      ArmR: [-1.4 - up * 0.3, 0, held ? -2.2 : -1.9], ForeR: [held ? -2.45 : -1.1, 0, 0],
      LegL: [-0.42, 0, 0.1], LegR: [0.42, 0, -0.14], ShinL: [0.3, 0, 0], ShinR: [0.15, 0, 0], Cape: [0.35 + Math.sin(time * 9) * 0.06, 0, 0],
    });
    if (fairy && s.ult >= 0) {
      // curls up around the light, spirals up with it, throws it open, then lets it settle over the others
      const t = s.ult * DAWN.end;
      const beat = Math.sin(time * 3) * 0.06;
      snap = t < DAWN.open ? 9 : t < DAWN.bloom ? 5 : t < DAWN.bloom + 0.5 ? 15 : 5;
      pose =
        t < DAWN.open
          ? { Hips: [0.25, 0, 0], Torso: [0.45, 0, 0], Head: [0.4, 0, 0], ArmL: [-0.9, 0, -0.35], ForeL: [-1.5, 0, 0], ArmR: [-0.8, 0, 0.2], ForeR: [-0.75, 0, 0], LegL: [-1.2, 0, 0], LegR: [-1.1, 0, 0], ShinL: [1.7, 0, 0], ShinR: [1.6, 0, 0] }
          : t < DAWN.bloom - 0.12
            ? { Hips: [0, 0, 0], Torso: [-0.12, 0, 0], Head: [-0.42, 0, 0], ArmL: [-2.7, 0, 0.12], ForeL: [-0.35, 0, 0], ArmR: [-2.75, 0, -0.1], ForeR: [0.75, 0, 0], LegL: [0.08, 0, 0], LegR: [-0.3, 0, 0], ShinL: [0.15, 0, 0], ShinR: [0.8, 0, 0] }
            : t < DAWN.end - 0.75
              ? { Hips: [-0.16, 0, 0], Torso: [-0.36, 0, 0], Head: [-0.3, 0, 0], ArmL: [-0.35 + beat, 0, 1.95 + beat], ForeL: [-0.1, 0, 0], ArmR: [-1.1, 0, -1.55 - beat], ForeR: [0.45, 0, 0], LegL: [0.38, 0, 0.1], LegR: [-0.25, 0, -0.1], ShinL: [0.35, 0, 0], ShinR: [1.05, 0, 0] }
              : { Hips: [0.05, 0, 0], Torso: [0.06, 0, 0], Head: [0.12, 0, 0], ArmL: [-0.75, 0, -0.3], ForeL: [-1.55, 0, 0], ArmR: [-0.5, 0, -0.35], ForeR: [-0.9, 0, 0], LegL: [0.12, 0, 0.04], LegR: [-0.4, 0, -0.04], ShinL: [0.35, 0, 0], ShinR: [0.95, 0, 0] };
    } else if (fairy && s.attack) {
      // staff back over the shoulder, then the tip snaps toward the mark
      const w = s.attack.t < 0.24 ? 0 : 1;
      const d = s.attack.step === 1 ? -1 : 1;
      snap = w ? 32 : 18;
      Object.assign(pose, { Torso: [w ? 0.24 : -0.12, (w ? 0.4 : -0.45) * d, 0], ArmR: [w ? -1.35 : -1.5, 0, w ? 0.1 : -0.5], ForeR: [w ? 0.95 : -0.95, 0, 0], ArmL: [0.35, 0, 0.9] } satisfies Pose);
    } else if (fairy && s.cast > 0) {
      snap = 14;
      Object.assign(pose, { Torso: [-0.12, 0, 0], ArmL: [-1.2, 0, 0.5], ArmR: [-1.7, 0, -0.2], ForeR: [0.1, 0, 0] } satisfies Pose);
    } else if (archer && s.ult >= 0) {
      const t = s.ult * FALL.end;
      // draws level, follows the moon up, holds, and lets the string hand fly
      snap = t < 0.4 ? 9 : t < FALL.shot ? 12 : 24;
      pose = draw(1.25 * THREE.MathUtils.smootherstep(t, 0.2, 0.85), t < FALL.shot);
      if (t >= FALL.shot) {
        pose.ArmR = [-0.7, 0, -2.0];
        pose.ForeR = [-0.35, 0, 0];
        pose.Torso = [-0.42, -0.75, 0];
      } else if (t > 0.85) pose.Torso = [-0.56 + Math.sin(time * 34) * 0.008, -0.9, 0];
      pose.Cape = [0.8 + Math.sin(time * 12) * 0.12, 0, 0];
    } else if (archer && (s.attack || s.aim)) {
      snap = s.attack && s.attack.t >= 0.3 ? 34 : 26;
      Object.assign(pose, draw(0, s.aim || !s.attack || s.attack.t < 0.3));
      if (s.attack?.step === 2) pose.Torso = [-0.12, -0.9, 0];
      // the beam pushes back
      if (s.aim) pose.Torso = [-0.1 + Math.sin(time * 38) * 0.018, -0.9, 0];
    } else if (kind === 2 && s.ult >= 0) {
      // both hands lift the blade overhead, then bring it straight down
      const t = s.ult * RIFT.end;
      const down = t > RIFT.swing;
      const up = t > RIFT.rise;
      snap = up ? 4 : down ? 30 : 7;
      bob = up ? 0 : down ? -0.24 : THREE.MathUtils.smoothstep(t, 0.5, RIFT.swing) * 0.03;
      grip = up ? 0.9 : down ? 0.75 : 1.75;
      pose = up
        ? { Torso: [-0.08, 0.3, 0], Head: [-0.05, -0.25, 0], ArmL: [0.1, 0, 0.35], ArmR: [-0.15, 0, -0.55], ForeL: [-0.35, 0, 0], ForeR: [-0.25, 0, 0], LegL: [-0.2, 0, 0.12], LegR: [0.2, 0, -0.14], ShinL: [0.2, 0, 0], ShinR: [0.1, 0, 0], Cape: [0.55 + Math.sin(time * 6) * 0.14, 0, 0] }
        : down
        ? { Torso: [0.62, 0, 0], Head: [-0.35, 0, 0], ArmL: [-1.05, 0, -0.42], ArmR: [-1.05, 0, 0.30], ForeL: [-0.1, 0, 0], ForeR: [-0.1, 0, 0], LegL: [-1.05, 0, 0.12], LegR: [0.62, 0, -0.1], ShinL: [1.15, 0, 0], ShinR: [0.75, 0, 0], Cape: [1.0 + Math.sin(time * 13) * 0.12, 0, 0] }
        : { Torso: [-0.22, 0, 0], Head: [-0.28, 0, 0], ArmL: [-2.85, 0, -0.32], ArmR: [-2.85, 0, 0.26], ForeL: [-0.2, 0, 0], ForeR: [-0.2, 0, 0], LegL: [-0.32, 0, 0.16], LegR: [0.30, 0, -0.16], ShinL: [0.3, 0, 0], ShinR: [0.2, 0, 0], Cape: [0.7 + Math.sin(time * 11) * 0.14, 0, 0] };
    } else if (s.ult >= 0) {
      // coil with the blade held back, leap open with it raised, then bring it down on them
      const { coil, slam } = LEAP;
      const flutter = Math.sin(time * 14) * 0.12;
      snap = s.ult < coil ? 11 : s.ult < slam ? 17 : 30;
      if (s.ult < coil) {
        bob = -0.22;
        grip = 1.1;
        pose = { Torso: [0.5, -0.7, 0], Head: [-0.35, 0.6, 0], ArmL: [-1.3, 0, -0.35], ArmR: [0.85, 0, -0.6], ForeL: [-1.3, 0, 0], ForeR: [-0.35, 0, 0], LegL: [-1.05, 0, 0.18], LegR: [-0.35, 0, -0.22], ShinL: [1.4, 0, 0], ShinR: [1.1, 0, 0], Cape: [0.3, 0, 0] };
      } else if (s.ult < slam) {
        grip = 1.5;
        pose = { Torso: [-0.26, 0.15, 0], Head: [-0.2, -0.1, 0], ArmL: [0.35, 0, 1.25], ArmR: [-2.85, 0, -0.2], ForeL: [-0.35, 0, 0], ForeR: [-0.15, 0, 0], LegL: [-0.95, 0, 0.05], LegR: [0.35, 0, -0.08], ShinL: [1.6, 0, 0], ShinR: [0.55, 0, 0], Cape: [1.15 + flutter, 0, 0] };
      } else {
        bob = -0.22;
        grip = 1.15;
        pose = { Torso: [0.5, 0.35, 0], Head: [-0.4, -0.3, 0], ArmL: [0.75, 0, 0.75], ArmR: [-1.05, 0, 0.12], ForeL: [-0.4, 0, 0], ForeR: [-0.05, 0, 0], LegL: [-1.1, 0, 0.12], LegR: [0.6, 0, -0.1], ShinL: [1.2, 0, 0], ShinR: [0.7, 0, 0], Cape: [1.3 + flutter, 0, 0] };
      }
    } else if (s.attack) {
      // wind up, cut, follow through, come back; the three steps go right-left, left-right, overhead
      const { step, t } = s.attack;
      const m = THREE.MathUtils.lerp;
      const w = THREE.MathUtils.smootherstep(t, 0.12, 0.38);
      const back = THREE.MathUtils.smoothstep(t, 0.7, 1);
      snap = back > 0 ? 14 : 30;
      const rest = pose;
      const cut: Pose =
        step === 2
          ? { Hips: [0, 0, 0], Torso: [m(-0.35, 0.6, w), m(-0.25, 0.2, w), 0], Head: [m(-0.05, -0.4, w), 0, 0], ArmR: [m(-3.0, -0.75, w), 0, -0.08], ForeR: [m(-0.8, -0.05, w), 0, 0], ArmL: [m(-2.5, 0.5, w), 0, m(0.2, 0.6, w)], ForeL: [-0.5, 0, 0], LegL: [m(-0.75, -0.85, w), 0, 0.08], LegR: [m(0.1, 0.55, w), 0, -0.1], ShinL: [m(1.0, 0.95, w), 0, 0], ShinR: [m(0.3, 0.45, w), 0, 0] }
          : { Hips: [0.03, m(-0.3, 0.35, w) * (step ? -1 : 1), 0], Torso: [0.18, m(-0.75, 0.8, w) * (step ? -1 : 1), 0], Head: [-0.12, m(0.7, -0.75, w) * (step ? -1 : 1), 0], ArmR: [-1.42, 0, m(-1.15, 0.85, w) * (step ? -1 : 1)], ForeR: [m(-0.75, -0.08, w), step ? 1.3 : -1.3, 0], ArmL: [0.45, 0, 0.8], ForeL: [-0.7, 0, 0], LegL: [step ? 0.5 : -0.62, 0, 0.1], LegR: [step ? -0.62 : 0.5, 0, -0.1], ShinL: [step ? 0.3 : 0.62, 0, 0], ShinR: [step ? 0.62 : 0.3, 0, 0] };
      pose = {};
      for (const name of joints.keys()) {
        const from = cut[name] ?? rest[name] ?? [0, 0, 0];
        const to = rest[name] ?? [0, 0, 0];
        pose[name] = [m(from[0], to[0], back), m(from[1], to[1], back), m(from[2], to[2], back)];
      }
      grip = m(step === 2 ? m(0.7, 1.25, w) : 1.4, 0.5, back);
      bob = (step === 2 ? m(0.06, -0.13, w) : -0.08) * (1 - back);
      pose.Cape = [0.6 + w * 0.3, 0, 0];
    } else if (s.cast > 0 && s.act === "wok") {
      // the body whirls (engine.ts turns it); blade and arm trail level with the ground
      snap = 26;
      grip = 1.45;
      bob = -0.1;
      pose = { Torso: [0.16, 0.35, 0], Head: [-0.1, 0.25, 0], ArmL: [-0.2, 0, 1.45], ArmR: [-0.1, 0, -1.5], ForeL: [-0.2, 0, 0], ForeR: [0, 0, 0], LegL: [-0.55, 0, 0.2], LegR: [0.35, 0, -0.25], ShinL: [0.8, 0, 0], ShinR: [0.5, 0, 0], Cape: [1.3, 0, 0] };
    } else if (s.cast > 0 && s.act === "rage") {
      // folds in on the fire, then bursts open
      const burst = s.cast < 0.32;
      snap = burst ? 24 : 18;
      grip = burst ? 1.3 : 0.6;
      bob = burst ? -0.06 : -0.2;
      pose = burst
        ? { Torso: [-0.35, 0, 0], Head: [-0.4, 0, 0], ArmL: [0.15, 0, 1.35], ArmR: [0.15, 0, -1.3], ForeL: [-0.55, 0, 0], ForeR: [-0.3, 0, 0], LegL: [-0.3, 0, 0.26], LegR: [0.15, 0, -0.26], ShinL: [0.4, 0, 0], ShinR: [0.25, 0, 0], Cape: [1.2, 0, 0] }
        : { Torso: [0.55, 0, 0], Head: [0.3, 0, 0], ArmL: [-0.9, 0, -0.3], ArmR: [-0.9, 0, 0.3], ForeL: [-1.5, 0, 0], ForeR: [-1.3, 0, 0], LegL: [-0.95, 0, 0.15], LegR: [-0.6, 0, -0.15], ShinL: [1.4, 0, 0], ShinR: [1.2, 0, 0], Cape: [0.3, 0, 0] };
    } else if (s.cast > 0 && s.act === "call") {
      snap = 18;
      grip = 1.4;
      Object.assign(pose, { Torso: [0.12, 0.4, 0], Head: [-0.1, -0.35, 0], ArmL: [0.4, 0, 0.7], ArmR: [-1.4, 0, 0.1], ForeL: [-0.6, 0, 0], ForeR: [-0.05, 0, 0], LegL: [-0.5, 0, 0.08], LegR: [0.4, 0, -0.1], ShinL: [0.5, 0, 0], ShinR: [0.2, 0, 0], Cape: [0.7, 0, 0] } satisfies Pose);
    } else if (s.cast > 0 && s.act === "stir") {
      // both hands on the ladle, round and round
      const a2 = time * 4.2;
      snap = 16;
      Object.assign(pose, { Torso: [0.24 + Math.sin(a2) * 0.05, Math.cos(a2) * 0.14, 0], Head: [0.16, 0, 0], ArmL: [-1.05 + Math.sin(a2) * 0.2, 0, -0.2 + Math.cos(a2) * 0.16], ArmR: [-1.05 + Math.sin(a2) * 0.2, 0, 0.2 + Math.cos(a2) * 0.16], ForeL: [-0.55, 0, 0], ForeR: [-0.55, 0, 0] } satisfies Pose);
    } else if (s.cast > 0) {
      const hop = Math.abs(Math.sin(time * 6));
      snap = 18;
      bob = hop * 0.08;
      Object.assign(pose, { Torso: [-0.15, 0, 0], Head: [-0.3, Math.sin(time * 3) * 0.2, 0], ArmL: [-2.6, 0, 0.7 - hop * 0.3], ArmR: [-2.6, 0, -0.7 + hop * 0.3], ForeL: [-0.2, 0, 0], ForeR: [-0.2, 0, 0], ShinL: [0.1 + hop * 0.5, 0, 0], Cape: [0.6 + hop * 0.4, 0, 0] } satisfies Pose);
    }
    if (land > 0.02 && s.move === "ground" && s.ult < 0) {
      // knees fold just enough to keep the feet where they are
      const add = (name: Joint, x: number) => void (pose[name] = [(pose[name]?.[0] ?? 0) + x * land, pose[name]?.[1] ?? 0, pose[name]?.[2] ?? 0]);
      add("LegL", -0.95);
      add("LegR", -0.95);
      add("ShinL", 1.55);
      add("ShinR", 1.55);
      add("Torso", 0.35);
      bob -= 0.22 * land * land;
      snap = Math.max(snap, 20);
    }
    const w = snap * 2;
    joints.forEach((node, name) => {
      const [x, y, z] = pose[name] ?? [0, 0, 0];
      const v = speeds.get(name)!;
      node.rotation.x = follow(node.rotation.x, x, v, "x", w, dt);
      node.rotation.y = follow(node.rotation.y, y, v, "y", w, dt);
      node.rotation.z = follow(node.rotation.z, z, v, "z", w, dt);
    });
    const hips = joints.get("Hips");
    if (hips) hips.position.y = follow(hips.position.y, hipsAt + bob, loose, "x", Math.max(w, 40), dt);
    if (arrow) arrow.visible = s.ult >= 0 ? s.ult * FALL.end > 0.3 && s.ult * FALL.end < FALL.shot : !s.aim && s.attack !== null && s.attack.t > 0.06 && s.attack.t < 0.3;
    if (weapon && !archer && !fairy) weapon.rotation.x = follow(weapon.rotation.x, grip, loose, "y", w, dt);
    if (fairy) {
      const lit = s.ult * DAWN.end;
      const wide = lit > DAWN.bloom - 0.15 && lit < DAWN.end - 0.4;
      spread += ((wide ? 2.4 : lit > DAWN.open && lit < DAWN.bloom ? 1.35 : 1) - spread) * (1 - Math.exp(-dt * (wide ? 9 : 6)));
      const shine = s.ult < 0 ? 0 : THREE.MathUtils.smoothstep(lit, 0.2, DAWN.bloom) * (1 - THREE.MathUtils.smoothstep(lit, DAWN.end - 0.5, DAWN.end));
      for (const m of skin) m.emissiveIntensity = 0.1 + shine * 0.42;
      const big = Math.max(0, spread - 1) / 1.4;
      // folded back and buzzing in flight; open wide they beat slowly
      const flap = Math.sin(time * 26) * 0.3 * (1 - big) + Math.sin(time * 5) * 0.22 * big;
      wings.forEach((w, i) => {
        if (!w) return;
        w.scale.setScalar(spread);
        w.rotation.y = (0.5 * (1 - big) + flap) * (i ? -1 : 1);
      });
    }
    if (weapon && !fairy) weapon.visible = s.ult >= 0 || (s.cast > 0 && s.act !== "cheer" && s.act !== "stir") || (s.armed && (s.move === "ground" || s.move === "air"));
    if (glider) {
      open += ((s.move === "glide" ? 1 : 0) - open) * (1 - Math.exp(-dt * 12));
      glider.visible = open > 0.05;
      glider.scale.set(Math.max(open, 0.01), 1, 0.4 + open * 0.6);
    }
  };
}
