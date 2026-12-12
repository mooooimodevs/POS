/*
  Arus mark: three straight streams merging into one node. It is the hero
  diagram in miniature (many sources, one place), drawn with square caps and
  mitred joins to match the flow lines. Small 6px radius on the tile only.
*/
export function ArusMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="6" fill="var(--color-primary, #2557e6)" />
      <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="square" strokeLinejoin="miter">
        <path d="M7 9.5 H13 L19.5 16" />
        <path d="M7 22.5 H13 L19.5 16" />
        <path d="M7 16 H19.5" />
      </g>
      <rect x="20" y="13" width="6" height="6" fill="#fff" />
    </svg>
  );
}

export function ArusLogo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <ArusMark size={size} />
      <span className="text-[18px] leading-none font-semibold tracking-[-0.03em]">Arus</span>
    </span>
  );
}
