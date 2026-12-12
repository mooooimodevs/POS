"use client";

import Link from "next/link";
import { useMotionPrefs } from "../components/MotionPrefs";
import { DataFlow } from "../components/DataFlow";
import { ArrowLabel } from "../components/ArrowLabel";

const LINES = ["Lihat ke mana", "untung usahamu bocor."];

export function Hero() {
  const { reduced, paused, setPaused } = useMotionPrefs();

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-void pt-28 pb-10 sm:pt-32 sm:pb-12">
      <div aria-hidden="true" className="lv-hero-grid pointer-events-none absolute inset-0" />
      <div className="relative z-10 mx-auto max-w-[1240px] px-4 text-center sm:px-6">
        <h1 id="hero-title" className="lv-hero mx-auto max-w-[900px] text-fg">
          {LINES.map((l, i) => (
            <span key={l} className="lv-mask-line">
              <span style={{ "--i": i } as React.CSSProperties}>{l}</span>
            </span>
          ))}
        </h1>
        <p className="lv-lead mx-auto mt-6 max-w-[560px] text-fg-muted">
          Arus membaca data kasir, QRIS, dan aplikasi pesan-antar yang sudah kamu punya, lalu menunjukkan berapa rupiah yang bocor tiap bulan dan dari mana asalnya.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/demo" className="lv-btn lv-btn-primary lv-btn-arrow"><ArrowLabel>Coba Sekarang</ArrowLabel></Link>
          <a href="#demo" className="lv-btn lv-btn-ghost">Lihat cara kerjanya</a>
        </div>
      </div>

      <DataFlow className="relative mt-6 sm:mt-8" />

      <div className="relative mx-auto mt-4 flex max-w-[1240px] justify-end px-4 sm:mt-6 sm:px-6">
        {/* Diagram loops every 8s, so it keeps a pause control (WCAG 2.2.2),
            icon-only to stay quiet. Hidden when the system already stops motion. */}
        {!reduced && (
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            aria-pressed={paused}
            aria-label={paused ? "Putar animasi" : "Jeda animasi"}
            title={paused ? "Putar animasi" : "Jeda animasi"}
            className="flex size-11 cursor-pointer items-center justify-center rounded-full text-fg-faint transition-colors hover:bg-void-3 hover:text-fg"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="currentColor">
              {paused ? <path d="M4 2.5v9l7.5-4.5z" /> : <path d="M3.5 2.5h2.5v9H3.5zM8 2.5h2.5v9H8z" />}
            </svg>
          </button>
        )}
      </div>
    </section>
  );
}
