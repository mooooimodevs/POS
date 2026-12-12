"use client";

import Link from "next/link";
import { ArusLogo } from "../components/ArusLogo";
import { useMotionPrefs } from "../components/MotionPrefs";

/** TODO(landing-v3): isi URL repo GitHub publik. Selama kosong, tautan tidak dirender. */
export const REPO_URL = "";

export function Footer() {
  const { paused, setPaused, reduced } = useMotionPrefs();
  return (
    <footer id="kaki" className="border-t border-line py-10">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <ArusLogo size={24} className="text-fg" />
          <p className="lv-label mt-1 text-fg-muted">Dibuat untuk GTNIC 2026 · Web Development</p>
        </div>
        <ul className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[15px]">
          <li><Link href="/demo" className="flex min-h-11 items-center px-2 text-fg-muted hover:text-fg">Mode Demo</Link></li>
          <li><Link href="/privasi" className="flex min-h-11 items-center px-2 text-fg-muted hover:text-fg">Privasi</Link></li>
          <li>
            {REPO_URL ? (
              <a href={REPO_URL} className="flex min-h-11 items-center px-2 text-fg-muted hover:text-fg">Repo GitHub</a>
            ) : (
              <span className="flex min-h-11 items-center px-2 text-fg-muted">Repo GitHub (tautan menyusul)</span>
            )}
          </li>
          <li>
            <button type="button" onClick={() => setPaused(!paused)} aria-pressed={paused} disabled={reduced} className="flex min-h-11 items-center px-2 text-fg-muted hover:text-fg disabled:hover:text-fg-muted">
              {reduced ? "Gerak mati (setelan sistem)" : paused ? "Putar gerak" : "Jeda gerak"}
            </button>
          </li>
        </ul>
      </div>
    </footer>
  );
}
