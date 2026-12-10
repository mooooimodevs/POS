import type { ReactNode } from "react";

// Button label with an up-right arrow that slides in on hover/focus.
// The arrow always takes its space, so the button keeps its width; at rest
// the text is shifted to sit centred over that space (see .lv-btn-arrow).
export function ArrowLabel({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="lv-arrow-text">{children}</span>
      <svg className="lv-arrow" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M4 10 10 4M5 4h5v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </>
  );
}
