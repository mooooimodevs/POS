"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/features/landing/components/Logo";

export type NavIcon = "dasbor" | "stok" | "permintaan" | "resep" | "bahan" | "supplier" | "pengguna";
export type NavGroup = { label?: string; links: { href: string; label: string; icon: NavIcon; badge?: number }[] };

// 24px grid, 1.8 stroke, round joins: one family for every destination.
const ICON: Record<NavIcon, ReactNode> = {
  dasbor: <><rect x="3.5" y="3.5" width="7" height="9" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="15.5" width="7" height="5" rx="1.5" /></>,
  stok: <><path d="M3.5 8 12 3.5 20.5 8v11.5h-17z" /><path d="M8 19.5v-6h8v6" /></>,
  permintaan: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M9 8.5h6M9 12h6M9 15.5h3.5" /></>,
  resep: <><path d="M4 11h16v1.5a6.5 6.5 0 0 1-6.5 6.5h-3A6.5 6.5 0 0 1 4 12.5z" /><path d="M9 7.5V5M12 7.5V4.5M15 7.5V5" /></>,
  bahan: <><path d="M12 3.5 20 8l-8 4.5L4 8z" /><path d="M4 12.5 12 17l8-4.5M4 16.5 12 21l8-4.5" /></>,
  supplier: <><path d="M2.5 6.5h11v9.5h-11zM13.5 10h4.2l2.8 3.3V16h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  pengguna: <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 19.5c.8-3.4 3.4-5.2 6.5-5.2s5.7 1.8 6.5 5.2" /><path d="M16 5.5a3.2 3.2 0 0 1 0 6.2M18 14.6c1.8.7 3 2.4 3.5 4.9" /></>,
};

function Icon({ name }: { name: NavIcon }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON[name]}
    </svg>
  );
}

function Nav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu utama" className="grid gap-5">
      {groups.map((g, i) => (
        <div key={g.label ?? i}>
          {g.label && <p className="ar-side-label">{g.label}</p>}
          <ul className="grid gap-0.5">
            {g.links.map((l) => {
              const current = path === l.href || path.startsWith(l.href + "/");
              return (
                <li key={l.href}>
                  <Link href={l.href} onClick={onNavigate} aria-current={current ? "page" : undefined} className="ar-side-link">
                    <Icon name={l.icon} />
                    <span className="flex-1">{l.label}</span>
                    {l.badge ? <span className="ar-side-badge" aria-label={`${l.badge} perlu ditindaklanjuti`}>{l.badge}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserBlock({ nama, role, signOut }: { nama: string; role: string; signOut: () => Promise<void> }) {
  const initials = nama.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <div className="flex items-center gap-3 border-t border-line pt-4">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-[13px] font-semibold text-[#1d3fa6]">{initials}</span>
      <span className="min-w-0 flex-1 leading-5">
        <span className="block truncate text-[14px] font-medium">{nama}</span>
        <span className="block text-[13px] text-fg-muted">{role}</span>
      </span>
      <form action={signOut}>
        <button type="submit" className="lv-btn lv-btn-ghost ar-btn-sm">Keluar</button>
      </form>
    </div>
  );
}

export function Sidebar({ groups, home, nama, role, signOut }: { groups: NavGroup[]; home: string; nama: string; role: string; signOut: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* Desktop rail */}
      <aside className="ar-side hidden lg:flex">
        <Link href={home} aria-label="Takar, ke dasbor" className="flex min-h-11 items-center px-2 text-fg"><Logo size={26} /></Link>
        <div className="mt-6 flex-1 overflow-y-auto"><Nav groups={groups} /></div>
        <UserBlock nama={nama} role={role} signOut={signOut} />
      </aside>

      {/* Phone and tablet: top bar with a menu trigger, sidebar as a sheet. */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-void/95 px-4 py-2 backdrop-blur lg:hidden">
        <Link href={home} aria-label="Takar, ke dasbor" className="flex min-h-11 items-center text-fg"><Logo size={24} /></Link>
        <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="menu-app" aria-label="Buka menu" className="lv-btn lv-btn-ghost w-11 px-0">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="1.6" /></svg>
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Tutup menu" onClick={() => { setOpen(false); trigger.current?.focus(); }} className="absolute inset-0 bg-[rgba(11,18,32,0.4)]" />
          <div id="menu-app" role="dialog" aria-modal="true" aria-label="Menu" className="ar-side absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] shadow-[0_0_40px_rgba(11,18,32,0.25)]">
            <div className="flex items-center justify-between">
              <Logo size={24} />
              <button type="button" autoFocus onClick={() => { setOpen(false); trigger.current?.focus(); }} aria-label="Tutup menu" className="lv-btn lv-btn-ghost w-11 px-0">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.6" /></svg>
              </button>
            </div>
            <div className="mt-6 flex-1 overflow-y-auto"><Nav groups={groups} onNavigate={() => setOpen(false)} /></div>
            <UserBlock nama={nama} role={role} signOut={signOut} />
          </div>
        </div>
      )}
    </>
  );
}
