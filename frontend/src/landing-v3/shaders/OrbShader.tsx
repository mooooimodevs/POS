"use client";

import { useEffect, useMemo, useRef } from "react";
import { ShaderSlot } from "./ShaderHost";
import { readPalette } from "./palette";
import { setUniform } from "../lib/clientStore";
import vertex from "./orb.vert.glsl";
import fragment from "./orb.frag.glsl";

type Props = {
  id: string;
  /** Index of the active testimonial. Each change eases hue over 600 ms and pulses once. */
  activeIndex: number;
  count: number;
  className?: string;
};

export function OrbShader({ id, activeIndex, count, className }: Props) {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uHue: { value: 0 },
      uPulse: { value: 0 },
      uVoid2: { value: [0, 0, 0] as number[] },
      uPrimary: { value: [0, 0, 0] as number[] },
      uAccent: { value: [0, 0, 0] as number[] },
      uAccent2: { value: [0, 0, 0] as number[] },
    }),
    [],
  );
  const anim = useRef({ from: 0, to: 0, start: 0, pulseAt: -10 });

  useEffect(() => {
    const p = readPalette(document.querySelector(".landing-v3"));
    setUniform(uniforms, "uVoid2", p["void-2"]);
    setUniform(uniforms, "uPrimary", p.primary);
    setUniform(uniforms, "uAccent", p.accent);
    setUniform(uniforms, "uAccent2", p["accent-2"]);
  }, [uniforms]);

  useEffect(() => {
    const a = anim.current;
    a.from = uniforms.uHue.value;
    a.to = count > 0 ? (activeIndex / count) * 0.6 : 0;
    a.start = performance.now();
    a.pulseAt = performance.now();
  }, [activeIndex, count, uniforms]);

  return (
    <ShaderSlot
      id={id}
      className={className}
      fallbackClass="lv-shader-fallback-orb"
      fallbackSrc="/landing-v3/orb-fallback.avif"
      render={(Canvas, base) => (
        <Canvas
          {...base}
          vertex={vertex}
          fragment={fragment}
          uniforms={uniforms}
          geometry="icosphere"
          camera={{ fov: 32, position: [0, 0, 4.4], target: [0, 0, 0] }}
          onFrame={({ mesh, dt }) => {
            const a = anim.current;
            const now = performance.now();
            const t = Math.min((now - a.start) / 600, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            setUniform(uniforms, "uHue", a.from + (a.to - a.from) * ease);
            const since = (now - a.pulseAt) / 1000;
            setUniform(uniforms, "uPulse", since < 1.2 ? Math.sin(Math.min(since / 1.2, 1) * Math.PI) : 0);
            mesh.rotation.y += dt * 0.12;
            mesh.rotation.x = Math.sin(now / 9000) * 0.2;
          }}
        />
      )}
    />
  );
}
