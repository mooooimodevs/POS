"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionPrefs } from "./MotionPrefs";

export type Billing = "monthly" | "yearly";

const OPTIONS: { id: Billing; label: string }[] = [
  { id: "monthly", label: "Bulanan" },
  { id: "yearly", label: "Tahunan" },
];

/** Two-option radio group with a sliding indicator (transform only). */
export function PriceToggle({ value, onChange }: { value: Billing; onChange: (v: Billing) => void }) {
  const idx = OPTIONS.findIndex((o) => o.id === value);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div role="radiogroup" aria-label="Periode tagihan" className="relative inline-grid grid-cols-2 rounded-[12px] bg-paper-2 p-1 shadow-[inset_0_0_0_1px_var(--color-ink-line)]">
      <span
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-[9px] bg-ink transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.1,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(${idx * 100}%)` }}
      />
      {OPTIONS.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next = OPTIONS[(i + 1) % OPTIONS.length]!;
                onChange(next.id);
                refs.current[(i + 1) % OPTIONS.length]?.focus();
              }
            }}
            className={`relative z-10 min-h-11 min-w-[112px] px-4 text-[15px] font-medium transition-colors duration-300 ${on ? "text-paper" : "text-ink-muted hover:text-ink"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Rolls between two prices over 420 ms. */
export function RollingNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const { reduced } = useMotionPrefs();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduced) {
      from.current = value;
      return;
    }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min((now - t0) / 420, 1);
      const v = start + (value - start) * (1 - Math.pow(1 - t, 3));
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, reduced]);
  return <>{format(reduced ? value : Math.round(shown / 1000) * 1000)}</>;
}
