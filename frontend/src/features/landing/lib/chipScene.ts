import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/*
  WebGL layer of the hero diagram: the Takar chip (assets-src/chip.py) on a
  board, with cables carrying light pulses from every team into it.

  At rest the lens is so long that the view is practically orthographic: a point
  on the board lands on the same spot as its layout coordinate, and the HTML
  tiles can sit on top without projection. Scrolling through the pinned track
  opens the board to the full viewport and flies the camera
  along shotsFor(): close-ups first, then back out while the chip comes apart.
*/
export type Pt = [number, number];
export type ChipLayout = {
  w: number;
  h: number;
  hub: Pt;
  /** Side of the chip body, in layout units. */
  chip: number;
  strands: number;
  strandGap: number;
  cable: number;
  /** Close-up of the leads on the side where the cables arrive. */
  closeup: { look: [number, number, number]; azim: number };
  /** Exploded view: layer spacing, framing, and sideways shift (share of the width). */
  apart: { gap: number; span: number; pan: number; labels: "both" | "right" };
  sources: { id: string; route: Pt[] }[];
};
export type ChipPart = "Lid" | "Die" | "Frame" | "Base" | "Leads";
export type ChipOptions = {
  /** Label elements by layer; the scene positions them. */
  labels: Partial<Record<ChipPart, HTMLElement | null>>;
  threat: string;
  /** Scroll progress through the pinned track, 0 to 1. */
  progress: () => number;
  /** Reports the smoothed progress that was drawn. */
  onProgress: (p: number) => void;
  onLost: () => void;
};
export type ChipScene = { redraw: () => void; setPaused: (v: boolean) => void; setVisible: (v: boolean) => void; dispose: () => void };

/** Slab overhang around the layout box; matches -inset-x-[3%] -inset-y-[6%]. */
const PAD_X = 1.06;
const PAD_Y = 1.12;
const UNIT = 1 / 100;
const ELEV = THREE.MathUtils.degToRad(52);
const LOOP = 8;
/** Lens at rest, in degrees. */
const FLAT_FOV = 0.8;

/*
  Camera stops after the resting view. `look` is relative to the chip in chip
  sizes (x right, y up, z towards the viewer); `span` is how much of the scene
  fits the short side of the viewport, also in chip sizes.
*/
type Shot = { at: number; look: [number, number, number]; span: number; elev: number; azim: number; fov: number; pan?: number; labelled?: boolean };
const shotsFor = (l: ChipLayout): Shot[] => [
  { at: 0.2, look: [0, 0.03, 0.02], span: 1.75, elev: 40, azim: 24, fov: 26 },
  { at: 0.38, ...l.closeup, span: 0.62, elev: 24, fov: 32 },
  { at: 0.55, look: [0, 0.17, 0], span: 0.66, elev: 50, azim: 16, fov: 30 },
  { at: 0.78, look: [0, 0.5 * l.apart.gap + 0.1, 0], span: l.apart.span, elev: 23, azim: -30, fov: 26, pan: l.apart.pan, labelled: l.apart.labels === "both" },
  { at: 1, look: [0, 0.5 * l.apart.gap + 0.1, 0], span: l.apart.span, elev: 27, azim: -56, fov: 26, pan: l.apart.pan, labelled: l.apart.labels === "both" },
];
/** Progress at which the board fills the viewport. */
const OPEN_AT = 0.11;

/** Layers from the top: lift when open (times the gap), height at rest, half width, start of the move. */
const PARTS: { name: ChipPart; lift: number; y: number; half: number; from: number }[] = [
  { name: "Lid", lift: 1, y: 0.15, half: 0.31, from: 0.58 },
  { name: "Die", lift: 0.72, y: 0.105, half: 0.22, from: 0.61 },
  { name: "Frame", lift: 0.48, y: 0.108, half: 0.36, from: 0.63 },
  { name: "Base", lift: 0.23, y: 0.06, half: 0.5, from: 0.65 },
  { name: "Leads", lift: 0, y: 0.02, half: 0.6, from: 0.65 },
];

const FLOW = /* glsl */ `
  uniform float uTime, uRest, uGain, uSeed, uLen, uReveal, uFade;
  uniform vec3 uBlue, uAlert;
  // Pulses travel from the team (u = 0) to the chip (u = 1).
  float flow(float u) {
    float x = fract((u * uLen - uTime * 1.5) / 2.1 + uSeed);
    float pulse = pow(smoothstep(0.3, 0.9, x), 2.0) * (1.0 - smoothstep(0.9, 1.0, x));
    float blink = 0.16 + 0.12 * sin(uTime * 2.4 + uSeed * 6.283);
    return mix(blink + pulse, 0.6, uRest) * uGain;
  }
  // The alert colour runs back from the chip to the source.
  vec3 tint(float u) {
    return mix(uBlue, uAlert, smoothstep(1.0 - uReveal - 0.02, 1.0 - uReveal, u) * step(0.001, uReveal) * uFade);
  }
`;
const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Shifts an axis-aligned polyline sideways, keeping its corners square. */
function offset(points: Pt[], d: number): Pt[] {
  const normal = (a: Pt, b: Pt): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  };
  return points.map((p, i) => {
    const prev = points[i - 1];
    const next = points[i + 1];
    const a: Pt = prev ? normal(prev, p) : [0, 0];
    const b: Pt = next ? normal(p, next) : [0, 0];
    return [p[0] + (a[0] + b[0]) * d, p[1] + (a[1] + b[1]) * d];
  });
}

function ribbon(curve: THREE.Curve<THREE.Vector3>, width: number, y: number) {
  const n = 96;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    for (const s of [-1, 1]) {
      pos.push(p.x - t.z * s * width, y, p.z + t.x * s * width);
      uv.push(u, (s + 1) / 2);
    }
    if (i < n) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export async function createChipScene(host: HTMLElement, l: ChipLayout, { threat, labels, progress, onProgress, onLost }: ChipOptions): Promise<ChipScene> {
  // Throws when WebGL is unavailable; the caller then keeps the SVG diagram.
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  const scene = new THREE.Scene();
  let raf = 0;
  let disposed = false;
  let ro: ResizeObserver | undefined;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    ro?.disconnect();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
    });
    scene.environment?.dispose();
    renderer.domElement.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  try {
    const gltf = await new GLTFLoader().loadAsync("/landing-v3/chip.glb");

    renderer.toneMapping = THREE.NeutralToneMapping;
    scene.background = new THREE.Color("#0b1220");
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    scene.environmentIntensity = 0.75;
    room.dispose();
    pmrem.dispose();
    const key = new THREE.DirectionalLight("#dfe8ff", 2.2);
    key.position.set(-4, 7, 3);
    scene.add(key);

    const halfW = (l.w * PAD_X * UNIT) / 2;
    const halfH = (l.h * PAD_Y * UNIT) / 2;
    const camera = new THREE.PerspectiveCamera();
    scene.fog = new THREE.Fog("#0b1220", 1e4, 1e5);

    const world = ([x, y]: Pt, up = 0) => new THREE.Vector3((x - l.w / 2) * UNIT, up, ((y - l.h / 2) * UNIT) / Math.sin(ELEV));

    /* Chip */
    const size = l.chip * UNIT;
    const center = world(l.hub);
    const chip = gltf.scene;
    chip.scale.setScalar(size);
    chip.position.copy(center);
    scene.add(chip);
    const parts = PARTS.map((p) => ({ ...p, node: chip.getObjectByName(p.name), label: labels[p.name] }));
    let glow: THREE.MeshStandardMaterial | undefined;
    chip.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.name === "Glow") glow = o.material;
    });
    glow?.color.set("#0a1c5c");
    glow?.emissive.set("#3f74ff");

    /* Board traces fanning out from the chip: static, one draw call. */
    const seg: number[] = [];
    const line = (...pts: [number, number][]) => {
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!];
        seg.push(center.x + a[0], 0.002, center.z + a[1], center.x + b[0], 0.002, center.z + b[1]);
      }
    };
    const reach = Math.max(halfW, halfH) * 4;
    for (let i = -6; i <= 6; i++) {
      const o = i * 0.068 * size;
      const spread = i * 0.2 * size;
      const bend = 0.62 * size + (6 - Math.abs(i)) * 0.07 * size;
      const end = bend + Math.abs(spread - o);
      for (const s of [-1, 1]) {
        line([s * 0.6 * size, o], [s * bend, o], [s * end, spread], [s * reach, spread]);
        line([o, s * 0.6 * size], [o, s * bend], [spread, s * end], [spread, s * reach]);
      }
    }
    const traces = new THREE.BufferGeometry();
    traces.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
    scene.add(new THREE.LineSegments(traces, new THREE.LineBasicMaterial({ color: "#1c2a47" })));

    /* Light spilled on the board around the chip. */
    const spill = { uPower: { value: 0.5 } };
    const spillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size * 3.4, size * 3.4),
      new THREE.ShaderMaterial({
        uniforms: spill,
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          uniform float uPower;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(0.05, 0.16, 0.85) * pow(max(0.0, 1.0 - d), 2.2) * uPower, 1.0);
            #include <colorspace_fragment>
          }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    spillMesh.rotation.x = -Math.PI / 2;
    spillMesh.position.set(center.x, 0.003, center.z);
    scene.add(spillMesh);

    /* Cables */
    const shared = { uTime: { value: 0 }, uRest: { value: 0 }, uGain: { value: 1 }, uBlue: { value: new THREE.Color("#3d78ff") }, uAlert: { value: new THREE.Color("#ff5a1f") } };
    const alert = { uReveal: { value: 0 }, uFade: { value: 0 } };
    const quiet = { uReveal: { value: 0 }, uFade: { value: 0 } };
    const r = l.cable * UNIT;
    const sheath = new THREE.MeshStandardMaterial({ color: "#26344f", roughness: 0.45, metalness: 0.2 });
    const plug = new THREE.MeshStandardMaterial({ color: "#1a2336", roughness: 0.4, metalness: 0.3 });
    const collar = new THREE.MeshStandardMaterial({ color: "#d9a14a", roughness: 0.28, metalness: 1 });

    l.sources.forEach((s, si) => {
      for (let k = 0; k < l.strands; k++) {
        const pts = offset(s.route, (k - (l.strands - 1) / 2) * l.strandGap);
        // Stop at the leads instead of the chip centre.
        const last = pts[pts.length - 1]!;
        const before = pts[pts.length - 2]!;
        const horizontal = Math.abs(last[0] - before[0]) > Math.abs(last[1] - before[1]);
        const stop = l.chip * 0.63;
        pts[pts.length - 1] = horizontal
          ? [l.hub[0] + Math.sign(before[0] - last[0]) * stop, last[1]]
          : [last[0], l.hub[1] + Math.sign(before[1] - last[1]) * stop * Math.sin(ELEV)];

        const path = new THREE.CurvePath<THREE.Vector3>();
        let from = world(pts[0]!, r);
        for (let i = 1; i < pts.length; i++) {
          const corner = world(pts[i]!, r);
          const next = pts[i + 1];
          if (!next) {
            path.add(new THREE.LineCurve3(from, corner));
            break;
          }
          const to = world(next, r);
          const bend = Math.min(l.chip * 0.2 * UNIT, from.distanceTo(corner) / 2, corner.distanceTo(to) / 2);
          const a = corner.clone().add(from.clone().sub(corner).setLength(bend));
          const b = corner.clone().add(to.clone().sub(corner).setLength(bend));
          path.add(new THREE.LineCurve3(from, a));
          path.add(new THREE.QuadraticBezierCurve3(a, corner, b));
          from = b;
        }

        const uniforms = {
          ...shared,
          ...(s.id === threat ? alert : quiet),
          uSeed: { value: (si * 0.37 + k * 0.29) % 1 },
          uLen: { value: path.getLength() },
        };
        const light = (fragment: string) =>
          new THREE.ShaderMaterial({
            uniforms,
            vertexShader: VERT,
            fragmentShader: `${FLOW} varying vec2 vUv; void main() { ${fragment}\n#include <colorspace_fragment>\n}`,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });

        scene.add(new THREE.Mesh(new THREE.TubeGeometry(path, 160, r, 14), sheath));
        const core = new THREE.Mesh(
          new THREE.TubeGeometry(path, 160, r * 1.04, 14),
          light("float f = flow(vUv.x); gl_FragColor = vec4(tint(vUv.x) * f * 1.3 + vec3(0.35) * f * f, 1.0);"),
        );
        const halo = new THREE.Mesh(
          ribbon(path, r * 5.5, 0.004 + (si * l.strands + k) * 0.0002),
          light("float v = 1.0 - abs(vUv.y - 0.5) * 2.0; gl_FragColor = vec4(tint(vUv.x) * flow(vUv.x) * v * v * 0.5 * (1.0 - smoothstep(0.94, 1.0, vUv.x)), 1.0);"),
        );
        scene.add(halo, core);

        const end = path.getPointAt(1);
        const box = new THREE.Mesh(new RoundedBoxGeometry(horizontal ? r * 5 : r * 2.8, r * 2.6, horizontal ? r * 2.8 : r * 5, 3, r * 0.4), plug);
        box.position.set(end.x, r * 1.3, end.z);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.22, r * 1.22, r * 0.9, 24), collar);
        band.position.copy(path.getPointAt(1 - (r * 3) / path.getLength()));
        band.rotation.set(horizontal ? 0 : Math.PI / 2, 0, horizontal ? Math.PI / 2 : 0);
        scene.add(box, band);
      }

      // Socket at the far end; the HTML tile covers it until the camera moves.
      const wide = (l.strands - 1) * l.strandGap * UNIT + r * 6;
      const [p0, p1] = [s.route[0]!, s.route[1]!];
      const flat = Math.abs(p1[0] - p0[0]) > Math.abs(p1[1] - p0[1]);
      const socket = new THREE.Mesh(new RoundedBoxGeometry(flat ? r * 9 : wide, r * 4, flat ? wide / Math.sin(ELEV) : r * 9, 3, r * 0.7), plug);
      socket.position.copy(world(p0, r * 2));
      scene.add(socket);
    });

    /* Camera */
    const flow = host.closest<HTMLElement>(".lv-flow") ?? host;
    const rest = { width: 0, height: 0, insetX: 0, insetY: 0, view: 1 };
    const look = new THREE.Vector3();
    const anchor = new THREE.Vector3();
    const SHOTS = shotsFor(l);
    let shown = progress();
    const aim = () => {
      const { width, height } = rest;
      const next = SHOTS.findIndex((s) => shown <= s.at);
      const b = SHOTS[next < 0 ? SHOTS.length - 1 : next]!;
      const a = next > 0 ? SHOTS[next - 1]! : null;
      const k = THREE.MathUtils.smoothstep(shown, a?.at ?? 0, b.at);
      // Sizes and lens change by ratio, so the approach feels even.
      const ratio = (from: number, to: number) => from * (to / from) ** k;
      const span = (s: Shot) => {
        const fit = (s.span * size) / Math.min(1, width / height);
        // Leave room for a column of text on each side (names only below 1024px).
        const text = width < 1024 ? 185 : 250;
        return s.labelled ? Math.max(fit, (size * height * 1.82) / (width - 2 * text)) : fit;
      };
      const view = ratio(a ? span(a) : rest.view, span(b));
      const fov = ratio(a?.fov ?? FLAT_FOV, b.fov);
      const elev = THREE.MathUtils.lerp(a ? THREE.MathUtils.degToRad(a.elev) : ELEV, THREE.MathUtils.degToRad(b.elev), k);
      const azim = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(a?.azim ?? 0, b.azim, k));
      const pan = THREE.MathUtils.lerp(a?.pan ?? 0, b.pan ?? 0, k);
      const point = (s: Shot, i: 0 | 1 | 2) => center.getComponent(i) + s.look[i] * size;
      for (const i of [0, 1, 2] as const) look.setComponent(i, THREE.MathUtils.lerp(a ? point(a, i) : 0, point(b, i), k));
      const dist = view / 2 / Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      camera.fov = fov;
      camera.aspect = width / height;
      camera.near = Math.max(0.05, dist - 25);
      camera.far = dist + 60;
      camera.position.set(Math.sin(azim) * Math.cos(elev), Math.sin(elev), Math.cos(azim) * Math.cos(elev)).multiplyScalar(dist).add(look);
      camera.lookAt(look);
      camera.setViewOffset(width, height, pan * width, 0, width, height);
      camera.updateMatrixWorld();
      const fog = scene.fog as THREE.Fog;
      fog.near = dist + size * 1.5;
      fog.far = dist + size * 7;

      // Layers lift off one after the other, top first, with their labels behind them.
      const turn = Math.abs(Math.cos(azim)) + Math.abs(Math.sin(azim));
      const px = (size * height) / view;
      parts.forEach((part, i) => {
        const up = THREE.MathUtils.smootherstep(shown, part.from, part.from + 0.15) * part.lift * l.apart.gap;
        if (part.node) part.node.position.y = up;
        if (!part.label) return;
        const seen = THREE.MathUtils.smoothstep(shown, 0.76 + i * 0.012, 0.8 + i * 0.012);
        part.label.style.opacity = String(seen);
        if (!seen) return;
        const side = l.apart.labels === "both" && i % 2 ? -1 : 1;
        const at = anchor.set(center.x, center.y + (part.y + up) * size, center.z).project(camera);
        const edge = part.half * turn * 0.92;
        part.label.style.setProperty("--line", `${Math.max(12, (0.64 * turn - edge) * px)}px`);
        part.label.style.transform = `translate(${((at.x + 1) / 2) * width + side * edge * px}px, ${((1 - at.y) / 2) * height}px) translate(${side < 0 ? "-100%" : "0"}, -50%)`;
      });

      // The canvas always spans the viewport; only its window opens up.
      const open = 1 - THREE.MathUtils.smoothstep(shown, 0, OPEN_AT);
      const x = rest.insetX * open;
      const y = rest.insetY * open;
      host.style.clipPath = `inset(${y}px ${x}px round ${12 * open}px)`;
      renderer.setScissor(Math.floor(x), Math.floor(y), Math.ceil(width - 2 * x) + 1, Math.ceil(height - 2 * y) + 1);
      onProgress(shown);
    };

    /* Loop. The alert follows the CSS timeline of the chat reply beside it. */
    const reply = flow.querySelector(".lv-flow-msg");
    let css: Animation | undefined;
    let paused = false;
    let visible = false;
    let lastNow = 0;
    const draw = () => {
      const t = shared.uTime.value;
      const now = css?.currentTime;
      const phase = paused ? 0.7 : ((typeof now === "number" ? now / 1000 : t) % LOOP) / LOOP;
      alert.uReveal.value = THREE.MathUtils.smoothstep(phase, 0.46, 0.56);
      alert.uFade.value = 1 - THREE.MathUtils.smoothstep(phase, 0.9, 0.96);
      shared.uRest.value = paused ? 1 : 0;
      const beat = paused ? 0.6 : 0.5 + 0.5 * Math.sin(t * 2.4);
      if (glow) glow.emissiveIntensity = 1.3 + beat * 1.5;
      spill.uPower.value = (0.22 + beat * 0.26) * (1 - 0.6 * THREE.MathUtils.smoothstep(shown, OPEN_AT, 0.36));
      // Cables step back once the layers are the subject.
      shared.uGain.value = 1 - 0.55 * THREE.MathUtils.smoothstep(shown, 0.6, 0.76);
      aim();
      renderer.render(scene, camera);
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      shared.uTime.value += dt;
      lastNow = now;
      // Ease towards the scroll position so wheel steps do not show.
      const target = progress();
      shown = Math.abs(target - shown) < 0.0005 ? target : shown + (target - shown) * (1 - Math.exp(-dt * 9));
      draw();
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      if (disposed) return;
      css = reply?.getAnimations()[0];
      if (visible && !paused) {
        lastNow = performance.now();
        raf = requestAnimationFrame(tick);
      } else {
        shown = progress();
        draw();
      }
    };

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      const scale = flow.clientWidth / l.w;
      rest.width = width;
      rest.height = height;
      rest.insetX = Math.max(0, (width - l.w * PAD_X * scale) / 2);
      rest.insetY = Math.max(0, (height - l.h * PAD_Y * scale) / 2);
      rest.view = (height / scale) * UNIT;
      // Full-viewport canvas: cap the pixel count as well as the ratio.
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(4.5e6 / (width * height))));
      renderer.setSize(width, height);
      draw();
    };
    renderer.setScissorTest(true);
    resize();
    ro = new ResizeObserver(resize);
    ro.observe(host);
    ro.observe(flow);
    renderer.domElement.addEventListener("webglcontextlost", () => {
      if (disposed) return;
      dispose();
      onLost();
    });
    host.append(renderer.domElement);

    return {
      redraw() {
        if (paused && visible) sync();
      },
      setPaused(v) {
        paused = v;
        sync();
      },
      setVisible(v) {
        visible = v;
        sync();
      },
      dispose,
    };
  } catch (e) {
    dispose();
    throw e;
  }
}
