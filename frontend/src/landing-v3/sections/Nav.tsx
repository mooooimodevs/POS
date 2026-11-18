"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export const NAV_LINKS = [
  { href: "#fitur", label: "Fitur" },
  { href: "#demo", label: "Demo" },
  { href: "#harga", label: "Harga" },
  { href: "#testimoni", label: "Testimoni" },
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
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] duration-300 ${
        solid ? "bg-void/80 shadow-[inset_0_-1px_0_var(--color-line)] backdrop-blur-[12px]" : ""
      }`}
    >
      <a href="#isi" className="sr-only-focusable lv-btn lv-btn-primary absolute top-2 left-2">Lewati ke isi</a>
      <nav aria-label="Utama" className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-6 px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center text-[18px] font-semibold tracking-[-0.025em] text-fg">
          Tambal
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
          <Link href="/masuk" className="lv-btn lv-btn-ghost hidden sm:inline-flex">Masuk</Link>
          <Link href="/demo" className="lv-btn lv-btn-primary">Coba Mode Demo</Link>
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
              {open ? (
                <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="1.5" />
              ) : (
                <path d="M2 6h14M2 12h14" stroke="currentColor" strokeWidth="1.5" />
              )}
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
        <Link href="/masuk" className="lv-btn lv-btn-ghost w-full sm:hidden">Masuk</Link>
      </div>
    </header>
  );
}
