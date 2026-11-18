"use client";

import type { ReactNode } from "react";

/** Card whose radial light follows the cursor via --x / --y (see .lv-spot). */
export function SpotlightCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <article
      className={`lv-spot ${className}`}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
      }}
    >
      {children}
    </article>
  );
}
