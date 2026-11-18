import type { ReactNode } from "react";

/**
 * Browser chrome reduced to the address bar: enough to read as "this is the
 * product running in a browser" without faking traffic-light window buttons.
 */
export function BrowserFrame({ url, children, className = "" }: { url: string; children: ReactNode; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-[20px] bg-void-2 shadow-[inset_0_0_0_1px_var(--color-line-strong),0_0_80px_-20px_color-mix(in_oklab,var(--color-accent)_22%,transparent)] ${className}`}
    >
      <div className="flex h-9 items-center justify-center border-b border-line px-4">
        <span className="lv-label max-w-full truncate rounded-[6px] bg-void-3 px-3 py-0.5 text-fg-muted">{url}</span>
      </div>
      {children}
    </div>
  );
}
