import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { getCosts, getPositions, projected, stockFlag } from "@/lib/data";
import { qty, rp, rpShort } from "@/lib/format";
import { CATEGORY_LABEL, canSeePrices, type ItemCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Stok" };

const FLAG = {
  perlu: { label: "Perlu diajukan", tone: "warn" },
  menunggu: { label: "Menunggu kiriman", tone: "info" },
  aman: { label: "Aman", tone: "ok" },
} as const;

export default async function StokPage({ searchParams }: { searchParams: Promise<{ q?: string; kat?: string; kurang?: string }> }) {
  const { supabase, profile } = await requireRole();
  const { q = "", kat = "", kurang } = await searchParams;
  const [all, costs] = await Promise.all([getPositions(supabase), getCosts(supabase, profile.role)]);
  const prices = canSeePrices(profile.role);
  const canRequest = profile.role === "gudang" || profile.role === "manajer";

  const rows = all.filter(
    (p) =>
      (!q || p.nama.toLowerCase().includes(q.toLowerCase()) || p.sku?.toLowerCase().includes(q.toLowerCase())) &&
      (!kat || p.kategori === kat) &&
      (!kurang || stockFlag(p) !== "aman"),
  );
  const needCount = all.filter((p) => stockFlag(p) === "perlu").length;
  const totalValue = prices ? all.reduce((s, p) => s + p.di_gudang * (costs.get(p.item_id)?.harga_rata ?? 0), 0) : 0;

  return (
    <>
      <PageHeader
        title="Stok"
        lead={<>Di gudang, dalam proses purchasing, dan dalam pengiriman. Proyeksi = ketiganya dijumlah.</>}
        actions={canRequest && needCount > 0 ? (
          <Link href="/permintaan/baru?saran=1" className="lv-btn lv-btn-primary">Ajukan {needCount} bahan yang kurang</Link>
        ) : canRequest ? <Link href="/permintaan/baru" className="lv-btn lv-btn-ghost">Buat permintaan</Link> : null}
      />

      {prices && (
        <p className="ar-alert mb-4" data-tone="info">Nilai stok di gudang: <strong className="text-fg">{rp(totalValue)}</strong> (harga rata-rata tertimbang)</p>
      )}

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_auto_auto] sm:items-end" role="search">
        <label className="ar-field">Cari bahan
          <input className="ar-input" name="q" defaultValue={q} placeholder="Nama atau SKU" />
        </label>
        <label className="ar-field">Kategori
          <select className="ar-input" name="kat" defaultValue={kat}>
            <option value="">Semua</option>
            {(Object.keys(CATEGORY_LABEL) as ItemCategory[]).map((k) => <option key={k} value={k}>{CATEGORY_LABEL[k]}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-[14px]">
          <input type="checkbox" name="kurang" value="1" defaultChecked={!!kurang} className="size-4" /> Hanya di bawah minimum
        </label>
        <button className="lv-btn lv-btn-ghost" type="submit">Terapkan</button>
      </form>

      <div className="ar-table-wrap">
        <table className="ar-table">
          <thead>
            <tr>
              <th>Bahan</th>
              <th className="num">Di gudang</th>
              <th className="num">Dalam proses</th>
              <th className="num">Dalam pengiriman</th>
              <th className="num">Proyeksi</th>
              <th className="num">Minimum</th>
              <th>Status</th>
              {prices && <th className="num">Harga rata-rata</th>}
              {prices && <th className="num">Nilai di gudang</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={prices ? 9 : 7} className="ar-muted py-8 text-center">Tidak ada bahan yang cocok.</td></tr>
            )}
            {rows.map((p) => {
              const flag = FLAG[stockFlag(p)];
              const cost = costs.get(p.item_id);
              return (
                <tr key={p.item_id}>
                  <td>
                    <Link href={`/stok/${p.item_id}`} className="font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg">{p.nama}</Link>
                    <div className="ar-muted text-[13px]">{CATEGORY_LABEL[p.kategori]}{p.sku ? ` · ${p.sku}` : ""}</div>
                  </td>
                  <td className="num font-medium">{qty(p.di_gudang, p.satuan_dasar)}</td>
                  <td className="num">{p.dalam_proses ? qty(p.dalam_proses, p.satuan_dasar) : "—"}</td>
                  <td className="num">{p.dalam_pengiriman ? qty(p.dalam_pengiriman, p.satuan_dasar) : "—"}</td>
                  <td className="num">{qty(projected(p), p.satuan_dasar)}</td>
                  <td className="num ar-muted">{qty(p.stok_minimum, p.satuan_dasar)}</td>
                  <td><span className="ar-badge" data-tone={flag.tone}>{flag.label}</span></td>
                  {prices && <td className="num">{cost ? `${rp(cost.harga_rata)}/${p.satuan_dasar}` : "—"}</td>}
                  {prices && <td className="num">{cost ? rpShort(p.di_gudang * cost.harga_rata) : "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
