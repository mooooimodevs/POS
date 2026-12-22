import * as THREE from "three";
import { kindle, RIFT } from "./dark";
import { FALL } from "./moon";
import { toonRamp } from "./world";

export type Move = "ground" | "air" | "glide" | "climb" | "swim";
type Joint = "Hips" | "Torso" | "Head" | "ArmL" | "ArmR" | "ForeL" | "ForeR" | "LegL" | "LegR" | "ShinL" | "ShinR" | "Cape";
type Pose = Partial<Record<Joint, [number, number, number]>>;

const outline = new THREE.MeshBasicMaterial({ color: "#2a1a1c", side: THREE.BackSide });
outline.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normal * 0.0065;");
};

/** Cel-shade a model loaded from Blender; optionally ink its outline. */
export function toon(root: THREE.Object3D, inked: boolean) {
  const made = new Map<string, THREE.MeshToonMaterial>();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const old = mesh.material as THREE.MeshStandardMaterial;
    let mat = made.get(old.name);
    if (!mat) {
      const lit = old.name === "Fire" || old.name === "Moonlight";
      mat = new THREE.MeshToonMaterial({ name: old.name, color: old.color, gradientMap: toonRamp(), side: THREE.DoubleSide, emissive: old.color, emissiveIntensity: lit ? 1.4 : 0.1 });
      mat.shadowSide = THREE.FrontSide;
      made.set(old.name, mat);
    }
    mesh.material = mat;
    mesh.castShadow = mesh.receiveShadow = true;
    if (inked) mesh.add(new THREE.Mesh(mesh.geometry, outline));
  }
}

export type HeroState = { move: Move; speed: number; vy: number; climb: number; attack: { step: number; t: number } | null; cast: number; armed: boolean; /** Ultimate cutscene progress 0..1, or -1. */ ult: number; /** Holding the bow drawn. */ aim: boolean; /** The knight's attack buff. */ rage: boolean };

/** Procedural animation: every frame picks target joint angles and eases toward them. */
/** `kind` follows `Hud.who`: 0 the cook, 1 the moon archer, 2 the dark knight. */
export function createHero(model: THREE.Object3D, kind = 0) {
  const archer = kind === 1;
  const fire = kind === 2 ? kindle(model) : null;
  if (!fire) toon(model, true);
  const joints = new Map<Joint, THREE.Object3D>();
  for (const name of ["Hips", "Torso", "Head", "ArmL", "ArmR", "ForeL", "ForeR", "LegL", "LegR", "ShinL", "ShinR", "Cape"] as Joint[]) {
    const node = model.getObjectByName(name);
    if (node) joints.set(name, node);
  }
  const weapon = model.getObjectByName(archer ? "Bow" : "Sword");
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
    let grip = 0;
    const run = THREE.MathUtils.clamp(s.speed / 5.2, 0, 1.5);
    phase += dt * (s.move === "ground" ? 3.2 + s.speed * 1.55 : s.move === "swim" ? 5 : 0);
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
      pose = { Torso: [-0.1, 0, 0], Head: [-0.75, 0, 0], ArmL: [-1.7 + a * 1.1 * k, 0, 0.5 + b * 0.5 * k], ArmR: [-1.7 + a * 1.1 * k, 0, -0.5 - b * 0.5 * k], ForeL: [-0.4, 0, 0], ForeR: [-0.4, 0, 0], LegL: [Math.sin(phase * 2) * 0.4 * k, 0, 0.08], LegR: [-Math.sin(phase * 2) * 0.4 * k, 0, -0.08], ShinL: [0.3, 0, 0], ShinR: [0.3, 0, 0], Cape: [0.15, 0, 0] };
    } else if (s.move === "air") {
      const up = s.vy > 0 ? 1 : 0;
      pose = { Torso: [0.1, 0, 0], Head: [up ? -0.1 : 0.2, 0, 0], ArmL: [up ? -0.9 : -0.4, 0, up ? 0.5 : 1.1], ArmR: [up ? 0.5 : -0.4, 0, up ? -0.5 : -1.1], ForeL: [-0.7, 0, 0], ForeR: [-0.7, 0, 0], LegL: [up ? -1.1 : -0.5, 0, 0], LegR: [up ? 0.3 : 0.1, 0, 0], ShinL: [up ? 1.3 : 0.8, 0, 0], ShinR: [0.6, 0, 0], Cape: [up ? 0.2 : 1.2, 0, 0] };
    } else {
      const k = Math.min(run, 1.25);
      bob = k * (Math.abs(b) * 0.055 - 0.035);
      pose = {
        Hips: [0, -a * 0.12 * k, 0],
        Torso: [0.05 + 0.2 * k + breath, a * 0.2 * k, 0],
        Head: [-0.14 * k - breath, -a * 0.1 * k, 0],
        ArmL: [a * 0.95 * k, 0, 0.14 + 0.08 * k],
        ArmR: [-a * 0.95 * k, 0, -0.14 - 0.08 * k],
        ForeL: [-0.15 - 1.15 * k, 0, 0],
        ForeR: [-0.15 - 1.15 * k, 0, 0],
        LegL: [-a * 0.95 * k - 0.1 * k, 0, 0.02],
        LegR: [a * 0.95 * k - 0.1 * k, 0, -0.02],
        ShinL: [0.06 + Math.max(0, b * 1.35 + 0.35) * k, 0, 0],
        ShinR: [0.06 + Math.max(0, -b * 1.35 + 0.35) * k, 0, 0],
        Cape: [0.05 + 0.75 * k + Math.sin(phase * 2) * 0.09 * k + breath, 0, 0],
      };
    }
    let snap = 14;
    // side-on stance, left arm at the mark, right hand back by the cheek; `up` tips it toward the sky
    const draw = (up: number, held: boolean): Pose => ({
      Torso: [-up * 0.45, -0.9, 0], Head: [-up * 0.35, 0.85, 0], ArmL: [-1.57 - up * 0.45, 0, 0.9], ForeL: [0, 0, 0],
      ArmR: [-1.4 - up * 0.3, 0, held ? -2.2 : -1.9], ForeR: [held ? -2.45 : -1.1, 0, 0],
      LegL: [-0.42, 0, 0.1], LegR: [0.42, 0, -0.14], ShinL: [0.3, 0, 0], ShinR: [0.15, 0, 0], Cape: [0.35 + Math.sin(time * 9) * 0.06, 0, 0],
    });
    if (archer && s.ult >= 0) {
      const t = s.ult * FALL.end;
      snap = t < 0.4 ? 9 : 16;
      pose = draw(t < 0.25 ? 0 : 1.25, t < FALL.shot);
      pose.Cape = [0.8 + Math.sin(time * 12) * 0.12, 0, 0];
    } else if (archer && (s.attack || s.aim)) {
      snap = s.attack && s.attack.t >= 0.3 ? 34 : 26;
      Object.assign(pose, draw(0, s.aim || !s.attack || s.attack.t < 0.3));
      if (s.attack?.step === 2) pose.Torso = [-0.12, -0.9, 0];
    } else if (kind === 2 && s.ult >= 0) {
      // both hands lift the blade overhead, then bring it straight down
      const t = s.ult * RIFT.end;
      const down = t > RIFT.swing;
      snap = down ? 30 : 7;
      bob = down ? -0.24 : 0;
      grip = down ? 0.75 : 1.75;
      pose = down
        ? { Torso: [0.62, 0, 0], Head: [-0.35, 0, 0], ArmL: [-1.05, 0, -0.42], ArmR: [-1.05, 0, 0.30], ForeL: [-0.1, 0, 0], ForeR: [-0.1, 0, 0], LegL: [-1.05, 0, 0.12], LegR: [0.62, 0, -0.1], ShinL: [1.15, 0, 0], ShinR: [0.75, 0, 0], Cape: [1.0 + Math.sin(time * 13) * 0.12, 0, 0] }
        : { Torso: [-0.22, 0, 0], Head: [-0.28, 0, 0], ArmL: [-2.85, 0, -0.32], ArmR: [-2.85, 0, 0.26], ForeL: [-0.2, 0, 0], ForeR: [-0.2, 0, 0], LegL: [-0.32, 0, 0.16], LegR: [0.30, 0, -0.16], ShinL: [0.3, 0, 0], ShinR: [0.2, 0, 0], Cape: [0.7 + Math.sin(time * 11) * 0.14, 0, 0] };
    } else if (s.ult >= 0) {
      // coil with the blade held back, then leap open with it raised
      snap = s.ult < 0.32 ? 12 : 20;
      bob = s.ult < 0.32 ? -0.2 : 0;
      pose =
        s.ult < 0.32
          ? { Torso: [0.5, -0.55, 0], Head: [-0.35, 0.45, 0], ArmL: [-1.2, 0, -0.35], ArmR: [0.7, 0, -0.5], ForeL: [-1.3, 0, 0], ForeR: [-0.5, 0, 0], LegL: [-0.95, 0, 0.18], LegR: [-0.35, 0, -0.22], ShinL: [1.25, 0, 0], ShinR: [1.0, 0, 0], Cape: [0.3, 0, 0] }
          : { Torso: [-0.18, 0.15, 0], Head: [-0.12, -0.1, 0], ArmL: [0.35, 0, 1.15], ArmR: [-2.2, 0, -0.35], ForeL: [-0.35, 0, 0], ForeR: [-0.1, 0, 0], LegL: [-0.75, 0, 0.05], LegR: [0.3, 0, -0.08], ShinL: [1.35, 0, 0], ShinR: [0.45, 0, 0], Cape: [1.15 + Math.sin(time * 14) * 0.12, 0, 0] };
    } else if (s.attack) {
      // wind up, swing, recover; the three steps cut right-left, left-right, overhead
      const { step, t } = s.attack;
      const w = t < 0.22 ? 0 : t < 0.5 ? THREE.MathUtils.smootherstep(t, 0.22, 0.5) : 1;
      const m = THREE.MathUtils.lerp;
      snap = 30;
      if (step === 2) Object.assign(pose, { Torso: [m(-0.3, 0.55, w), 0, 0], ArmR: [m(-3.0, -0.55, w), 0, -0.1], ArmL: [m(-2.6, -0.4, w), 0, 0.2], ForeR: [m(-0.9, -0.05, w), 0, 0] } satisfies Pose);
      else {
        const d = step === 0 ? 1 : -1;
        Object.assign(pose, { Torso: [0.18, m(-0.8, 0.85, w) * d, 0], ArmR: [-1.45, 0, m(-1.1, 0.9, w) * d], ForeR: [m(-0.7, -0.1, w), 0, 0], ArmL: [0.5, 0, 0.7], LegL: [-0.5, 0, 0.1], LegR: [0.45, 0, -0.1], ShinL: [0.5, 0, 0], ShinR: [0.25, 0, 0] } satisfies Pose);
      }
      pose.Cape = [0.6, 0, 0];
    } else if (s.cast > 0) {
      snap = 22;
      Object.assign(pose, { Torso: [-0.15, 0, 0], Head: [-0.3, 0, 0], ArmL: [-2.7, 0, 0.7], ArmR: [-2.7, 0, -0.7], ForeL: [-0.2, 0, 0], ForeR: [-0.2, 0, 0], Cape: [1.1, 0, 0] } satisfies Pose);
    }
    const ease = 1 - Math.exp(-dt * snap);
    joints.forEach((node, name) => {
      const [x, y, z] = pose[name] ?? [0, 0, 0];
      node.rotation.x += (x - node.rotation.x) * ease;
      node.rotation.y += (y - node.rotation.y) * ease;
      node.rotation.z += (z - node.rotation.z) * ease;
    });
    const hips = joints.get("Hips");
    if (hips) hips.position.y = hipsAt + bob;
    if (arrow) arrow.visible = s.ult >= 0 ? s.ult * FALL.end > 0.3 && s.ult * FALL.end < FALL.shot : !s.aim && s.attack !== null && s.attack.t > 0.06 && s.attack.t < 0.3;
    if (weapon && kind === 2) weapon.rotation.x += (grip - weapon.rotation.x) * ease;
    if (weapon) weapon.visible = s.ult >= 0 || (s.armed && (s.move === "ground" || s.move === "air"));
    if (glider) {
      open += ((s.move === "glide" ? 1 : 0) - open) * (1 - Math.exp(-dt * 12));
      glider.visible = open > 0.05;
      glider.scale.set(Math.max(open, 0.01), 1, 0.4 + open * 0.6);
    }
  };
}
