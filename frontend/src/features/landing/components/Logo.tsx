// Takar mark: a geometric T with round ends on a rounded tile.
export function LogoMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="9" fill="var(--color-primary, #2557e6)" />
      <rect x="8" y="8.5" width="16" height="4.2" rx="2.1" fill="#fff" />
      <rect x="13.9" y="8.5" width="4.2" height="15.5" rx="2.1" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      <span className="text-[19px] leading-none font-semibold tracking-[-0.04em]">takar</span>
    </span>
  );
}
