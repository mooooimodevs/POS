import type { Metadata } from "next";
import { Sidebar, type NavGroup } from "@/components/app/Sidebar";
import { requireRole, HOME } from "@/lib/auth";
import { ROLE_LABEL, type Role } from "@/lib/types";
import { signOut } from "../masuk/actions";

// Every page reads the session and per-role data: never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { template: "%s · Takar", default: "Takar" } };

function groups(role: Role, pending: number): NavGroup[] {
  const permintaan = { href: "/permintaan", label: "Permintaan", icon: "permintaan" as const, badge: pending };
  if (role === "gudang") {
    return [
      { links: [{ href: "/dasbor", label: "Dasbor", icon: "dasbor" }] },
      { label: "Gudang", links: [{ href: "/stok", label: "Stok", icon: "stok" }, permintaan] },
    ];
  }
  if (role === "purchasing") {
    return [
      { links: [{ href: "/dasbor", label: "Dasbor", icon: "dasbor" }] },
      { label: "Pembelian", links: [permintaan, { href: "/supplier", label: "Supplier", icon: "supplier" }] },
      { label: "Gudang", links: [{ href: "/stok", label: "Stok", icon: "stok" }] },
    ];
  }
  return [
    { links: [{ href: "/dasbor", label: "Dasbor", icon: "dasbor" }] },
    { label: "Operasional", links: [{ href: "/stok", label: "Stok", icon: "stok" }, permintaan] },
    { label: "Biaya", links: [{ href: "/resep", label: "Resep & HPP", icon: "resep" }] },
    { label: "Data", links: [{ href: "/bahan", label: "Bahan", icon: "bahan" }, { href: "/supplier", label: "Supplier", icon: "supplier" }, { href: "/pengguna", label: "Pengguna", icon: "pengguna" }] },
  ];
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireRole();
  // Badge on Permintaan: what this role should act on next.
  const waiting = profile.role === "gudang" ? ["dikirim", "sebagian"] : ["diajukan", "diproses"];
  const { count } = await supabase.from("purchase_requests").select("id", { count: "exact", head: true }).in("status", waiting);

  return (
    <div className="arus-app min-h-dvh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <a href="#isi" className="sr-only-focusable lv-btn lv-btn-primary absolute top-2 left-2 z-50">Lewati ke isi</a>
      <Sidebar groups={groups(profile.role, count ?? 0)} home={HOME[profile.role]} nama={profile.nama} role={ROLE_LABEL[profile.role]} signOut={signOut} />
      <main id="isi" className="min-w-0 bg-void-2/60 px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-[1200px]">{children}</div>
      </main>
    </div>
  );
}
