"use client";

import { useId, useState, type ReactNode } from "react";

export function AccordionItem({ title, children, defaultOpen = false, tone = "dark" }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; tone?: "dark" | "paper" }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const line = tone === "paper" ? "border-ink-line" : "border-line";
  const muted = tone === "paper" ? "text-ink-muted" : "text-fg-muted";
  return (
    <div className={`border-b ${line}`}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          id={`${id}-btn`}
          onClick={() => setOpen((v) => !v)}
          className="group flex min-h-14 w-full items-center justify-between gap-6 py-4 text-left text-[17px] leading-6 font-medium tracking-[-0.01em]"
        >
          <span>{title}</span>
          <span aria-hidden="true" className={`relative h-3 w-3 shrink-0 ${muted} transition-transform duration-200 group-hover:scale-110`}>
            <span className="absolute top-1/2 left-0 h-px w-3 -translate-y-1/2 bg-current" />
            <span className={`absolute top-0 left-1/2 h-3 w-px -translate-x-1/2 bg-current transition-transform duration-200 ${open ? "scale-y-0" : ""}`} />
          </span>
        </button>
      </h3>
      <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-btn`} className="lv-acc-panel" data-open={open}>
        <div>
          <div className={`pb-5 text-[16px] leading-[26px] ${muted}`} inert={!open}>{children}</div>
        </div>
      </div>
    </div>
  );
}
