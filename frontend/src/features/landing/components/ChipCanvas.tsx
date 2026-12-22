"use client";

import { useEffect, useRef } from "react";
import type { ChipLayout, ChipScene } from "../lib/chipScene";
import { readSaveData, readWeakDevice } from "../lib/clientStore";
import { useMotionPrefs } from "./MotionPrefs";

/*
  Mounts the 3D chip once the page has loaded and the diagram is on screen.
  Until then, and whenever WebGL, the model or the device is not up to it, the
  SVG diagram underneath stays as it is and the pinned track around it folds up
  (data-chip-off, see .lv-chip-track).
*/

/** How far the pinned element has travelled inside its track, 0 to 1. */
function trackProgress(track: HTMLElement | null) {
  const pinned = track?.firstElementChild;
  if (!track || !(pinned instanceof HTMLElement)) return 0;
  const room = track.clientHeight - parseFloat(getComputedStyle(track).paddingBottom) - pinned.offsetHeight;
  if (room < 1) return 0;
  return Math.min(1, Math.max(0, (pinned.getBoundingClientRect().top - track.getBoundingClientRect().top) / room));
}

export function ChipCanvas({ layout, threat, onReady }: { layout: ChipLayout; threat: string; onReady: (v: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ChipScene | null>(null);
  const { paused } = useMotionPrefs();
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
    scene.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const track = el.closest<HTMLElement>(".lv-chip-track");
    const setOff = (off: boolean) => track?.toggleAttribute("data-chip-off", off);
    if (readSaveData() || readWeakDevice()) {
      setOff(true);
      return;
    }
    let gone = false;
    let started = false;
    let visible = false;

    const start = async () => {
      if (gone || started) return;
      started = true;
      try {
        const { createChipScene } = await import("../lib/chipScene");
        if (gone) return;
        const made = await createChipScene(el, layout, {
          threat,
          progress: () => trackProgress(track),
          onProgress: (p) => {
            track?.style.setProperty("--zoom", p.toFixed(4));
            track?.toggleAttribute("data-zoomed", p > 0.1);
          },
          onLost: () => {
            scene.current = null;
            track?.style.removeProperty("--zoom");
            setOff(true);
            onReady(false);
          },
        });
        if (gone) return made.dispose();
        scene.current = made;
        made.setPaused(pausedRef.current);
        made.setVisible(visible);
        onReady(true);
      } catch {
        // No WebGL or the model failed to load: keep the SVG diagram.
        if (!gone) setOff(true);
      }
    };
    const whenIdle = () => (window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 2000 }) : window.setTimeout(start, 200));

    // A diagram hidden by its breakpoint never intersects, so it never loads.
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      scene.current?.setVisible(visible);
      if (!visible || started) return;
      if (document.readyState === "complete") whenIdle();
      else window.addEventListener("load", whenIdle, { once: true });
    });
    io.observe(el);
    // While paused nothing loops, but the zoom still follows the scroll.
    const onScroll = () => scene.current?.redraw();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      gone = true;
      io.disconnect();
      window.removeEventListener("load", whenIdle);
      window.removeEventListener("scroll", onScroll);
      setOff(false);
      scene.current?.dispose();
      scene.current = null;
      onReady(false);
    };
  }, [layout, threat, onReady]);

  return <div ref={host} className="lv-flow-canvas" />;
}
