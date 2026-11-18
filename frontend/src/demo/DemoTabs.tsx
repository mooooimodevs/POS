"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const DEMO_TABS = [
  { href: "/demo", label: "Ringkasan" },
  { href: "/demo/radar-shift", label: "Radar Shift" },
  { href: "/demo/untung-riil", label: "Untung Riil" },
  { href: "/demo/cek-promo", label: "Cek Promo" },
  { href: "/demo/papan-basi", label: "Papan Basi" },
] as const;

export function DemoTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Halaman Mode Demo" className="lv-no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {DEMO_TABS.map((t) => {
          const current = path === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={current ? "page" : undefined}
                className={`relative -mb-px flex min-h-11 items-center px-3 text-[14px] transition-colors ${
                  current
                    ? "font-medium text-fg after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-accent"
                    : "text-fg-muted hover:text-fg"
                }`}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
