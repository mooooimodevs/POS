import * as THREE from "three";
import { follow, toon } from "./hero";
import { addLow, byDistance, coarsen, release } from "./lod";
import type { Slime } from "./slimes";
import { BOARD, type World } from "./world";

/*
  Ratu Catur. Every piece moves by the rules of chess on a real 8x8 grid: the squares it is
  about to cross light up, then it goes. Whoever stands in the way is thrown, and can bounce
  off the other pieces and the edge of the board before landing.
*/
type Kind = "queen" | "king" | "bishop" | "rook" | "knight";
type Cell = [i: number, j: number];
/** A spot on the ground, in world meters. */
type Spot = [x: number, z: number];
export type ChessHooks = {
  /** Put a piece on the list every weapon aims at. `tall` is where its health bar floats. */
  enlist: (root: THREE.Group, size: number, hp: number, royal: boolean, tall: number) => Slime;
  /** Throw the active character; false when something protects them. `first` starts a new chain of bounces. */
  toss: (x: number, z: number, up: number, amount: number, first: boolean) => boolean;
  /** The chain of bounces is over: a moment to get up. */
  landed: () => void;
  /** The king landed and the hero was on the ground. */
  crush: () => void;
  cue: () => void;
  dodged: () => void;
  won: () => void;
  shake: (amount: number) => void;
  spark: (at: THREE.Vector3, count: number, color: string, speed: number, size: number, fall: number) => void;
  ring: (to: number, at: THREE.Vector3, color: string) => void;
  note: (at: THREE.Vector3, text: string, color: string) => void;
  sound: (name: "slide" | "stone" | "boom" | "roar" | "sob" | "dawn" | "leap") => void;
  say: (text: string, seconds: number) => void;
};

export const CHESS = {
  queen: 900,
  king: 900,
  guard: 150,
  /** Shares of the queen's health where she gets angry and where she breaks down. */
  rage: 0.5,
  cry: 0.1,
  /** Most times one hit can bounce the hero, before and after the king arrives. */
  bounces: 3,
  royalBounces: 6,
  /** Seconds one royal needs to bring the other back; killing them in that time stops it. */
  revive: 6,
};
const { cell: CELL, half: HALF } = BOARD;
/** Seconds of warning, meters a second, damage, and seconds of rest between moves. */
const MOVES: Record<Kind, { wind: number; speed: number; harm: number; rest: [number, number]; wide: number }> = {
  queen: { wind: 0.62, speed: 22, harm: 14, rest: [0.8, 1.4], wide: 1.75 },
  king: { wind: 0.85, speed: 0, harm: 16, rest: [1.1, 1.7], wide: 1.85 },
  bishop: { wind: 0.65, speed: 17, harm: 9, rest: [1.2, 2.1], wide: 1.5 },
  rook: { wind: 0.7, speed: 17, harm: 10, rest: [1.2, 2.1], wide: 1.6 },
  knight: { wind: 0.7, speed: 0, harm: 10, rest: [1.3, 2.2], wide: 1.5 },
};
/** Seconds after she starts crying: the king drops into view, lands, and the last part begins. */
const ARRIVAL = { drop: 2.6, land: 4.3, court: 5.2, begin: 6.6 };
/** The jump cue comes this long before he lands; a jump lasts about 0.75 s. */
const CUE = 0.62;
const DIAGONAL: Cell[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AROUND = [...DIAGONAL, ...STRAIGHT];
const LEAPS: Cell[] = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIRS: Record<Kind, Cell[]> = { queen: AROUND, king: AROUND, bishop: DIAGONAL, rook: STRAIGHT, knight: LEAPS };
const HOME: Cell = [5, 4];
/** Seconds a jump takes, and the longest a piece holds back for a better line. */
const HOP = 0.55;
const PATIENCE = 1.4;
/** How fast a throw loses speed, and how far to either side a hero gets when dodging a line. */
const DRAG = 2.6;
const SIDESTEP = 3.4;
const { clamp, smoothstep, smootherstep, lerp } = THREE.MathUtils;

type Piece = {
  kind: Kind;
  white: boolean;
  root: THREE.Group;
  lean: THREE.Group;
  model: THREE.Object3D;
  foe: Slime;
  state: "away" | "drop" | "idle" | "wind" | "go" | "bind" | "down";
  t: number;
  wait: number;
  /** Squares it holds: its own, or every one on the way while it moves. */
  path: Cell[];
  from: THREE.Vector2;
  to: THREE.Vector2;
  time: number;
  /** Seconds of warning for the move it chose. */
  windup: number;
  /** Seconds it still waits for a line that meets the hero. */
  patience: number;
  /** Its part in a joint attack: cut off the ways out of another piece's line, or meet a thrown hero where they land. */
  job: { cover: Spot[] } | "catch" | null;
  tilt: THREE.Vector3;
  tiltV: THREE.Vector3;
  squash: number;
};
type Phase = "sleep" | "first" | "second" | "cry" | "royal" | "done";

const placeOf = ([i, j]: Cell, out: THREE.Vector2) => out.set(BOARD.x - HALF + (i + 0.5) * CELL, BOARD.z - HALF + (j + 0.5) * CELL);
const onBoard = (i: number, j: number) => i >= 0 && j >= 0 && i < 8 && j < 8;
/** The corner where the causeway arrives is black, as in real chess. */
export const isBlack = (i: number, j: number) => (i + j) % 2 === 0;

export function createChess(scene: THREE.Object3D, file: THREE.Object3D, world: World, on: ChessHooks) {
  const floor = world.height(BOARD.x, BOARD.z);
  const take = (name: string) => {
    const o = file.getObjectByName(name)!;
    o.position.set(0, 0, 0);
    return o;
  };
  /** The black side is the same model in other paint. Done before the paint moves into the vertices. */
  const INK: Record<string, string> = { Ivory: "#34303f", Trim: "#17141f", Gold: "#a58ad8", Glow: "#ff4a3a" };
  const blacken = (o: THREE.Object3D) => {
    const copy = o.clone(true);
    copy.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      if (INK[mat.name]) mat.color.set(INK[mat.name]!);
      m.material = mat;
    });
    return copy;
  };
  const set = new THREE.Group();
  const models = {
    queen: take("Queen"), king: take("King"), pawn: take("Pawn"),
    white: { bishop: take("Bishop"), rook: take("Rook"), knight: take("Knight") },
    black: { bishop: blacken(take("Bishop")), rook: blacken(take("Rook")), knight: blacken(take("Knight")) },
  };
  const darkPawn = blacken(models.pawn);
  set.add(models.queen, models.king, models.pawn, darkPawn, ...Object.values(models.white), ...Object.values(models.black));
  toon(set, false, true);
  coarsen(set, 24);

  // ---- a guard of pawns around the edge, open at the corner where the causeway arrives
  const dressing = new THREE.Group();
  scene.add(dressing);
  const put = new THREE.Object3D();
  const posts: [number, number][] = [];
  const edge = HALF + 1.9;
  for (const k of [2, 4, 6]) posts.push([(k + 0.5) * CELL - HALF, -edge], [-edge, (k + 0.5) * CELL - HALF]);
  for (const k of [1, 3, 5, 7]) posts.push([(k + 0.5) * CELL - HALF, edge], [edge, (k + 0.5) * CELL - HALF]);
  for (const [pawn, odd] of [[models.pawn, 0], [darkPawn, 1]] as const) {
    const mine = posts.filter((_, n) => n % 2 === odd);
    pawn.updateMatrixWorld(true);
    pawn.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const geometry = o.geometry as THREE.BufferGeometry;
      addLow(geometry, 0.35, 0.02);
      const rows = new THREE.InstancedMesh(geometry, o.material as THREE.Material, mine.length);
      mine.forEach(([x, z], n) => {
        put.position.set(x, world.height(BOARD.x + x, BOARD.z + z) - floor, z);
        put.scale.setScalar(0.85);
        put.updateMatrix();
        rows.setMatrixAt(n, put.matrix);
      });
      rows.position.set(BOARD.x, floor, BOARD.z);
      rows.castShadow = rows.receiveShadow = true;
      byDistance(rows, 0);
      dressing.add(rows);
    });
  }
  for (const [x, z] of posts) world.solids.push({ x: BOARD.x + x, z: BOARD.z + z, r: 0.72, top: floor + 1.7 });

  // ---- pieces
  const pieces: Piece[] = [];
  const add = (kind: Kind, white: boolean, model: THREE.Object3D) => {
    const root = new THREE.Group();
    const lean = new THREE.Group();
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) release(o.geometry);
    });
    lean.add(model);
    root.add(lean);
    root.visible = false;
    scene.add(root);
    const royal = kind === "queen" || kind === "king";
    const foe = on.enlist(root, royal ? 2.4 : 2.1, royal ? CHESS[kind] : CHESS.guard, royal, kind === "rook" ? 3.1 : 3.6);
    const p: Piece = { kind, white, root, lean, model, foe, state: "away", t: 0, wait: 0, path: [], from: new THREE.Vector2(), to: new THREE.Vector2(), time: 1, windup: 1, patience: PATIENCE, job: null, tilt: new THREE.Vector3(), tiltV: new THREE.Vector3(), squash: 0 };
    pieces.push(p);
    return p;
  };
  const queen = add("queen", true, models.queen);
  const king = add("king", true, models.king);
  for (const kind of ["bishop", "rook", "knight"] as const) {
    add(kind, true, models.white[kind]);
    add(kind, false, models.black[kind]);
  }
  const guards = pieces.slice(2);
  const joint = (o: THREE.Object3D, name: string) => o.getObjectByName(name)!;
  const faces = [
    { piece: queen, head: joint(models.queen, "QueenHead"), left: joint(models.queen, "QueenBrowL"), right: joint(models.queen, "QueenBrowR") },
    { piece: king, head: joint(models.king, "KingHead"), left: joint(models.king, "KingBrowL"), right: joint(models.king, "KingBrowR") },
  ].map((f) => ({ ...f, rest: f.left.position.y, mood: 0 }));

  // ---- lit squares: one plane over the board, one texel a square
  const lamps = new Uint8Array(64 * 4);
  const lampMap = new THREE.DataTexture(lamps, 8, 8);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms: { uMap: { value: lampMap }, uT: { value: 0 } },
      vertexShader: "varying vec2 vC; void main() { vC = (position.xz / " + (HALF * 2).toFixed(1) + " + 0.5) * 8.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec2 vC; uniform sampler2D uMap; uniform float uT;
        void main() {
          vec4 lamp = texelFetch(uMap, ivec2(clamp(vC, 0.0, 7.99)), 0);
          if (lamp.a < 0.01) discard;
          vec2 q = abs(fract(vC) - 0.5) * 2.0;
          float rim = smoothstep(0.80, 0.93, max(q.x, q.y));
          float beat = 0.85 + 0.15 * sin(uT * 14.0);
          gl_FragColor = vec4(mix(lamp.rgb, vec3(1.0, 0.95, 0.85), rim * 0.45), lamp.a * (0.78 + 0.22 * rim) * beat);
          #include <colorspace_fragment>
        }`,
    }),
  );
  glow.position.set(BOARD.x, floor + 0.06, BOARD.z);
  glow.visible = false;
  scene.add(glow);
  const RED = [235, 22, 8];
  const GOLD = [255, 196, 60];
  const AMBER = [255, 120, 8];
  /** The leading attack is red, its helpers amber, so a joint attack can be read at a glance. */
  const inkOf = (p: Piece) => (p.job ? AMBER : RED);
  const light = (i: number, j: number, [r, g, b]: number[], a: number) => {
    const k = (j * 8 + i) * 4;
    if (!onBoard(i, j) || lamps[k + 3]! >= a * 255) return;
    lamps.set([r!, g!, b!, a * 255], k);
  };
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 18),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: "varying vec3 vP, vN, vV; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vV; uniform float uA, uT;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          vec2 g = floor(vec2(atan(vP.x, vP.z) * 3.8197, vP.y * 6.0 - uT * 0.5));
          float check = mod(g.x + g.y, 2.0);
          gl_FragColor = vec4(mix(vec3(1.0, 0.75, 0.25), vec3(1.0, 0.97, 0.85), rim), (rim * 0.75 + check * 0.09 + 0.03) * uA);
          #include <colorspace_fragment>
        }`,
    }),
  );
  shell.visible = false;
  scene.add(shell);

  // ---- once the fight is on, a wall of light keeps everyone on the board
  const cage = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).rotateY(Math.PI / 4).scale(Math.SQRT2, 1, Math.SQRT2).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: "varying vec3 vP; varying float vFar; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying float vFar; uniform float uA, uT;
        void main() {
          float along = (abs(vP.x) > 0.999 ? vP.z : vP.x) * 16.0;
          vec2 g = vec2(along, vP.y * 5.0 - uT * 0.35);
          float check = mod(floor(g.x) + floor(g.y), 2.0);
          float fade = (1.0 - vP.y) * (1.0 - vP.y);
          float foot = smoothstep(0.08, 0.0, vP.y);
          // the camera often stands right behind it
          gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.15), vec3(1.0, 0.92, 0.65), foot), (check * 0.3 + 0.16 + foot * 0.6) * fade * uA * smoothstep(1.5, 9.0, vFar));
          #include <colorspace_fragment>
        }`,
    }),
  );
  cage.position.set(BOARD.x, floor, BOARD.z);
  cage.scale.set(HALF + 0.6, 5, HALF + 0.6);
  cage.visible = false;
  scene.add(cage);

  // ---- state
  let phase: Phase = "sleep";
  let t = 0;
  let clock = 0;
  let revived = false;
  let binding: { by: Piece; whom: Piece; t: number } | null = null;
  /** Bounces so far in this throw, seconds since the last one. */
  let chain = 0;
  let since = 0;
  let cued = false;
  let leapt = 0;
  let judged = false;
  const v = new THREE.Vector2();
  const w = new THREE.Vector2();
  const aim = new THREE.Vector2();
  const aimed = new THREE.Vector2();
  const at = new THREE.Vector3();
  const vel3 = new THREE.Vector3();

  const alive = (p: Piece) => p.state !== "away" && p.state !== "down";
  const taken = (i: number, j: number, but?: Piece) => pieces.some((p) => p !== but && p.state !== "away" && p.path.some(([a, b]) => a === i && b === j));
  const cap = () => (phase === "royal" ? CHESS.royalBounces : CHESS.bounces);
  const stand = (p: Piece, cell: Cell) => {
    p.path = [cell];
    placeOf(cell, p.to);
    p.root.position.set(p.to.x, floor, p.to.y);
  };
  const rest = (p: Piece) => {
    const [a, b] = MOVES[p.kind].rest;
    // with the whole court on the board everyone waits longer, or nobody could breathe
    const calm = p.kind === "queen" ? (phase === "second" ? 0.65 : 1) : phase === "royal" && p.kind !== "king" ? 1.9 : 1;
    p.wait = lerp(a, b, Math.random()) * calm;
  };
  /** A piece falls from the sky onto a free square of its color, away from the hero. */
  const summon = (p: Piece, hero: THREE.Vector3, delay: number, targetable: boolean) => {
    const free: Cell[] = [];
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        if (taken(i, j) || (p.kind === "bishop" && isBlack(i, j) === p.white)) continue;
        if (placeOf([i, j], v).distanceTo(w.set(hero.x, hero.z)) > 5) free.push([i, j]);
      }
    stand(p, free[Math.floor(Math.random() * free.length)]!);
    p.state = "drop";
    p.job = null;
    p.t = -delay;
    p.tilt.set(0, 0, 0);
    p.tiltV.set(0, 0, 0);
    p.foe.hp = p.foe.max;
    p.foe.curse = 0;
    p.foe.hidden = !targetable;
    p.root.visible = false;
  };
  const fall = (p: Piece) => {
    p.state = "away";
    p.path = [];
    p.foe.hp = p.foe.curse = 0;
    p.root.visible = false;
    on.spark(at.copy(p.root.position).setY(floor + 1.4), 34, p.white ? "#fff3da" : "#4a4360", 5, 1.7, 9);
    on.ring(3, p.root.position, p.white ? "#ffe2a0" : "#8a6bff");
    on.sound("stone");
  };
  const reset = () => {
    phase = "sleep";
    t = chain = 0;
    revived = false;
    binding = null;
    for (const p of pieces) {
      p.state = "away";
      p.path = [];
      p.root.visible = false;
      p.foe.hidden = true;
      p.foe.hp = p === queen ? p.foe.max : 0;
      p.foe.curse = 0;
      p.tilt.set(0, 0, 0);
    }
    queen.state = "idle";
    queen.root.visible = true;
    stand(queen, HOME);
  };

  /** How fast the hero is turning, radians a second, smoothed. */
  let turning = 0;
  let heading = 0;
  const watch = (dt: number, vel: THREE.Vector3) => {
    if (Math.hypot(vel.x, vel.z) < 1) return void (turning *= Math.exp(-dt * 6));
    const now = Math.atan2(vel.x, vel.z);
    const bend = clamp(Math.atan2(Math.sin(now - heading), Math.cos(now - heading)) / Math.max(dt, 1e-3), -3, 3);
    heading = now;
    turning += (bend - turning) * (1 - Math.exp(-dt * 5));
  };
  /** Where the hero will be in `s` seconds if they keep running and turning the way they do now. */
  const foresee = (hero: THREE.Vector3, vel: THREE.Vector3, s: number, out: THREE.Vector2) => {
    if (chain) {
      // thrown: the speed wears off in the air
      const k = (1 - Math.exp(-DRAG * s)) / DRAG;
      return out.set(clamp(hero.x + vel.x * k, BOARD.x - HALF, BOARD.x + HALF), clamp(hero.z + vel.z * k, BOARD.z - HALF, BOARD.z + HALF));
    }
    const pace = Math.hypot(vel.x, vel.z);
    // the chord of the arc they are on
    const half = (turning * s) / 2;
    const chord = pace * s * (Math.abs(half) > 1e-3 ? Math.sin(half) / half : 1);
    const dir = Math.atan2(vel.x, vel.z) + half;
    return out.set(clamp(hero.x + Math.sin(dir) * chord, BOARD.x - HALF, BOARD.x + HALF), clamp(hero.z + Math.cos(dir) * chord, BOARD.z - HALF, BOARD.z + HALF));
  };
  const haste = (p: Piece) => {
    const angry = p === queen && phase === "second";
    // the hero is in the air already, so a catch needs less warning
    return { wind: (angry ? 0.7 : 1) * (p.job === "catch" ? 0.65 : 1), speed: angry ? 1.25 : 1 };
  };
  const slideTime = (p: Piece, far: number) => far / (MOVES[p.kind].speed * haste(p).speed) + 0.12;
  /** Share of a slide that is done at share k of its time. */
  const slid = (k: number) => 1 - (1 - k) ** 1.6;

  const ready = (p: Piece) => p.state === "idle" && binding?.by !== p;
  const moving = () => pieces.filter((q) => q.state === "wind" || q.state === "go").length;
  const room = () => (phase === "royal" ? 3 : 2) - moving();
  /** The free piece whose move fits the job best takes it, almost at once. Nobody goes when no move fits. */
  const ask = (but: Piece, hero: THREE.Vector3, vel: THREE.Vector3, job: Piece["job"], delay: number) => {
    let mate: Piece | null = null;
    let least = 0;
    for (const q of pieces) {
      if (q === but || !ready(q)) continue;
      const before = q.job;
      q.job = job;
      const spare = MOVES[q.kind].wide + 0.3 - search(q, hero, vel).gap;
      q.job = before;
      if (spare <= least) continue;
      least = spare;
      mate = q;
    }
    if (!mate) return;
    mate.job = job;
    mate.wait = delay;
    mate.patience = 0;
  };
  /** One piece attacks, another closes the squares the hero would dodge to. */
  const callCover = (p: Piece, hero: THREE.Vector3, vel: THREE.Vector3) => {
    if (room() <= 0 || p.job) return;
    foresee(hero, vel, MOVES[p.kind].wind + 0.35, aim);
    v.copy(p.to).sub(p.from).normalize();
    const cover: Spot[] = [[aim.x - v.y * SIDESTEP, aim.y + v.x * SIDESTEP], [aim.x + v.y * SIDESTEP, aim.y - v.x * SIDESTEP]];
    const open = cover.filter(([x, z]) => Math.abs(x - BOARD.x) < HALF && Math.abs(z - BOARD.z) < HALF);
    if (open.length) ask(p, hero, vel, { cover: open }, 0.2);
  };

  /** The move that meets the hero where they are about to be, and by how much it misses. Every piece looks ahead like this. */
  const search = (p: Piece, hero: THREE.Vector3, vel: THREE.Vector3) => {
    const { speed, wide } = MOVES[p.kind];
    const wind = MOVES[p.kind].wind * haste(p).wind;
    const [ci, cj] = p.path[0]!;
    let best: Cell[] | null = null;
    let least = Infinity;
    let closest = Infinity;
    placeOf([ci, cj], v);
    for (const [di, dj] of DIRS[p.kind]) {
      const path: Cell[] = [[ci, cj]];
      for (let n = 1; n <= (speed ? 7 : 1); n++) {
        const i = ci + di * n;
        const j = cj + dj * n;
        if (!onBoard(i, j) || taken(i, j, p)) break;
        path.push([i, j]);
        placeOf([i, j], w);
        // smallest gap between the two at any moment of the slide; a jump only counts where it lands
        const time = speed ? slideTime(p, w.distanceTo(v)) : HOP;
        let gap = Infinity;
        for (let k = speed ? 0 : 1; k <= 1; k += 0.1) {
          const e = speed ? slid(k) : 1;
          const x = v.x + (w.x - v.x) * e;
          const z = v.y + (w.y - v.y) * e;
          if (p.job && p.job !== "catch") for (const [cx, cz] of p.job.cover) gap = Math.min(gap, Math.hypot(x - cx, z - cz));
          else gap = Math.min(gap, foresee(hero, vel, wind + time * k, aim).distanceTo(aimed.set(x, z)));
        }
        closest = Math.min(closest, gap);
        // any line that hits is as good as the next, so a slide may be one square or the whole board
        // and when no line hits, it closes in for the next turn
        const cost = (gap <= wide ? wide : wide + 2 + foresee(hero, vel, wind + time + 0.8, aim).distanceTo(w)) + Math.random() * 0.7;
        if (cost >= least) continue;
        least = cost;
        best = [...path];
      }
    }
    return { best: best as Cell[] | null, gap: closest };
  };
  const plan = (p: Piece, hero: THREE.Vector3, vel: THREE.Vector3) => {
    const { speed, wide } = MOVES[p.kind];
    const { best, gap } = search(p, hero, vel);
    if (!best) {
      p.job = null;
      return void (p.wait = 0.4);
    }
    // no line meets the hero yet: hold on a little for a better one, then move closer anyway
    if (gap > wide && p.patience > 0) {
      p.patience -= 0.1;
      p.wait = 0.1;
      return;
    }
    p.patience = PATIENCE;
    p.path = best;
    placeOf(best[0]!, p.from);
    placeOf(best.at(-1)!, p.to);
    p.time = speed ? slideTime(p, p.from.distanceTo(p.to)) : HOP;
    p.windup = MOVES[p.kind].wind * haste(p).wind;
    p.state = "wind";
    p.t = 0;
    callCover(p, hero, vel);
  };

  /** Throw the hero along (x, z), bent toward another piece in that direction so throws can chain. */
  const toss = (hero: THREE.Vector3, x: number, z: number, amount: number, but?: Piece) => {
    if (chain >= cap() || (chain && since < 0.18)) return;
    let len = Math.hypot(x, z) || 1;
    x /= len;
    z /= len;
    let near = 13;
    let bx = 0;
    let bz = 0;
    for (const p of pieces) {
      if (p === but || !alive(p) || p.state === "drop") continue;
      const dx = p.root.position.x - hero.x;
      const dz = p.root.position.z - hero.z;
      const d = Math.hypot(dx, dz);
      if (d > near || d < 2 || (dx * x + dz * z) / d < 0.5) continue;
      near = d;
      bx = dx / d;
      bz = dz / d;
    }
    x += bx * 1.2;
    z += bz * 1.2;
    len = Math.hypot(x, z) || 1;
    if (!on.toss(x / len, z / len, chain ? 7 : 9, amount, !chain) || phase === "sleep") return;
    chain++;
    since = 0;
    on.shake(0.3);
    on.ring(2.4, hero, "#ffd27a");
    on.spark(at.copy(hero).setY(hero.y + 0.9), 14, "#ffe2a0", 4.5, 1.2, 6);
    on.sound("stone");
    // a partner runs to where the hero comes down
    if (chain < cap() && room() > 0) {
      vel3.set((x / len) * 21, 0, (z / len) * 21);
      ask(but ?? queen, hero, vel3, "catch", 0);
    }
    if (chain > 1) on.note(at.copy(hero).setY(hero.y + 2), `Terpental ${chain}×`, "#ffd27a");
  };
  const away2 = (p: Piece, hero: THREE.Vector3) => v.set(hero.x - p.root.position.x, hero.z - p.root.position.z);

  /** Fly on until the ground: other pieces and the board's edge throw the hero again. */
  const stepChain = (dt: number, hero: THREE.Vector3, vel: THREE.Vector3, air: number) => {
    since += dt;
    if (!chain) return;
    if (air < 0.05 && since > 0.15) {
      chain = 0;
      return on.landed();
    }
    for (const p of pieces) {
      if (!alive(p) || p.state === "drop" || air > 3) continue;
      if (away2(p, hero).length() < MOVES[p.kind].wide) toss(hero, v.x, v.y, 4, p);
      if (!chain) return;
    }
    const x = hero.x - BOARD.x;
    const z = hero.z - BOARD.z;
    const wall = HALF - 0.4;
    if (Math.max(Math.abs(x), Math.abs(z)) <= wall) return;
    hero.x = BOARD.x + clamp(x, -wall, wall);
    hero.z = BOARD.z + clamp(z, -wall, wall);
    const outX = Math.abs(x) > wall && x * vel.x > 0;
    const outZ = Math.abs(z) > wall && z * vel.z > 0;
    if (!outX && !outZ) return;
    if (chain < cap() && since >= 0.18) toss(hero, outX ? -vel.x : vel.x, outZ ? -vel.z : vel.z, 3);
    else {
      if (outX) vel.x *= -0.4;
      if (outZ) vel.z *= -0.4;
    }
  };

  const strikeLanding = (p: Piece, hero: THREE.Vector3, air: number) => {
    const wide = p === king ? CELL * 1.5 : CELL * 0.6;
    on.shake(p === king ? 0.35 : 0.2);
    on.ring(p === king ? 7.5 : 3, p.root.position, "#ffb35c");
    on.spark(at.copy(p.root.position).setY(floor + 0.2), p === king ? 40 : 18, "#ffe2a0", p === king ? 7 : 4, 1.3, 9);
    on.sound(p === king ? "boom" : "stone");
    if (Math.max(Math.abs(hero.x - p.root.position.x), Math.abs(hero.z - p.root.position.z)) > wide) return;
    if (air > 0.5 && !chain) return on.dodged();
    away2(p, hero);
    toss(hero, v.x || 0.01, v.y, MOVES[p.kind].harm, p);
  };

  const stepPiece = (p: Piece, dt: number, hero: THREE.Vector3, vel: THREE.Vector3, air: number, held: boolean) => {
    const { harm, wide } = MOVES[p.kind];
    const pos = p.root.position;
    let leanX = 0;
    let leanZ = 0;
    p.t += dt;
    p.squash *= Math.exp(-dt * 9);
    if (p.state === "drop") {
      p.root.visible = p.t > 0;
      const k = clamp(p.t / 0.55, 0, 1);
      pos.y = floor + 16 * (1 - k * k);
      light(...p.path[0]!, GOLD, 0.7 * smoothstep(p.t, -0.6, 0));
      if (k >= 1) {
        p.state = "idle";
        p.squash = 0.3;
        rest(p);
        p.wait += 0.4;
        on.spark(at.copy(pos).setY(floor + 0.2), 22, p.white ? "#fff3da" : "#8a6bff", 5, 1.3, 8);
        on.ring(3, pos, p.white ? "#ffe2a0" : "#8a6bff");
        on.sound("stone");
        on.shake(0.15);
      }
    } else if (p.state === "idle") {
      if (held || binding?.by === p || phase === "cry") return finish();
      p.wait -= dt;
      if (p.wait <= 0 && room() > 0) plan(p, hero, vel);
    } else if (p.state === "wind") {
      const k = clamp(p.t / p.windup, 0, 1);
      const [i, j] = p.path.at(-1)!;
      if (MOVES[p.kind].speed) p.path.slice(1).forEach(([a, b], n) => light(a, b, inkOf(p), smoothstep(k * p.path.length, n * 0.6, n * 0.6 + 1) * 0.8));
      else {
        light(i, j, inkOf(p), 0.9 * k);
        if (p === king) for (const [a, b] of AROUND) light(i + a, j + b, inkOf(p), 0.55 * k);
      }
      v.copy(p.to).sub(p.from).normalize();
      leanX = -v.x * 0.2 * k;
      leanZ = -v.y * 0.2 * k;
      if (k >= 1) {
        p.state = "go";
        p.t = 0;
        on.sound(MOVES[p.kind].speed ? "slide" : "leap");
      }
    } else if (p.state === "go") {
      const k = clamp(p.t / p.time, 0, 1);
      const [i, j] = p.path.at(-1)!;
      v.copy(p.to).sub(p.from);
      const len = v.length();
      if (MOVES[p.kind].speed) {
        const e = slid(k);
        pos.x = p.from.x + v.x * e;
        pos.z = p.from.y + v.y * e;
        leanX = (v.x / len) * 0.26 * (1 - k);
        leanZ = (v.y / len) * 0.26 * (1 - k);
        for (const [a, b] of p.path.slice(1)) light(a, b, inkOf(p), 0.8 * (1 - k * 0.7));
        if (Math.random() < dt * 60) on.spark(at.set(pos.x, floor + 0.15, pos.z), 2, p.white ? "#fff3da" : "#6a5a90", 2, 0.9, 5);
        const dirX = v.x / len;
        const dirZ = v.y / len;
        if (k < 0.97 && air < 3 && away2(p, hero).length() < wide) {
          const d = v.length() || 1;
          toss(hero, (v.x / d) * 0.8 + dirX * 0.7, (v.y / d) * 0.8 + dirZ * 0.7, chain ? 4 : harm, p);
        }
      } else {
        const e = smoothstep(k, 0, 1);
        pos.set(p.from.x + v.x * e, floor + Math.sin(k * Math.PI) * (p === king ? 3.2 : 5), p.from.y + v.y * e);
        leanX = (v.x / len) * 0.3 * Math.cos(k * Math.PI);
        leanZ = (v.y / len) * 0.3 * Math.cos(k * Math.PI);
        light(i, j, inkOf(p), 0.9);
        if (p === king) for (const [a, b] of AROUND) light(i + a, j + b, inkOf(p), 0.55);
      }
      if (k >= 1 && p.state === "go") {
        p.state = "idle";
        p.job = null;
        p.path = [p.path.at(-1)!];
        pos.set(p.to.x, floor, p.to.y);
        p.squash = MOVES[p.kind].speed ? 0.1 : 0.3;
        rest(p);
        if (!MOVES[p.kind].speed) strikeLanding(p, hero, air);
      }
    } else if (p.state === "down") {
      leanX = 1.5;
    }
    finish();

    function finish() {
      const soft = p.state === "down" ? 5 : 13;
      p.tilt.x = follow(p.tilt.x, leanX, p.tiltV, "x", soft, dt);
      p.tilt.z = follow(p.tilt.z, leanZ, p.tiltV, "z", soft, dt);
      p.lean.rotation.set(p.tilt.z, 0, -p.tilt.x);
      // a toppled piece rests on the rim of its base
      p.lean.position.y = p.state === "down" ? Math.sin(Math.min(Math.abs(p.tilt.x), 1.57)) * 1.1 : 0;
      const flash = p.foe.flash > 0 ? 1.06 : 1;
      p.foe.flash -= dt;
      p.lean.scale.set((1 + p.squash * 0.5) * flash, (1 - p.squash) * flash, (1 + p.squash * 0.5) * flash);
      if (p.state === "down" || p.state === "away") return;
      const other = binding?.by === p ? binding.whom.root.position : hero;
      const to = Math.atan2(other.x - pos.x, other.z - pos.z) - p.model.rotation.y;
      p.model.rotation.y += Math.atan2(Math.sin(to), Math.cos(to)) * (1 - Math.exp(-dt * 6));
    }
  };

  /** Stop a move that has only been announced; one under way finishes on its square. */
  const cancel = (p: Piece) => {
    if (p.state !== "wind") return;
    p.state = "idle";
    p.job = null;
    p.path = [p.path[0]!];
    rest(p);
  };

  const stepCry = (dt: number, hero: THREE.Vector3, air: number) => {
    // she first comes to a stop
    if (queen.state !== "idle") return;
    const before = t;
    t += dt;
    const past = (s: number) => before < s && t >= s;
    if (t < ARRIVAL.land && Math.random() < dt * 26) {
      const side = Math.random() < 0.5 ? -1 : 1;
      queen.model.localToWorld(at.set(side * 0.16, 2.92, 0.42));
      on.spark(at, 1, "#8fd4ff", 1, 1, 9);
    }
    if (past(0.05) || past(1.3)) on.sound("sob");
    if (past(1.5)) on.say("Raja mendengar tangisannya. Dia akan melompat ke papan!", 3);
    const warn = smoothstep(t, 1.8, ARRIVAL.land - 0.3) * (1 - smoothstep(t, ARRIVAL.land + 0.1, ARRIVAL.land + 0.6));
    if (warn > 0) for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) light(i, j, RED, warn * 0.85);
    if (past(ARRIVAL.drop)) {
      const spots: Cell[] = [[3, 3], [4, 3], [3, 4], [2, 3]];
      stand(king, spots.find(([i, j]) => !taken(i, j))!);
      // "bind" keeps him out of the usual turn while he falls
      king.state = "bind";
      king.root.visible = true;
      king.foe.hp = king.foe.max;
      king.foe.hidden = true;
      cued = judged = false;
      leapt = 0;
      on.sound("roar");
    }
    if (t >= ARRIVAL.drop && t < ARRIVAL.land) {
      const k = (t - ARRIVAL.drop) / (ARRIVAL.land - ARRIVAL.drop);
      king.root.position.y = floor + 42 * (1 - k ** 2.4);
      const dist = Math.max(Math.abs(hero.x - BOARD.x), Math.abs(hero.z - BOARD.z));
      if (!cued && t >= ARRIVAL.land - CUE) {
        cued = true;
        if (dist < HALF + 1) on.cue();
      }
    }
    // a little grace around the impact: being off the ground at any point of it counts
    if (t > ARRIVAL.land - 0.05 && !judged) leapt = Math.max(leapt, air);
    if (past(ARRIVAL.land)) {
      king.root.position.y = floor;
      king.squash = 0.35;
      on.shake(1.1);
      on.sound("boom");
      for (const r of [8, 15, 24]) on.ring(r, king.root.position, "#ffb35c");
      on.spark(at.copy(king.root.position).setY(floor + 0.3), 110, "#ffe2a0", 13, 2.2, 10);
    }
    if (!judged && t >= ARRIVAL.land + 0.12) {
      judged = true;
      if (Math.max(Math.abs(hero.x - BOARD.x), Math.abs(hero.z - BOARD.z)) < HALF + 1) {
        if (leapt > 0.35) on.dodged();
        else on.crush();
      }
      if (phase !== "cry") return;
    }
    if (past(ARRIVAL.court)) {
      on.sound("dawn");
      on.say("Ratu pulih! Hanya Raja dan Ratu yang bisa diserang.", 4);
      guards.forEach((p, n) => summon(p, hero, 0.15 * n, false));
    }
    if (t > ARRIVAL.court) queen.foe.hp = Math.max(queen.foe.hp, queen.foe.max * smootherstep(t, ARRIVAL.court, ARRIVAL.begin - 0.1));
    if (t >= ARRIVAL.begin) {
      phase = "royal";
      queen.foe.hp = queen.foe.max;
      for (const p of [queen, king]) {
        p.state = "idle";
        p.foe.hidden = false;
        rest(p);
      }
    }
  };

  const NAME = { queen: "Ratu", king: "Raja" } as Record<Kind, string>;
  const stepBinding = (dt: number) => {
    if (!binding) return;
    const { by, whom } = binding;
    // finishes the move under way first
    if (by.state === "wind" || by.state === "go") return;
    by.state = "bind";
    binding.t += dt;
    const k = clamp(binding.t / CHESS.revive, 0, 1);
    light(...by.path[0]!, GOLD, 0.8);
    light(...whom.path[0]!, GOLD, 0.35 + 0.55 * k);
    // a stream of light from one to the other
    if (Math.random() < dt * 70) {
      const s = Math.random();
      at.lerpVectors(by.root.position, whom.root.position, s).setY(floor + 1.8 * (1 - s) + 0.4 + Math.sin(s * Math.PI) * 1.6);
      on.spark(at, 1, Math.random() < 0.5 ? "#ffd34d" : "#fffbe6", 0.5, 1.3, -1);
    }
    if (k < 1) return;
    revived = true;
    binding = null;
    by.foe.hp = whom.foe.hp = Math.ceil(by.foe.hp / 2);
    by.state = whom.state = "idle";
    whom.foe.hidden = false;
    rest(by);
    rest(whom);
    whom.wait += 0.8;
    on.ring(6, whom.root.position, "#ffd34d");
    on.spark(at.copy(whom.root.position).setY(floor + 1.5), 60, "#ffd34d", 6, 1.7, 2);
    on.sound("dawn");
    on.say(`${NAME[whom.kind]} bangkit lagi! Kesehatan dibagi dua. Tidak ada kebangkitan kedua.`, 4);
  };
  const royalDown = (p: Piece) => {
    const other = p === queen ? king : queen;
    p.state = "down";
    p.path = [p.path.at(-1)!];
    placeOf(p.path[0]!, v);
    p.root.position.set(v.x, floor, v.y);
    p.foe.hp = p.foe.curse = 0;
    on.shake(0.5);
    on.sound("boom");
    on.spark(at.copy(p.root.position).setY(floor + 1.6), 60, "#fff3da", 7, 2, 8);
    // one of each kind leaves the board with a fallen royal
    for (const kind of ["bishop", "knight", "rook"]) {
      const lot = guards.filter((q) => q.kind === kind && alive(q));
      const lost = lot[Math.floor(Math.random() * lot.length)];
      if (lost) fall(lost);
    }
    if (other.foe.hp <= 0) {
      phase = "done";
      t = 0;
      binding = null;
      for (const q of guards) if (q.state !== "away") fall(q);
      return on.won();
    }
    if (revived) return on.say(`${NAME[p.kind]} tumbang! Habisi ${NAME[other.kind]}.`, 3);
    cancel(other);
    binding = { by: other, whom: p, t: 0 };
    on.say(`${NAME[other.kind]} menghidupkan ${NAME[p.kind]}! Kalahkan sebelum selesai.`, 4);
  };

  reset();
  return {
    get awake() {
      return phase !== "sleep" && phase !== "done";
    },
    get phase() {
      return phase;
    },
    get chain() {
      return chain;
    },
    pieces,
    queen,
    dressing,
    ground: floor,
    /** How far the camera looks up, 0..1: the king is on his way down. */
    get gaze() {
      return phase === "cry" && t > ARRIVAL.drop - 0.5 && t < ARRIVAL.land - 0.75 ? 1 : 0;
    },
    /** What the health bars say. */
    get bars() {
      const left = guards.filter(alive).length;
      const list = phase === "royal" || (phase === "cry" && t > ARRIVAL.land) ? [queen, king] : [queen];
      return list.map((p) => {
        let name = `${NAME[p.kind]} Catur`;
        if (binding?.whom === p) name = `${NAME[p.kind]} bangkit dalam ${Math.ceil(CHESS.revive - binding.t)}`;
        else if ((phase === "first" || phase === "second") && left) name += ` · kalahkan ${left} bidak dulu`;
        return { name, hp: Math.max(0, p.foe.hp / p.foe.max), shield: 0 };
      });
    },
    /** Health the queen cannot drop below in this part of the fight. */
    floor: (s: Slime) => (s !== queen.foe ? 0 : phase === "first" ? s.max * CHESS.rage : phase === "second" ? s.max * CHESS.cry : 0),
    /** Called after every hit on a piece. */
    struck(s: Slime, hero: THREE.Vector3) {
      const p = pieces.find((q) => q.foe === s)!;
      if (p !== queen && p !== king) {
        if (s.hp > 0) return;
        fall(p);
        if (!guards.some(alive)) on.say("Pelindung habis. Serang Ratu!", 2.5);
        return;
      }
      if (phase === "royal") return s.hp <= 0 ? royalDown(p) : undefined;
      if (p !== queen || s.hp > this.floor(s)) return;
      s.hidden = true;
      s.curse = 0;
      cancel(queen);
      if (phase === "first") {
        phase = "second";
        on.say("Ratu murka! Benteng, kuda, dan menteri hitam maju.", 3.5);
        on.sound("roar");
        on.shake(0.5);
        on.ring(8, queen.root.position, "#ff4a2a");
        guards.filter((q) => !q.white).forEach((q, n) => summon(q, hero, 0.4 + n * 0.3, true));
      } else {
        phase = "cry";
        t = 0;
        on.say("Ratu menangis...", 2);
      }
    },
    reset,
    /** Pieces are solid: walk around them. Nobody leaves the board while the fight lasts. */
    confine(hero: THREE.Vector3) {
      if (this.awake) {
        const wall = HALF - 0.35;
        hero.x = BOARD.x + clamp(hero.x - BOARD.x, -wall, wall);
        hero.z = BOARD.z + clamp(hero.z - BOARD.z, -wall, wall);
      }
      if (chain) return;
      for (const p of pieces) {
        if (!alive(p) || p.state === "go" || p.root.position.y > floor + 1 || !p.root.visible || hero.y > floor + 3) continue;
        const d = away2(p, hero).length();
        const min = MOVES[p.kind].wide - 0.35;
        if (d >= min) continue;
        hero.x = p.root.position.x + (v.x / (d || 1)) * min;
        hero.z = p.root.position.z + (v.y / (d || 1)) * min;
      }
    },
    /** One bite of time. */
    step(dt: number, hero: THREE.Vector3, vel: THREE.Vector3, air: number, held: boolean) {
      clock += dt;
      watch(dt, vel);
      lamps.fill(0);
      const off = Math.max(Math.abs(hero.x - BOARD.x), Math.abs(hero.z - BOARD.z));
      if (phase === "sleep") {
        stepPiece(queen, dt, hero, vel, air, true);
        if (off < HALF - 0.5 && air < 2 && !held) {
          phase = "first";
          rest(queen);
          queen.wait += 1;
          on.say("Papan terkunci! Ratu Catur memanggil menteri putih dan hitam.", 3.5);
          on.sound("roar");
          guards.filter((p) => p.kind === "bishop").forEach((p, n) => summon(p, hero, 0.3 + n * 0.35, true));
        }
      } else if (phase === "done") {
        t += dt;
        for (const p of [queen, king]) {
          stepPiece(p, dt, hero, vel, air, true);
          p.root.position.y = floor - smoothstep(t, 2, 5) * 2.5;
          if (t > 5) p.root.visible = false;
        }
      } else {
        for (const p of pieces) {
          if (p.state !== "away") stepPiece(p, dt, hero, vel, air, held);
          // a hit can knock out the last character, which sends everyone home
          if (!this.awake) break;
        }
        if (phase === "cry") stepCry(dt, hero, air);
        stepBinding(dt);
        if (this.awake) stepChain(dt, hero, vel, air);
        else chain = 0;
        if (phase === "first" || phase === "second") queen.foe.hidden = guards.some(alive);
        if (phase === "second" && Math.random() < dt * 24) on.spark(at.copy(queen.root.position).setY(floor + 0.4 + Math.random() * 2.6), 1, "#ff4a2a", 1, 1.1, -4);
      }
    },
    /** Once a frame: faces, the queen's shell and the lit squares. */
    effects(dt: number) {
      const ease = 1 - Math.exp(-dt * 7);
      for (const f of faces) {
        const crying = phase === "cry" && f.piece === queen && t < ARRIVAL.court;
        // 1 is furious, -1 is in tears
        const to = crying ? -1 : phase === "second" || phase === "royal" ? 1 : 0.15;
        f.mood += (to - f.mood) * ease;
        f.left.rotation.z = f.mood * 0.45;
        f.right.rotation.z = -f.mood * 0.45;
        f.left.position.y = f.right.position.y = f.rest - Math.max(0, f.mood) * 0.045;
        const sob = crying ? 0.42 + Math.abs(Math.sin(clock * 7)) * 0.1 : 0;
        f.head.rotation.x += (sob + Math.sin(clock * 1.7) * 0.03 - f.head.rotation.x) * ease;
      }
      const wall = cage.material.uniforms as { uA: { value: number }; uT: { value: number } };
      wall.uA.value += (Number(this.awake) - wall.uA.value) * ease;
      wall.uT.value = clock;
      cage.visible = wall.uA.value > 0.02;
      const shut = (phase === "first" || phase === "second") && queen.foe.hidden ? 1 : 0;
      const { uA, uT } = shell.material.uniforms as { uA: { value: number }; uT: { value: number } };
      uA.value += (shut - uA.value) * ease;
      uT.value = clock;
      shell.visible = uA.value > 0.02;
      shell.position.copy(queen.root.position).setY(queen.root.position.y + 1.9);
      shell.scale.set(1.75, 2.35, 1.75);
      glow.visible = lamps.some((n, k) => k % 4 === 3 && n > 0);
      if (glow.visible) lampMap.needsUpdate = true;
      (glow.material.uniforms as { uT: { value: number } }).uT.value = clock;
    },
  };
}
