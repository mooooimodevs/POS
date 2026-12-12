import type { Metadata } from "next";
import Link from "next/link";
import { ArusLogo } from "@/features/landing/components/ArusLogo";
import { NavLinks } from "@/components/app/NavLinks";
import { requireRole, HOME } from "@/lib/auth";
import { ROLE_LABEL, type Role } from "@/lib/types";
import { signOut } from "../masuk/actions";

// Every page reads the session and per-role data: never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { template: "%s · Arus Stok", default: "Arus Stok" } };

const LINKS: Record<Role, { href: string; label: string }[]> = {
  manajer: [
    { href: "/dasbor", label: "Dasbor" },
    { href: "/stok", label: "Stok" },
    { href: "/permintaan", label: "Permintaan" },
    { href: "/resep", label: "Resep & HPP" },
    { href: "/bahan", label: "Bahan" },
    { href: "/supplier", label: "Supplier" },
    { href: "/pengguna", label: "Pengguna" },
  ],
  purchasing: [
    { href: "/dasbor", label: "Dasbor" },
    { href: "/permintaan", label: "Permintaan" },
    { href: "/stok", label: "Stok" },
    { href: "/supplier", label: "Supplier" },
  ],
  gudang: [
    { href: "/stok", label: "Stok" },
    { href: "/permintaan", label: "Permintaan" },
  ],
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole();
  return (
    <div className="arus-app min-h-dvh">
      <a href="#isi" className="sr-only-focusable lv-btn lv-btn-primary absolute top-2 left-2 z-50">Lewati ke isi</a>
      <header className="border-b border-line bg-void">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link href={HOME[profile.role]} aria-label="Arus Stok, ke halaman utama" className="flex min-h-11 items-center gap-2 text-fg">
            <ArusLogo size={22} />
            <span className="text-[14px] font-semibold text-fg-muted">Stok</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-[14px] leading-5">
              <span className="font-medium">{profile.nama}</span>
              <span className="ar-badge ml-2" data-tone="info">{ROLE_LABEL[profile.role]}</span>
            </span>
            <form action={signOut}>
              <button type="submit" className="lv-btn lv-btn-ghost ar-btn-sm">Keluar</button>
            </form>
          </div>
          <div className="w-full">
            <NavLinks links={LINKS[profile.role]} />
          </div>
        </div>
      </header>
      <main id="isi" className="mx-auto max-w-[1200px] px-4 pt-8 pb-16 sm:px-6">{children}</main>
    </div>
  );
}
