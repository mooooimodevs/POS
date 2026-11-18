"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { initials, PLACEHOLDER_LABEL, type Testimonial } from "../data/testimonials";

type Props = {
  items: Testimonial[];
  active: number;
  onChange: (i: number) => void;
  /** Extra rotation from scroll, in steps (kept under half a step). */
  scrollOffset: MotionValue<number>;
  autoPaused: boolean;
};

const AUTO_MS = 6000;

export function TestimonialCard({ t, front }: { t: Testimonial; front: boolean }) {
  return (
    <figure className={`flex h-full flex-col rounded-[16px] bg-void-2 p-5 shadow-[inset_0_0_0_1px_var(--color-line-strong)] sm:p-6 ${front ? "" : ""}`}>
      {t.isPlaceholder ? <p className="lv-label mb-3 self-start rounded-[6px] bg-void-3 px-2 py-0.5 text-fg-muted">{PLACEHOLDER_LABEL}</p> : null}
      <blockquote className="text-[17px] leading-[26px] tracking-[-0.01em] text-fg">“{t.quote}”</blockquote>
      <p className="lv-num mt-4 text-[14px] leading-5 text-accent">{t.metric}</p>
      <figcaption className="mt-auto flex items-center gap-3 pt-5">
        <span aria-hidden="true" className="lv-num grid h-10 w-10 shrink-0 place-items-center rounded-full bg-void-3 text-[13px] text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
          {initials(t.name)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] leading-5 font-medium text-fg">{t.name}</span>
          <span className="block truncate text-[13px] leading-[18px] text-fg-muted">{t.business} · {t.city}</span>
        </span>
      </figcaption>
    </figure>
  );
}

function OrbitCard({ t, i, n, rot, isActive }: { t: Testimonial; i: number; n: number; rot: MotionValue<number>; isActive: boolean }) {
  // Angle of this card relative to the front, wrapped to [-PI, PI].
  const angle = useTransform(rot, (r) => {
    let a = ((i - r) / n) * Math.PI * 2;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return a;
  });
  const depth = useTransform(angle, (a) => (Math.cos(a) + 1) / 2); // 1 front, 0 back
  const transform = useTransform(angle, (a) => {
    const d = (Math.cos(a) + 1) / 2;
    // Tilted ellipse: front card sits low so the orb shows above it,
    // back cards ride high and small behind the orb.
    const x = Math.sin(a) * 460;
    const y = (d - 0.5) * 230;
    const z = (d - 1) * 320;
    const s = 0.6 + 0.4 * d;
    return `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) scale(${s.toFixed(3)})`;
  });
  const opacity = useTransform(depth, (d) => Math.round((0.14 + 0.86 * d * d) * 1000) / 1000);
  const zIndex = useTransform(depth, (d) => Math.round(d * 100));

  return (
    <motion.div
      className="absolute top-1/2 left-1/2 w-[340px] will-change-transform"
      style={{ transform, opacity, zIndex }}
      aria-hidden={!isActive}
      inert={!isActive}
    >
      <TestimonialCard t={t} front={isActive} />
    </motion.div>
  );
}

export function OrbitRing({ items, active, onChange, scrollOffset, autoPaused }: Props) {
  const n = items.length;
  const drag = useMotionValue(0);
  const target = useMotionValue(active);
  const spring = useSpring(target, { stiffness: 90, damping: 20, mass: 0.9 });
  const rot = useTransform(() => spring.get() + drag.get() + scrollOffset.get());
  const [hover, setHover] = useState(false);
  const [localPause, setLocalPause] = useState(false);
  const start = useRef<{ x: number; id: number } | null>(null);
  const turns = useRef(active);

  // Keep the spring moving the short way round when the index wraps.
  useEffect(() => {
    const cur = turns.current;
    const base = ((cur % n) + n) % n;
    let diff = active - base;
    if (diff > n / 2) diff -= n;
    if (diff < -n / 2) diff += n;
    turns.current = cur + diff;
    target.set(turns.current);
  }, [active, n, target]);

  const stopped = autoPaused || hover || localPause;
  useEffect(() => {
    if (stopped) return;
    const t = window.setTimeout(() => onChange((active + 1) % n), AUTO_MS);
    return () => window.clearTimeout(t);
  }, [active, n, onChange, stopped]);

  const go = (step: number) => onChange((((active + step) % n) + n) % n);

  return (
    <div
      className="relative"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocusCapture={() => setHover(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(false);
      }}
    >
      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Testimoni, gunakan tombol panah kiri dan kanan"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            go(1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            go(-1);
          }
        }}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, id: e.pointerId };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!start.current || start.current.id !== e.pointerId) return;
          drag.set(-(e.clientX - start.current.x) / 300);
        }}
        onPointerUp={(e) => {
          if (!start.current) return;
          const steps = Math.round(-(e.clientX - start.current.x) / 180);
          start.current = null;
          // Fold the drag into the spring target so the ring does not jump back.
          target.jump(spring.get() + drag.get());
          drag.set(0);
          if (steps !== 0) go(steps);
          else target.set(turns.current);
        }}
        onPointerCancel={() => {
          start.current = null;
          drag.set(0);
        }}
        className="relative h-[640px] touch-pan-y select-none [perspective:1400px] [transform-style:preserve-3d] active:cursor-grabbing"
        style={{ cursor: "grab" }}
      >
        {items.map((t, i) => (
          <OrbitCard key={t.id} t={t} i={i} n={n} rot={rot} isActive={i === active} />
        ))}
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        Testimoni {active + 1} dari {n}. {items[active]?.isPlaceholder ? `${PLACEHOLDER_LABEL}.` : ""} {items[active]?.quote} {items[active]?.name}, {items[active]?.business}, {items[active]?.city}.
      </div>

      <div className="mt-2 flex items-center justify-center gap-2">
        <button type="button" onClick={() => go(-1)} className="lv-btn lv-btn-ghost w-11 px-0" aria-label="Testimoni sebelumnya">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        </button>
        <p className="lv-label w-16 text-center text-fg-muted">
          {String(active + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
        </p>
        <button type="button" onClick={() => go(1)} className="lv-btn lv-btn-ghost w-11 px-0" aria-label="Testimoni berikutnya">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        </button>
        <button type="button" onClick={() => setLocalPause((v) => !v)} aria-pressed={localPause} className="lv-btn lv-btn-ghost ml-2 px-3 text-[14px]">
          {localPause ? "Putar otomatis" : "Jeda otomatis"}
        </button>
      </div>
    </div>
  );
}
