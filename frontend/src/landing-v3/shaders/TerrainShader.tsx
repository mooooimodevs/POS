"use client";

import { useEffect, useMemo, useRef } from "react";
import type { MotionValue } from "motion/react";
import { ShaderSlot } from "./ShaderHost";
import { readPalette } from "./palette";
import { setUniform } from "../lib/clientStore";
import { useMotionPrefs } from "../components/MotionPrefs";
import vertex from "./terrain.vert.glsl";
import fragment from "./terrain.frag.glsl";

type Props = {
  id: string;
  variant: "hero" | "echo";
  /** 0..1 scroll progress through the section: damps amplitude and darkens. */
  progress?: MotionValue<number>;
  className?: string;
};

const DEG = Math.PI / 180;
const TARGET: [number, number, number] = [0.6, 0, -1.4];
const DIST = 6.2;
const START: [number, number, number] = [
  TARGET[0],
  TARGET[1] + Math.sin(30 * DEG) * DIST,
  TARGET[2] + Math.cos(30 * DEG) * DIST,
];

export function TerrainShader({ id, variant, progress, className }: Props) {
  const { wide, reduced } = useMotionPrefs();
  const mouse = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  const hero = variant === "hero";

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAmp: { value: hero ? 1.05 : 0.7 },
      uDim: { value: hero ? 0 : 0.25 },
      uVignette: { value: hero ? 0.85 : 0.3 },
      uContour: { value: hero ? 0.5 : 0.35 },
      uResolution: { value: [1, 1] as number[] },
      uVoid: { value: [0, 0, 0] as number[] },
      uVoid3: { value: [0, 0, 0] as number[] },
      uPrimary: { value: [0, 0, 0] as number[] },
      uAccent: { value: [0, 0, 0] as number[] },
      uAccent2: { value: [0, 0, 0] as number[] },
    }),
    [hero],
  );

  useEffect(() => {
    const p = readPalette(document.querySelector(".landing-v3"));
    setUniform(uniforms, "uVoid", p.void);
    setUniform(uniforms, "uVoid3", p["void-3"]);
    setUniform(uniforms, "uPrimary", p.primary);
    setUniform(uniforms, "uAccent", p.accent);
    setUniform(uniforms, "uAccent2", p["accent-2"]);
  }, [uniforms]);

  // Cursor nudges the camera up to +-4 degrees, desktop only.
  useEffect(() => {
    if (!hero || !wide || reduced) return;
    const on = (e: PointerEvent) => {
      mouse.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [hero, wide, reduced]);

  return (
    <ShaderSlot
      id={id}
      className={className}
      fallbackClass="lv-shader-fallback-terrain"
      fallbackSrc="/landing-v3/terrain-fallback.avif"
      render={(Canvas, base) => (
        <Canvas
          {...base}
          vertex={vertex}
          fragment={fragment}
          uniforms={uniforms}
          geometry="plane"
          meshRotation={[-Math.PI / 2, 0, 0]}
          camera={{ fov: 42, position: START, target: TARGET }}
          onFrame={({ camera, dt }) => {
            const m = mouse.current;
            const k = 1 - Math.exp(-dt * 3);
            m.sx += (m.x - m.sx) * k;
            m.sy += (m.y - m.sy) * k;
            // Orbit around the target: 30 deg above the ground (60 deg from
            // straight down), cursor adds +-4 deg of yaw and pitch.
            const yaw = m.sx * 4 * DEG;
            const el = (30 - m.sy * 4) * DEG;
            camera.position.set(
              TARGET[0] + Math.sin(yaw) * Math.cos(el) * DIST,
              TARGET[1] + Math.sin(el) * DIST,
              TARGET[2] + Math.cos(yaw) * Math.cos(el) * DIST,
            );
            camera.lookAt(TARGET);
            if (progress) {
              const v = Math.min(Math.max(progress.get(), 0), 1);
              setUniform(uniforms, "uAmp", (hero ? 1.05 : 0.7) * (1 - v * 0.6));
              setUniform(uniforms, "uDim", (hero ? 0 : 0.25) + v * 0.55);
            }
          }}
        />
      )}
    />
  );
}
