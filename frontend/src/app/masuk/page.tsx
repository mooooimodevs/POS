import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArusLogo } from "@/features/landing/components/ArusLogo";
import { ActionForm } from "@/components/app/ActionForm";
import { supabaseEnv } from "@/lib/supabase/env";
import { getSession, HOME } from "@/lib/auth";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Masuk · Arus Stok" };

export default async function MasukPage({ searchParams }: { searchParams: Promise<{ lanjut?: string; e?: string }> }) {
  const { lanjut, e } = await searchParams;
  const configured = supabaseEnv() !== null;

  if (configured) {
    const s = await getSession();
    if (s?.profile) redirect(HOME[s.profile.role]);
  }

  return (
    <div className="arus-app grid min-h-dvh place-items-center px-4 py-10">
      <main className="w-full max-w-[400px]">
        <Link href="/" aria-label="Arus, ke beranda" className="inline-flex min-h-11 items-center text-fg"><ArusLogo size={26} /></Link>
        <h1 className="ar-h1 mt-6">Masuk ke Arus Stok</h1>
        <p className="ar-muted mt-2 text-[15px] leading-6">Akun dibuat oleh manajer. Tidak ada pendaftaran mandiri.</p>

        {!configured ? (
          <p className="ar-alert mt-6" data-tone="error">
            Database belum tersambung. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di
            pengaturan environment, lalu deploy ulang. Panduan ada di <code>docs/deploy.md</code>.
          </p>
        ) : (
          <div className="mt-6">
            {e === "akses" && (
              <p className="ar-alert mb-4" data-tone="error">Akun ini belum diberi akses atau sudah dinonaktifkan. Hubungi manajer.</p>
            )}
            <ActionForm action={signIn} submitLabel="Masuk" pendingLabel="Memeriksa…">
              <input type="hidden" name="lanjut" value={lanjut ?? ""} />
              <label className="ar-field">Email
                <input className="ar-input" name="email" type="email" autoComplete="username" required />
              </label>
              <label className="ar-field">Kata sandi
                <input className="ar-input" name="password" type="password" autoComplete="current-password" required />
              </label>
            </ActionForm>
          </div>
        )}
      </main>
    </div>
  );
}
