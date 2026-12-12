"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionPrefs } from "./MotionPrefs";

/**
 * Rolls a number up once, the first time it scrolls into view. The final
 * value is server-rendered so crawlers, screen readers and no-JS see it.
 */
export function CountUp({ value, format, duration = 1400 }: { value: number; format: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { reduced } = useMotionPrefs();
  const [shown, setShown] = useState(value);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || done.current) return;
    let raf = 0;
    let first = true;
    // The first observer callback says whether the number is already on
    // screen (then it stays put); no getBoundingClientRect, no forced layout.
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e || done.current) return;
        if (first) {
          first = false;
          if (e.isIntersecting) {
            done.current = true;
            io.disconnect();
            return;
          }
          setShown(0);
          return;
        }
        if (!e.isIntersecting || e.intersectionRatio < 0.6) return;
        done.current = true;
        io.disconnect();
        const t0 = performance.now();
        const tick = (now: number) => {
          const t = Math.min((now - t0) / duration, 1);
          setShown(value * (1 - Math.pow(1 - t, 4)));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: [0, 0.6] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration, reduced]);

  return (
    <span ref={ref} className="lv-num">
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
