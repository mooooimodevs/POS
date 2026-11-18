"use client";

import { useEffect, useRef } from "react";
import { Camera, Geometry, Mesh, Plane, Program, Renderer, Transform } from "ogl";
import noise from "./noise.glsl";

export type Quality = "high" | "low";

export type UniformMap = Record<string, { value: unknown }>;

export type FrameContext = {
  time: number;
  dt: number;
  camera: Camera;
  mesh: Mesh;
  width: number;
  height: number;
};

export type ShaderCanvasProps = {
  vertex: string;
  fragment: string;
  /** Mutable OGL uniform map. The parent may write `.value` at any time. */
  uniforms: UniformMap;
  quality: Quality;
  geometry: "plane" | "icosphere";
  camera: { fov: number; position: [number, number, number]; target: [number, number, number] };
  meshRotation?: [number, number, number];
  /** false = stop the render loop but keep the context (scrolled away, paused). */
  running: boolean;
  onFrame?: (ctx: FrameContext) => void;
  onReady?: () => void;
  onError?: (reason: string) => void;
  className?: string;
};

/** Caps DPR at 1.5, and 1 on weak devices (<= 4 cores or <= 4 GB). */
export function pickDpr(quality: Quality): number {
  if (typeof window === "undefined") return 1;
  if (quality === "low") return 1;
  return Math.min(window.devicePixelRatio || 1, 1.5);
}

export function isWeakDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const cores = navigator.hardwareConcurrency ?? 8;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return cores <= 4 || mem <= 4;
}

function prepare(src: string): string {
  return `#version 300 es\n${src.replace("#include noise", noise)}`;
}

function icosphere(gl: Renderer["gl"], detail: number): Geometry {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: number[][] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((v) => {
    const l = Math.hypot(v[0]!, v[1]!, v[2]!);
    return [v[0]! / l, v[1]! / l, v[2]! / l];
  });
  let faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let d = 0; d < detail; d++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      const va = verts[a]!;
      const vb = verts[b]!;
      const m = [(va[0]! + vb[0]!) / 2, (va[1]! + vb[1]!) / 2, (va[2]! + vb[2]!) / 2];
      const l = Math.hypot(m[0]!, m[1]!, m[2]!);
      verts.push([m[0]! / l, m[1]! / l, m[2]! / l]);
      cache.set(key, verts.length - 1);
      return verts.length - 1;
    };
    const next: number[][] = [];
    for (const [a, b, c] of faces as [number, number, number][]) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
    verts = [...verts];
  }
  const index = verts.length > 65535 ? new Uint32Array(faces.flat()) : new Uint16Array(faces.flat());
  return new Geometry(gl, {
    position: { size: 3, data: new Float32Array(verts.flat()) },
    index: { data: index },
  });
}

export default function ShaderCanvas(props: ShaderCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const runningRef = useRef(props.running);
  const propsRef = useRef(props);

  useEffect(() => {
    propsRef.current = props;
    runningRef.current = props.running;
  });

  // One context for the lifetime of this component. Geometry, shaders and
  // camera are read once; uniforms stay live through the shared object.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const p = propsRef.current;

    let renderer: Renderer;
    try {
      renderer = new Renderer({
        dpr: pickDpr(p.quality),
        alpha: false,
        antialias: false,
        webgl: 2,
        powerPreference: "low-power",
      });
    } catch {
      p.onError?.("context");
      return;
    }
    const gl = renderer.gl;
    if (!gl || !(gl instanceof WebGL2RenderingContext)) {
      p.onError?.("webgl2");
      return;
    }
    gl.clearColor(7 / 255, 11 / 255, 20 / 255, 1);
    const canvas = gl.canvas as HTMLCanvasElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";

    let program: Program;
    try {
      program = new Program(gl, {
        vertex: prepare(p.vertex),
        fragment: prepare(p.fragment),
        uniforms: p.uniforms,
        cullFace: p.geometry === "icosphere" ? gl.BACK : false,
      });
    } catch {
      p.onError?.("compile");
      return;
    }
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) {
      p.onError?.("compile");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }

    const geometry =
      p.geometry === "plane"
        ? new Plane(gl, {
            width: 16,
            height: 11,
            widthSegments: p.quality === "high" ? 180 : 72,
            heightSegments: p.quality === "high" ? 120 : 48,
          })
        : icosphere(gl, p.quality === "high" ? 5 : 4);

    const scene = new Transform();
    const mesh = new Mesh(gl, { geometry, program });
    if (p.meshRotation) mesh.rotation.set(...p.meshRotation);
    mesh.setParent(scene);

    const camera = new Camera(gl, { fov: p.camera.fov, near: 0.1, far: 40 });
    camera.position.set(...p.camera.position);
    camera.lookAt(p.camera.target);

    host.appendChild(canvas);

    let width = 1;
    let height = 1;
    const resize = () => {
      width = Math.max(1, host.clientWidth);
      height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height);
      camera.perspective({ aspect: width / height });
      const res = p.uniforms.uResolution;
      if (res) res.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    let last = performance.now();
    let time = 0;
    let rendered = false;
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      const t = p.uniforms.uTime;
      if (t) t.value = time;
      propsRef.current.onFrame?.({ time, dt, camera, mesh, width, height });
      renderer.render({ scene, camera });
      if (!rendered) {
        rendered = true;
        propsRef.current.onReady?.();
      }
      schedule();
    };
    const schedule = () => {
      if (raf || document.hidden || !runningRef.current) return;
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      last = performance.now();
      schedule();
    };

    // Always draw at least one frame, so a paused canvas still shows the scene.
    raf = requestAnimationFrame(frame);
    const onVis = () => (document.hidden ? cancelAnimationFrame(raf) : kick());
    document.addEventListener("visibilitychange", onVis);
    const poll = window.setInterval(() => {
      if (runningRef.current && !raf && !document.hidden) kick();
    }, 250);

    const onLost = (e: Event) => {
      e.preventDefault();
      propsRef.current.onError?.("lost");
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(poll);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      geometry.remove?.();
      program.remove?.();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, []);

  return <div ref={hostRef} className={props.className} />;
}
