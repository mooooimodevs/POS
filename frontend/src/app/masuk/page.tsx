import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/features/landing/components/Logo";
import { ActionForm } from "@/components/app/ActionForm";
import { StockBar } from "@/components/app/StockBar";
import { supabaseEnv } from "@/lib/supabase/env";
import { getSession, HOME } from "@/lib/auth";
import { demoEnabled } from "@/lib/demo";
import { signIn } from "./actions";
import { DemoLogin } from "./DemoLogin";

export const metadata: Metadata = { title: "Masuk · Takar" };

const PREVIEW = [
  { nama: "Ayam potong", di_gudang: 8.5, dalam_proses: 15, dalam_pengiriman: 0, stok_minimum: 20, satuan_dasar: "kg", status: "Sudah diajukan", tone: "info" },
  { nama: "Beras", di_gudang: 62, dalam_proses: 0, dalam_pengiriman: 20, stok_minimum: 50, satuan_dasar: "kg", status: "Aman", tone: "ok" },
  { nama: "Tahu putih", di_gudang: 60, dalam_proses: 0, dalam_pengiriman: 0, stok_minimum: 100, satuan_dasar: "pcs", status: "Perlu diajukan", tone: "warn" },
];

export default async function MasukPage({ searchParams }: { searchParams: Promise<{ lanjut?: string; e?: string }> }) {
  const { lanjut, e } = await searchParams;
  const configured = supabaseEnv() !== null;
  const demo = configured && demoEnabled();

  if (configured) {
    const s = await getSession();
    if (s?.profile) redirect(HOME[s.profile.role]);
  }

  return (
    <div className="arus-app grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-5 py-8 sm:px-10 lg:px-16">
        <Link href="/" aria-label="Takar, ke beranda" className="inline-flex min-h-11 items-center self-start text-fg"><Logo size={28} /></Link>

        <div className="mx-auto my-auto w-full max-w-[420px] py-10">
          <h1 className="text-[30px] leading-9 font-semibold tracking-[-0.03em]">Masuk</h1>
          <p className="ar-muted mt-2 text-[15px] leading-6">Gunakan email dan kata sandi dari manajer usahamu.</p>

          {!configured ? (
            <p className="ar-alert mt-8" data-tone="error">
              Database belum tersambung. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di
              pengaturan environment, lalu deploy ulang. Panduan ada di <code>docs/deploy.md</code>.
            </p>
          ) : (
            <div className="mt-8">
              {e === "akses" && (
                <p className="ar-alert mb-4" data-tone="error">Akun ini belum diberi akses atau sudah dinonaktifkan. Hubungi manajer.</p>
              )}
              <ActionForm action={signIn} submitLabel="Masuk" pendingLabel="Memeriksa…" fullWidth>
                <input type="hidden" name="lanjut" value={lanjut ?? ""} />
                <label className="ar-field">Email
                  <input className="ar-input" name="email" type="email" autoComplete="username" placeholder="nama@usaha.com" required />
                </label>
                <label className="ar-field">Kata sandi
                  <input className="ar-input" name="password" type="password" autoComplete="current-password" required />
                </label>
              </ActionForm>
              <p className="ar-muted mt-4 text-[13px] leading-5">Belum punya akun? Akun dibuat oleh manajer dari menu Pengguna.</p>

              {demo && (
                <section id="akun-demo" aria-labelledby="demo-h" className="mt-10 scroll-mt-6 border-t border-line pt-8">
                  <h2 id="demo-h" className="text-[15px] leading-5 font-semibold">Coba dengan akun demo</h2>
                  <p className="ar-muted mt-1 mb-4 text-[14px] leading-5">Pilih peran untuk melihat Takar dari sisi orang itu.</p>
                  <DemoLogin />
                </section>
              )}
            </div>
          )}
        </div>
      </main>

      <aside aria-hidden="true" className="relative hidden overflow-hidden bg-void-2 lg:flex lg:flex-col lg:justify-center lg:px-16">
        <p className="max-w-[440px] text-[28px] leading-[34px] font-semibold tracking-[-0.03em] text-fg">
          Gudang, purchasing, dan manajer membaca stok yang sama.
        </p>
        <div className="mt-10 max-w-[460px] rounded-[16px] bg-void p-5 shadow-[inset_0_0_0_1px_var(--color-line),0_24px_48px_-28px_rgba(11,18,32,0.28)]">
          <p className="text-[14px] font-semibold">Stok</p>
          <ul className="mt-3 grid gap-4">
            {PREVIEW.map((p) => (
              <li key={p.nama} className="grid gap-2">
                <span className="flex items-center justify-between gap-3 text-[14px]">
                  <span className="font-medium">{p.nama}</span>
                  <span className="ar-badge" data-tone={p.tone}>{p.status}</span>
                </span>
                <StockBar {...p} />
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
