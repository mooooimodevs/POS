"use client";

import { Reveal } from "../components/Reveal";
import { useEffect, useRef, useState } from "react";
import { CostCalculator } from "../components/CostCalculator";

const STEPS = [
  {
    n: "01",
    title: "Siapkan daftar bahan",
    body: "Manajer mengisi bahan, satuan beli, stok minimum, supplier, dan stok awal. Akun untuk gudang dan purchasing dibuat dari menu Pengguna.",
  },
  {
    n: "02",
    title: "Tim mulai mencatat",
    body: "Gudang mengajukan bahan yang kurang dan mencatat barang yang datang. Purchasing memproses pesanan ke supplier. Semuanya dari HP atau laptop.",
  },
  {
    n: "03",
    title: "Pantau dan atur biaya",
    body: "Dasbor menunjukkan antrean pembelian, kiriman yang akan tiba, dan nilai stok. Masukkan resep, dan HPP tiap menu terhitung otomatis.",
  },
];

export function HowItWorks() {
  const ref = useRef<HTMLOListElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section id="cara-kerja" aria-labelledby="cara-title" className="border-t border-line py-24 sm:py-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <Reveal>
        <h2 id="cara-title" className="lv-h2 max-w-[640px] text-fg">Siap dipakai dalam satu hari, tanpa instalasi.</h2>
        <p className="mt-4 max-w-[560px] text-[15px] leading-6 text-fg-muted">Takar berjalan di browser. Tidak perlu perangkat khusus, cukup HP untuk gudang dan laptop untuk manajer.</p>
        </Reveal>

        <ol ref={ref} className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          <span aria-hidden="true" className="absolute top-[11px] right-[16%] left-0 hidden h-px bg-line md:block" />
          <span aria-hidden="true" className="lv-draw absolute top-[11px] right-[16%] left-0 hidden h-px bg-accent/70 md:block" data-on={on} />
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 120} className="relative">
              <span className="lv-label relative inline-block bg-void pr-3 text-accent">{s.n}</span>
              <h3 className="lv-h3 mt-5 text-fg">{s.title}</h3>
              <p className="mt-2 max-w-[340px] text-[16px] leading-[26px] text-fg-muted">{s.body}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal className="mt-20 scroll-mt-24"><div id="kalkulator">
          <h3 className="lv-h3 text-fg">Coba hitung biaya satu bahan.</h3>
          <p className="mt-1.5 mb-6 max-w-[560px] text-[15px] leading-6 text-fg-muted">Ayam 200 gram di piring butuh lebih dari 200 gram ayam mentah. Selisih itu yang sering terlewat saat menghitung HPP.</p>
          <CostCalculator />
        </div></Reveal>
      </div>
    </section>
  );
}
