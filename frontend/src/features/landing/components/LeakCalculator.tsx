"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { LEAK_DEFAULTS, type FieldErrors, type LeakEstimate, type LeakInput } from "../lib/leakEstimate";
import { rp } from "@/features/demo/format";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; result: LeakEstimate };

const digits = (s: string) => Number(s.replace(/\D/g, "") || "0");
const fmt = (n: number) => (n ? n.toLocaleString("id-ID") : "");

function MoneyField({ label, hint, name, value, onChange, error }: { label: string; hint?: string; name: keyof LeakInput; value: number; onChange: (n: number) => void; error?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] leading-5 text-fg">{label}</label>
      {hint ? <p id={`${id}-hint`} className="mt-0.5 text-[13px] leading-[18px] text-fg-muted">{hint}</p> : null}
      <div className={`mt-2 flex min-h-12 items-center rounded-[10px] bg-void px-3 shadow-[inset_0_0_0_1px_var(--color-line-strong)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-accent)] ${error ? "shadow-[inset_0_0_0_1.5px_var(--color-fg)]" : ""}`}>
        <span className="lv-num pr-1 text-fg-muted" aria-hidden="true">Rp</span>
        <input
          id={id}
          name={name}
          inputMode="numeric"
          autoComplete="off"
          value={fmt(value)}
          onChange={(e) => onChange(digits(e.target.value))}
          aria-invalid={Boolean(error)}
          aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-err` : ""].join(" ").trim() || undefined}
          className="lv-num w-full bg-transparent py-3 text-[16px] text-fg outline-none placeholder:text-fg-muted"
          placeholder="0"
        />
      </div>
      {error ? <p id={`${id}-err`} className="mt-1.5 text-[13px] leading-[18px] text-fg">Perlu dicek: {error}</p> : null}
    </div>
  );
}

function PercentField({ label, name, value, onChange, error, max }: { label: string; name: keyof LeakInput; value: number; onChange: (n: number) => void; error?: string; max: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] leading-5 text-fg">{label}</label>
      <div className="mt-2 flex min-h-12 items-center rounded-[10px] bg-void px-3 shadow-[inset_0_0_0_1px_var(--color-line-strong)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-accent)]">
        <input
          id={id}
          name={name}
          inputMode="numeric"
          value={String(value)}
          onChange={(e) => onChange(Math.min(digits(e.target.value), max))}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : undefined}
          className="lv-num w-full bg-transparent py-3 text-[16px] text-fg outline-none"
        />
        <span className="lv-num pl-1 text-fg-muted" aria-hidden="true">%</span>
      </div>
      {error ? <p id={`${id}-err`} className="mt-1.5 text-[13px] leading-[18px] text-fg">Perlu dicek: {error}</p> : null}
    </div>
  );
}

export function LeakCalculator() {
  const [input, setInput] = useState<LeakInput>(LEAK_DEFAULTS);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, setState] = useState<State>({ kind: "idle" });
  const set = <K extends keyof LeakInput>(k: K) => (v: LeakInput[K]) => setInput((s) => ({ ...s, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "loading" });
    setErrors({});
    try {
      const res = await fetch("/api/public/leak-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (res.status === 400 && data.fields) {
        setErrors(data.fields);
        setState({ kind: "error", message: "Ada angka yang perlu dicek dulu." });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      setState({ kind: "done", result: data as LeakEstimate });
    } catch {
      setState({ kind: "error", message: "Gagal menghitung. Cek koneksi internet, lalu coba lagi." });
    }
  }

  return (
    <div className="grid gap-px overflow-hidden rounded-[16px] bg-line shadow-[inset_0_0_0_1px_var(--color-line)] lg:grid-cols-[1.1fr_1fr]">
      <form onSubmit={submit} noValidate className="grid gap-5 bg-void-2 p-5 sm:p-7">
        <MoneyField label="Omzet per bulan" name="revenue" value={input.revenue} onChange={set("revenue")} error={errors.revenue} />
        <div className="grid gap-5 sm:grid-cols-2">
          <PercentField label="Porsi dari aplikasi pesan-antar" name="deliveryShare" value={input.deliveryShare} onChange={set("deliveryShare")} error={errors.deliveryShare} max={100} />
          <PercentField label="Komisi aplikasi" name="commission" value={input.commission} onChange={set("commission")} error={errors.commission} max={40} />
        </div>
        <label className="flex min-h-11 items-center gap-3 text-[14px] leading-5 text-fg">
          <input type="checkbox" checked={input.deliveryMarkedUp} onChange={(e) => set("deliveryMarkedUp")(e.target.checked)} className="h-5 w-5 accent-primary" />
          Harga di aplikasi sudah aku naikkan untuk menutup komisi
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <MoneyField label="Bahan terbuang per hari" hint="Perkiraan saja" name="wastePerDay" value={input.wastePerDay} onChange={set("wastePerDay")} error={errors.wastePerDay} />
          <MoneyField label="Selisih kas per hari" hint="Rata-rata kurangnya" name="cashGapPerDay" value={input.cashGapPerDay} onChange={set("cashGapPerDay")} error={errors.cashGapPerDay} />
        </div>
        <button type="submit" className="lv-btn lv-btn-primary justify-self-start" disabled={state.kind === "loading"}>
          {state.kind === "loading" ? "Menghitung…" : "Hitung perkiraan bocor"}
        </button>
      </form>

      <div className="bg-void-2 p-5 sm:p-7" aria-live="polite" aria-busy={state.kind === "loading"}>
        {state.kind === "idle" ? (
          <div>
            <p className="text-[13px] leading-[18px] text-fg-muted">Hasil</p>
            <p className="mt-2 text-[16px] leading-[26px] text-fg">Isi angka perkiraanmu, lalu tekan hitung. Hasilnya berupa rentang per bulan, bukan angka pasti.</p>
          </div>
        ) : null}
        {state.kind === "loading" ? <p className="text-[16px] text-fg-muted">Menghitung perkiraan bocor…</p> : null}
        {state.kind === "error" ? (
          <div role="alert">
            <p className="text-[16px] leading-[26px] text-fg">{state.message}</p>
            <button type="button" onClick={() => setState({ kind: "idle" })} className="lv-btn lv-btn-ghost mt-4">Ulangi</button>
          </div>
        ) : null}
        {state.kind === "done" ? (
          <div>
            <p className="text-[13px] leading-[18px] text-fg-muted">Perkiraan bocor per bulan</p>
            <p className="lv-num mt-1 text-[26px] leading-8 tracking-[-0.02em] text-fg sm:text-[30px] sm:leading-9">
              {rp(state.result.low)} – {rp(state.result.high)}
            </p>
            <ul className="mt-5 flex flex-col divide-y divide-line border-y border-line">
              {state.result.parts.map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span className="text-[14px] text-fg-muted">{p.label}</span>
                  <span className="lv-num text-[14px] text-fg">{rp(p.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[13px] leading-[18px] text-fg-muted">Estimasi kasar. Asumsinya:</p>
            <ul className="mt-1.5 list-disc pl-5 text-[13px] leading-5 text-fg-muted">
              {state.result.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            <Link href="/demo" className="lv-link mt-5 inline-block text-[15px]">Lihat versi lengkapnya di Mode Demo</Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
