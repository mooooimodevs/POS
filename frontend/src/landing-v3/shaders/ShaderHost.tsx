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

type Report = (id: string, visibleArea: number) => void;
// Split so slots depend on a stable `report`, and only re-render on activeId.
const ReportCtx = createContext<Report | null>(null);
const ActiveCtx = createContext<string | null>(null);

export function ShaderHost({ children }: { children: React.ReactNode }) {
  const areas = useRef(new Map<string, number>());
  const [activeId, setActiveId] = useState<string | null>(null);

  const report = useCallback<Report>((id, area) => {
    areas.current.set(id, area);
    let best: string | null = null;
    let bestArea = 4000; // ignore slivers under ~4000 px²
    for (const [k, a] of areas.current) {
      if (a > bestArea) {
        best = k;
        bestArea = a;
      }
    }
    setActiveId((prev) => (prev === best ? prev : best));
  }, []);

  return (
    <ReportCtx.Provider value={report}>
      <ActiveCtx.Provider value={activeId}>{children}</ActiveCtx.Provider>
    </ReportCtx.Provider>
  );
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
  const report = useContext(ReportCtx);
  const activeId = useContext(ActiveCtx);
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
        const r = entry.intersectionRect;
        report?.(id, entry.isIntersecting ? r.width * r.height : 0);
      },
      { threshold: THRESHOLDS },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      report?.(id, 0);
    };
  }, [report, id]);

  const active = (report ? activeId === id : visible) && !failed;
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
          onError={(reason?: string) => {
            console.warn(`[landing-v3] shader ${id} fell back: ${reason ?? "unknown"}`);
            setFailed(true);
          }}
        />
      ) : null}
    </div>
  );
}

/** Owns the fade-in state, so it resets whenever the canvas unmounts. */
function CanvasLayer({ render, Canvas, running, quality, onError }: { render: SlotRender; Canvas: ComponentType<ShaderCanvasProps>; running: boolean; quality: "high" | "low"; onError: (reason?: string) => void }) {
  const [ready, setReady] = useState(false);
  return (
    <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: ready ? 1 : 0 }}>
      {render(Canvas, { running, quality, className: "absolute inset-0", onReady: () => setReady(true), onError })}
    </div>
  );
}
