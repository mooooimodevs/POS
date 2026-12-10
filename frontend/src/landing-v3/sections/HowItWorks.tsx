"use client";

import { useEffect, useRef, useState } from "react";
import { LeakCalculator } from "../components/LeakCalculator";

const STEPS = [
  {
    n: "01",
    title: "Unggah data",
    body: "Export CSV kasir, Excel, mutasi QRIS, atau laporan aplikasi pesan-antar. Pakai file yang sudah biasa kamu unduh.",
  },
  {
    n: "02",
    title: "Lihat bocornya",
    body: "Arus mencocokkan data penjualan, pembayaran, dan stok, lalu menyusun Peta Kebocoran: berapa rupiah yang hilang dan dari mana asalnya.",
  },
  {
    n: "03",
    title: "Perbaiki yang terbesar",
    body: "Tiap kebocoran punya satu langkah perbaikan yang bisa dikerjakan minggu ini, lengkap dengan perkiraan uang yang bisa kembali.",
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
        <h2 id="cara-title" className="lv-h2 max-w-[640px] text-fg">Dari file kasir sampai langkah perbaikan, tanpa ganti aplikasi.</h2>
        <p className="mt-4 max-w-[560px] text-[15px] leading-6 text-fg-muted">Prototipe ini belum bisa menerima file asli, jadi langkah pertama memakai data contoh. Perhitungan dan tampilan di langkah berikutnya sudah berjalan.</p>

        <ol ref={ref} className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          <span aria-hidden="true" className="absolute top-[11px] right-[16%] left-0 hidden h-px bg-line md:block" />
          <span aria-hidden="true" className="lv-draw absolute top-[11px] right-[16%] left-0 hidden h-px bg-accent/70 md:block" data-on={on} />
          {STEPS.map((s) => (
            <li key={s.n} className="relative">
              <span className="lv-label relative inline-block bg-void pr-3 text-accent">{s.n}</span>
              <h3 className="lv-h3 mt-5 text-fg">{s.title}</h3>
              <p className="mt-2 max-w-[340px] text-[16px] leading-[26px] text-fg-muted">{s.body}</p>
            </li>
          ))}
        </ol>

        <div id="kalkulator" className="mt-20 scroll-mt-24">
          <h3 className="lv-h3 text-fg">Belum mau unggah apa-apa? Kira-kira dulu.</h3>
          <p className="mt-1.5 mb-6 max-w-[560px] text-[15px] leading-6 text-fg-muted">Empat angka perkiraan sudah cukup untuk melihat besarnya bocor dari komisi, bahan basi, dan selisih kas.</p>
          <LeakCalculator />
        </div>
      </div>
    </section>
  );
}
