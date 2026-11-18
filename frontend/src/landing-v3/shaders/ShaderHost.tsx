"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ComponentType } from "react";
import type { ShaderCanvasProps } from "./ShaderCanvas";
import { useShaderModule, useWebGLSupport } from "./useWebGLSupport";
import { readWeakDevice, useMediaQuery, useStaticClientValue } from "../lib/clientStore";
import { useMotionPrefs } from "../components/MotionPrefs";

/*
  Single-context rule: every shader on the page is a <ShaderSlot>. Slots report
  how much of them is on screen; only the most visible slot mounts a WebGL
  canvas. All others show their static fallback. Switching unmounts the old
  canvas (and loses its context) before the new one mounts.
*/

type HostApi = { report: (id: string, ratio: number) => void; activeId: string | null };
const HostCtx = createContext<HostApi | null>(null);

export function ShaderHost({ children }: { children: React.ReactNode }) {
  const ratios = useRef(new Map<string, number>());
  const [activeId, setActiveId] = useState<string | null>(null);

  const report = useCallback((id: string, ratio: number) => {
    ratios.current.set(id, ratio);
    let best: string | null = null;
    let bestRatio = 0.01;
    for (const [k, r] of ratios.current) {
      if (r > bestRatio) {
        best = k;
        bestRatio = r;
      }
    }
    setActiveId((prev) => (prev === best ? prev : best));
  }, []);

  return <HostCtx.Provider value={{ report, activeId }}>{children}</HostCtx.Provider>;
}

export type SlotRender = (Canvas: ComponentType<ShaderCanvasProps>, base: Pick<ShaderCanvasProps, "running" | "quality" | "onReady" | "onError" | "className">) => React.ReactNode;

type SlotProps = {
  id: string;
  /** CSS class with the gradient fallback (always painted under the canvas). */
  fallbackClass: string;
  /** Optional AVIF still of the shader, layered over the gradient. */
  fallbackSrc?: string;
  className?: string;
  render: SlotRender;
};

const THRESHOLDS = Array.from({ length: 11 }, (_, i) => i / 10);

export function ShaderSlot({ id, fallbackClass, fallbackSrc, className, render }: SlotProps) {
  const host = useContext(HostCtx);
  const ref = useRef<HTMLDivElement>(null);
  const support = useWebGLSupport();
  const { paused } = useMotionPrefs();
  const mod = useShaderModule(support.status === "ok");
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const narrow = useMediaQuery("(max-width: 767px)", false);
  const weak = useStaticClientValue(readWeakDevice, false);
  const quality = narrow || weak ? "low" : "high";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setVisible(entry.isIntersecting);
        host?.report(id, entry.isIntersecting ? entry.intersectionRatio : 0);
      },
      { threshold: THRESHOLDS },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      host?.report(id, 0);
    };
  }, [host, id]);

  const active = (host ? host.activeId === id : visible) && !failed;
  const mount = support.status === "ok" && mod && active;

  return (
    <div ref={ref} className={`${className ?? ""} overflow-hidden`} aria-hidden="true">
      <div className={`absolute inset-0 ${fallbackClass}`} />
      {fallbackSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={fallbackSrc}
          alt=""
          width={1600}
          height={1000}
          decoding="async"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      {mount ? (
        <CanvasLayer
          key={quality}
          render={render}
          Canvas={mod.default}
          running={visible && !paused}
          quality={quality}
          onError={() => setFailed(true)}
        />
      ) : null}
    </div>
  );
}

/** Owns the fade-in state, so it resets whenever the canvas unmounts. */
function CanvasLayer({ render, Canvas, running, quality, onError }: { render: SlotRender; Canvas: ComponentType<ShaderCanvasProps>; running: boolean; quality: "high" | "low"; onError: () => void }) {
  const [ready, setReady] = useState(false);
  return (
    <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: ready ? 1 : 0 }}>
      {render(Canvas, { running, quality, className: "absolute inset-0", onReady: () => setReady(true), onError })}
    </div>
  );
}
