"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { TerrainShader } from "../shaders/TerrainShader";
import { BrowserFrame } from "../components/BrowserFrame";
import { useMotionPrefs } from "../components/MotionPrefs";

const LINES = ["Lihat ke mana", "untung usahamu bocor."];

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { wide, reduced, paused, setPaused } = useMotionPrefs();
  const tilt = wide && !reduced;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  // Frame flattens and grows as the hero scrolls away, handing over to #demo.
  const rotateX = useTransform(scrollYProgress, [0, 0.55], tilt ? [16, 0] : [0, 0]);
  const rotateY = useTransform(scrollYProgress, [0, 0.55], tilt ? [-14, 0] : [0, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.55], tilt ? [0.94, 1.06] : [1, 1]);
  const x = useTransform(scrollYProgress, [0, 0.55], tilt ? ["0%", "-14%"] : ["0%", "0%"]);

  return (
    <section ref={ref} aria-labelledby="hero-title" className="relative isolate overflow-hidden pt-28 pb-16 sm:pt-36 lg:min-h-[100svh] lg:pb-24">
      <TerrainShader id="terrain-hero" variant="hero" progress={scrollYProgress} className="absolute inset-0 -z-20" />
      {/* Scrim keeps hero text contrast independent of the shader pixels. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,var(--color-void)_0%,color-mix(in_oklab,var(--color-void)_88%,transparent)_45%,transparent_80%)] lg:bg-[linear-gradient(90deg,var(--color-void)_0%,color-mix(in_oklab,var(--color-void)_92%,transparent)_38%,transparent_62%)]"
      />

      <div className="mx-auto grid max-w-[1240px] items-center gap-14 px-4 sm:px-6 lg:grid-cols-[minmax(0,560px)_1fr] lg:gap-8">
        <div>
          <h1 id="hero-title" className="lv-hero text-fg">
            {LINES.map((l, i) => (
              <span key={l} className="lv-mask-line">
                <span style={{ "--i": i } as React.CSSProperties}>{l}</span>
              </span>
            ))}
          </h1>
          <div className="lv-after-title">
            <p className="lv-lead mt-6 max-w-[500px] text-fg-muted">
              Tambal membaca data kasir yang sudah kamu punya, lalu menunjukkan berapa rupiah yang bocor tiap bulan, dari mana asalnya, dan apa yang perlu ditambal.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/demo" className="lv-btn lv-btn-primary">Coba Mode Demo</Link>
              <a href="#demo" className="lv-btn lv-btn-ghost">Tonton demo dashboard</a>
            </div>
            <p className="lv-label mt-6 text-fg-muted">Tanpa ganti aplikasi kasir · Data contoh siap dicoba</p>
          </div>
        </div>

        <div className="lv-after-title [perspective:1600px]">
          <motion.div
            style={{ rotateX, rotateY, scale, x, transformOrigin: "60% 50%" }}
            className="will-change-transform lg:w-[118%]"
          >
            <BrowserFrame url="tambal.app/demo">
              {/* Real screenshot of /demo (Ringkasan), captured by scripts/capture-assets.ts */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/landing-v3/dashboard-ringkasan.avif"
                alt="Halaman Ringkasan Mode Demo Tambal: Peta Kebocoran bulan Oktober dengan lima sumber bocor dan total Rp5.339.000"
                width={1440}
                height={900}
                fetchPriority="high"
                decoding="async"
                className="block h-auto w-full"
              />
            </BrowserFrame>
          </motion.div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setPaused(!paused)}
        aria-pressed={paused}
        disabled={reduced}
        className="lv-label absolute right-4 bottom-4 hidden min-h-11 items-center rounded-[8px] px-3 text-fg-muted transition-colors hover:text-fg sm:inline-flex"
      >
        {reduced ? "Gerak dimatikan oleh sistem" : paused ? "Putar gerak latar" : "Jeda gerak latar"}
      </button>
    </section>
  );
}
