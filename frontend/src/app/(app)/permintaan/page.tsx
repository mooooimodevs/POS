import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { requireRole } from "@/lib/auth";
import { date, isoDay, rp } from "@/lib/format";
import { canSeePrices, type PrStatus } from "@/lib/types";
import { listPrs, OPEN, prTotal } from "@/lib/purchase-requests";

export const metadata: Metadata = { title: "Permintaan" };

const TABS: { key: string; label: string; statuses?: PrStatus[] }[] = [
  { key: "aktif", label: "Berjalan", statuses: OPEN },
  { key: "selesai", label: "Selesai", statuses: ["selesai"] },
  { key: "dibatalkan", label: "Dibatalkan", statuses: ["dibatalkan"] },
  { key: "semua", label: "Semua" },
];

export default async function PermintaanPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { supabase, profile } = await requireRole();
  const { s = "aktif" } = await searchParams;
  const tab = TABS.find((t) => t.key === s) ?? TABS[0]!;
  const prs = await listPrs(supabase, profile.role, tab.statuses);
  const prices = canSeePrices(profile.role);
  const today = isoDay();
  const canCreate = profile.role === "gudang" || profile.role === "manajer";

  const lead =
    profile.role === "purchasing"
      ? "Proses permintaan dari gudang: pilih supplier, isi harga, lalu tandai dipesan dan dikirim."
      : profile.role === "gudang"
        ? "Permintaan pembelian dari gudang. Catat penerimaan saat barang yang dikirim sudah sampai."
        : "Semua permintaan pembelian dan statusnya.";

  return (
    <>
      <PageHeader title="Permintaan pembelian" lead={lead}
        actions={canCreate ? <Link href="/permintaan/baru" className="lv-btn lv-btn-primary">Buat permintaan</Link> : null} />

      <nav aria-label="Filter status" className="ar-nav mb-4 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <Link key={t.key} href={`/permintaan?s=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined}>{t.label}</Link>
        ))}
      </nav>

      <ul className="ar-list md:hidden">
        {prs.length === 0 && <li className="ar-muted px-4 py-8 text-center">{canCreate ? "Belum ada permintaan di sini. Buat permintaan saat bahan mulai kurang." : "Belum ada permintaan di sini."}</li>}
        {prs.map((pr) => {
          const late = pr.tgl_butuh && OPEN.includes(pr.status) && pr.tgl_butuh < today;
          return (
            <li key={pr.id}>
              <Link href={`/permintaan/${pr.id}`} className="ar-list-row">
                <span className="flex items-start justify-between gap-3">
                  <span className="font-medium">{pr.nomor}</span>
                  <StatusBadge status={pr.status} />
                </span>
                <span>
                  {pr.lines.slice(0, 2).map((l) => l.nama).join(", ")}
                  {pr.lines.length > 2 && <span className="ar-muted"> +{pr.lines.length - 2} lagi</span>}
                </span>
                <span className="ar-kv">
                  <span>Dibutuhkan <b>{date(pr.tgl_butuh)}</b></span>
                  {pr.eta && <span>ETA <b>{date(pr.eta)}</b></span>}
                  {prices && prTotal(pr) > 0 && <span><b>{rp(prTotal(pr))}</b></span>}
                  {late && <span className="ar-badge" data-tone="warn">Terlambat</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="ar-table-wrap hidden md:block">
        <table className="ar-table">
          <thead>
            <tr>
              <th>Nomor</th><th>Status</th><th>Bahan</th><th>Dibuat</th><th>Dibutuhkan</th><th>ETA</th>
              {prices && <th>Supplier</th>}
              {prices && <th className="num">Nilai pesanan</th>}
            </tr>
          </thead>
          <tbody>
            {prs.length === 0 && <tr><td colSpan={prices ? 8 : 6} className="ar-muted py-8 text-center">{canCreate ? "Belum ada permintaan di sini. Buat permintaan saat bahan mulai kurang." : "Belum ada permintaan di sini."}</td></tr>}
            {prs.map((pr) => {
              const late = pr.tgl_butuh && OPEN.includes(pr.status) && pr.tgl_butuh < today;
              return (
                <tr key={pr.id}>
                  <td><Link href={`/permintaan/${pr.id}`} className="lv-link font-medium">{pr.nomor}</Link></td>
                  <td><StatusBadge status={pr.status} /></td>
                  <td className="max-w-[260px]">
                    {pr.lines.slice(0, 2).map((l) => l.nama).join(", ")}
                    {pr.lines.length > 2 && <span className="ar-muted"> +{pr.lines.length - 2} lagi</span>}
                  </td>
                  <td className="whitespace-nowrap">{date(pr.created_at)}<div className="ar-muted text-[13px]">{pr.pembuat ?? "Data awal"}</div></td>
                  <td className="whitespace-nowrap">{date(pr.tgl_butuh)}{late && <div><span className="ar-badge mt-1" data-tone="warn">Terlambat</span></div>}</td>
                  <td className="whitespace-nowrap">{date(pr.eta)}</td>
                  {prices && <td>{pr.supplier ?? <span className="ar-muted">Belum dipilih</span>}</td>}
                  {prices && <td className="num">{prTotal(pr) ? rp(prTotal(pr)) : "–"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
