"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { pct, rp } from "@/features/demo/format";

const digits = (s: string) => Number(s.replace(/\D/g, "") || "0");
const fmt = (n: number) => (n ? n.toLocaleString("id-ID") : "");

function Field({ label, hint, value, onChange, prefix, suffix, max }: {
  label: string; hint?: string; value: number; onChange: (n: number) => void; prefix?: string; suffix?: string; max?: number;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] leading-5 text-fg">{label}</label>
      {hint ? <p id={`${id}-hint`} className="mt-0.5 text-[13px] leading-[18px] text-fg-muted">{hint}</p> : null}
      <div className="mt-2 flex min-h-12 items-center rounded-[10px] bg-void px-3 shadow-[inset_0_0_0_1px_var(--color-line-strong)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-accent)]">
        {prefix ? <span className="lv-num pr-1 text-fg-muted" aria-hidden="true">{prefix}</span> : null}
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={fmt(value)}
          onChange={(e) => onChange(max ? Math.min(digits(e.target.value), max) : digits(e.target.value))}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="lv-num w-full bg-transparent py-3 text-[16px] text-fg outline-none placeholder:text-fg-muted"
          placeholder="0"
        />
        {suffix ? <span className="lv-num pl-1 text-fg-muted" aria-hidden="true">{suffix}</span> : null}
      </div>
    </div>
  );
}

/** Same formula as the app: raw amount = net amount / usable share, cost = raw amount × price. */
export function CostCalculator() {
  const [harga, setHarga] = useState(38_000);
  const [bersih, setBersih] = useState(200);
  const [terpakai, setTerpakai] = useState(85);
  const [jual, setJual] = useState(28_000);

  const ok = bersih > 0 && terpakai > 0 && harga > 0;
  const kotor = ok ? bersih / (terpakai / 100) : 0;
  const biaya = ok ? (kotor / 1000) * harga : 0;
  const share = jual > 0 ? biaya / jual : 0;

  return (
    <div className="grid gap-px overflow-hidden rounded-[16px] bg-line shadow-[inset_0_0_0_1px_var(--color-line)] lg:grid-cols-[1.1fr_1fr]">
      <form onSubmit={(e) => e.preventDefault()} noValidate className="grid gap-5 bg-void-2 p-5 sm:p-7">
        <Field label="Harga beli per kg" prefix="Rp" value={harga} onChange={setHarga} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Jumlah bersih per porsi" hint="Yang benar-benar masuk piring" suffix="gram" value={bersih} onChange={setBersih} />
          <Field label="Bagian yang terpakai" hint="Sisanya tulang, kulit, atau susut" suffix="%" value={terpakai} onChange={setTerpakai} max={100} />
        </div>
        <Field label="Harga jual menu" prefix="Rp" value={jual} onChange={setJual} />
      </form>

      <div className="bg-void-2 p-5 sm:p-7" aria-live="polite">
        {ok ? (
          <div>
            <p className="text-[13px] leading-[18px] text-fg-muted">Biaya bahan ini per porsi</p>
            <p className="lv-num mt-1 text-[26px] leading-8 tracking-[-0.02em] text-fg sm:text-[30px] sm:leading-9">{rp(Math.round(biaya))}</p>
            <ul className="mt-5 flex flex-col divide-y divide-line border-y border-line">
              <li className="flex items-baseline justify-between gap-3 py-2.5">
                <span className="text-[14px] text-fg-muted">Perlu dibeli per porsi</span>
                <span className="lv-num text-[14px] text-fg">{Math.round(kotor).toLocaleString("id-ID")} gram</span>
              </li>
              <li className="flex items-baseline justify-between gap-3 py-2.5">
                <span className="text-[14px] text-fg-muted">Bagian dari harga jual</span>
                <span className="lv-num text-[14px] text-fg">{jual > 0 ? pct(share, 1) : "–"}</span>
              </li>
            </ul>
            <p className="mt-5 text-[13px] leading-[18px] text-fg-muted">
              Di Takar, hitungan ini berjalan untuk setiap bahan di resep, termasuk bumbu buatan sendiri, dan harga belinya ikut berubah setiap barang diterima.
            </p>
            <Link href="/masuk" className="lv-link mt-5 inline-block text-[15px]">Lihat resep lengkap dengan akun demo</Link>
          </div>
        ) : (
          <div>
            <p className="text-[13px] leading-[18px] text-fg-muted">Hasil</p>
            <p className="mt-2 text-[16px] leading-[26px] text-fg">Isi harga beli, jumlah per porsi, dan bagian yang terpakai. Hasilnya langsung muncul.</p>
          </div>
        )}
      </div>
    </div>
  );
}
