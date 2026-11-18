"use client";

import type { Chapter } from "../data/demo-chapters";

function stamp(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

type Props = {
  chapters: Chapter[];
  activeIndex: number;
  /** 0..1 progress inside the active chapter */
  progress: number;
  onSelect: (index: number) => void;
};

export function ChapterList({ chapters, activeIndex, progress, onSelect }: Props) {
  return (
    <ol className="flex flex-col" aria-label="Bab video demo">
      {chapters.map((c, i) => {
        const active = i === activeIndex;
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-current={active ? "step" : undefined}
              className={`group relative flex min-h-[60px] w-full items-center gap-4 overflow-hidden rounded-[12px] px-4 py-3 text-left transition-colors duration-200 ${
                active ? "bg-void-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "hover:bg-void-2/60"
              }`}
            >
              <span className={`lv-label w-9 shrink-0 ${active ? "text-accent" : "text-fg-muted"}`}>{stamp(c.start)}</span>
              <span className="min-w-0">
                <span className={`block text-[15px] leading-5 font-medium ${active ? "text-fg" : "text-fg-muted group-hover:text-fg"}`}>{c.title}</span>
                <span className="block truncate text-[13px] leading-[18px] text-fg-muted">{c.detail}</span>
              </span>
              <span aria-hidden="true" className="absolute inset-x-4 bottom-0 h-px overflow-hidden">
                <span
                  className="block h-full origin-left bg-accent"
                  style={{ transform: `scaleX(${active ? progress : 0})`, opacity: active ? 1 : 0 }}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
