"use client";

import { useCallback, useRef, useState } from "react";
import { useScroll, useTransform } from "motion/react";
import { OrbShader } from "../shaders/OrbShader";
import { OrbitRing, TestimonialCard } from "../components/OrbitRing";
import { useMotionPrefs } from "../components/MotionPrefs";
import { TESTIMONIALS } from "../data/testimonials";

export function Testimonials() {
  const ref = useRef<HTMLElement>(null);
  const { wide, reduced, paused } = useMotionPrefs();
  const [active, setActive] = useState(0);
  const onChange = useCallback((i: number) => setActive(i), []);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scrollOffset = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [-0.4, 0.4]);
  const orbit = wide && !reduced;

  return (
    <section ref={ref} id="testimoni" aria-labelledby="testi-title" className="relative scroll-mt-20 overflow-hidden py-24 sm:py-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="mx-auto max-w-[640px] text-center">
          <h2 id="testi-title" className="lv-h2 text-fg">Tempat untuk cerita pemilik warung.</h2>
          <p className="lv-lead mt-5 text-fg-muted">
            Bagian ini menunggu hasil wawancara dengan pemilik usaha kuliner. Sampai kutipan asli masuk, kartu di bawah hanya penanda tempat.
          </p>
        </div>

        {orbit ? (
          <div className="relative mt-10">
            <OrbShader id="orb" activeIndex={active} count={TESTIMONIALS.length} className="pointer-events-none absolute top-[calc(50%-28px)] left-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full" />
            <OrbitRing items={TESTIMONIALS} active={active} onChange={onChange} scrollOffset={scrollOffset} autoPaused={paused} />
          </div>
        ) : (
          <div className="mt-10">
            {!reduced ? (
              <OrbShader id="orb" activeIndex={active} count={TESTIMONIALS.length} className="relative mx-auto mb-8 h-[160px] w-[160px] rounded-full" />
            ) : null}
            <ul
              className={reduced ? "grid gap-4 md:grid-cols-2" : "lv-no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2"}
              aria-label="Daftar testimoni"
              onScroll={(e) => {
                const el = e.currentTarget;
                const card = el.firstElementChild as HTMLElement | null;
                if (!card) return;
                setActive(Math.round(el.scrollLeft / (card.offsetWidth + 12)));
              }}
            >
              {TESTIMONIALS.map((t, i) => (
                <li key={t.id} className={reduced ? "" : "w-[84%] max-w-[340px] shrink-0 snap-start"} aria-label={`Testimoni ${i + 1} dari ${TESTIMONIALS.length}`}>
                  <TestimonialCard t={t} front />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
