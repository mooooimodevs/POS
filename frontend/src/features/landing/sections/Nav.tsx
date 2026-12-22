"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Logo } from "../components/Logo";
import { ArrowLabel } from "../components/ArrowLabel";

export const NAV_LINKS = [
  { href: "#demo", label: "Alur kerja" },
  { href: "#fitur", label: "Keunggulan" },
  { href: "#cara-kerja", label: "Mulai" },
  { href: "#faq", label: "FAQ" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const solid = scrolled || open;

  return (
    // Floats 12px (16px from sm) below the top edge. Transparent over the hero;
    // once scrolled it becomes the page's one glass surface so content
    // passing under it stays readable.
    <header className="fixed inset-x-3 top-3 z-50 sm:inset-x-4 sm:top-4">
      <div
        className={`mx-auto max-w-[1240px] rounded-[16px] border transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300 ${
          solid ? "border-line bg-void/92 shadow-[0_8px_24px_-12px_rgba(11,18,32,0.18)] backdrop-blur-[14px] backdrop-saturate-150" : "border-transparent"
        }`}
      >
        <a href="#isi" className="sr-only-focusable lv-btn lv-btn-primary absolute top-2 left-2">
          Lewati ke isi
        </a>
        <nav aria-label="Utama" className="flex h-16 items-center justify-between gap-6 pr-2.5 pl-4 sm:pl-5">
          <Link href="/" aria-label="Takar, ke beranda" className="flex min-h-11 items-center text-fg">
            <Logo />
          </Link>
          <ul className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="flex min-h-11 items-center rounded-[8px] px-3 text-[15px] text-fg-muted transition-colors hover:text-fg">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <Link href="/game" className="lv-btn lv-btn-ghost hidden md:inline-flex">
              Main game
            </Link>
            <Link href="/masuk" className="lv-btn lv-btn-ghost hidden sm:inline-flex">
              Masuk
            </Link>
            <Link href="/masuk#akun-demo" className="lv-btn lv-btn-primary lv-btn-arrow">
              <ArrowLabel>Coba akun demo</ArrowLabel>
            </Link>
            <button
              ref={btn}
              type="button"
              className="lv-btn lv-btn-ghost w-11 px-0 lg:hidden"
              aria-expanded={open}
              aria-controls="menu-hp"
              aria-label={open ? "Tutup menu" : "Buka menu"}
              onClick={() => setOpen((v) => !v)}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                {open ? <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="1.5" /> : <path d="M2 6h14M2 12h14" stroke="currentColor" strokeWidth="1.5" />}
              </svg>
            </button>
          </div>
        </nav>
        <div id="menu-hp" hidden={!open} className="border-t border-line px-4 pb-4 lg:hidden">
          <ul className="flex flex-col py-2">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center text-[17px] text-fg">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <Link href="/game" className="lv-btn lv-btn-ghost mb-2 w-full md:hidden">
            Main game
          </Link>
          <Link href="/masuk" className="lv-btn lv-btn-ghost w-full sm:hidden">
            Masuk
          </Link>
        </div>
      </div>
    </header>
  );
}
