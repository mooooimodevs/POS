import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { StockBar } from "@/components/app/StockBar";
import { requireRole } from "@/lib/auth";
import { getCosts, getPositions, stockFlag } from "@/lib/data";
import { date, isoDay, qty, rp, rpShort } from "@/lib/format";
import { STATUS_LABEL, type PrStatus } from "@/lib/types";
import { listPrs, OPEN, prTotal } from "@/lib/purchase-requests";

export const metadata: Metadata = { title: "Dasbor" };

export default async function DasborPage() {
  const { supabase, profile } = await requireRole("manajer", "purchasing");
  const [prs, positions, costs] = await Promise.all([
    listPrs(supabase, profile.role, OPEN),
    getPositions(supabase),
    getCosts(supabase, profile.role),
  ]);

  const byStatus = (s: PrStatus) => prs.filter((p) => p.status === s).length;
  const queue = prs.filter((p) => p.status === "diajukan" || p.status === "diproses")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const today = isoDay();
  const soon = isoDay(3);
  const arriving = prs.filter((p) => (p.status === "dikirim" || p.status === "sebagian") && (!p.eta || p.eta <= soon));
  const low = positions.filter((p) => stockFlag(p) === "perlu");
  const cost = (id: string) => costs.get(id)?.harga_rata ?? 0;
  const stockValue = positions.reduce((s, p) => s + p.di_gudang * cost(p.item_id), 0);
  const transitValue = positions.reduce((s, p) => s + p.dalam_pengiriman * cost(p.item_id), 0);
  const openValue = prs.reduce((s, p) => s + prTotal(p), 0);

  const flow = (["diajukan", "diproses", "dipesan", "dikirim"] as PrStatus[]).map((st) => ({ st, n: byStatus(st) + (st === "dikirim" ? byStatus("sebagian") : 0) }));
  const purchasing = profile.role === "purchasing";

  return (
    <>
      <PageHeader title={purchasing ? "Dasbor purchasing" : "Dasbor"}
        lead={`Halo, ${profile.nama}. Keadaan per ${date(today)}.`}
        actions={<Link href="/permintaan" className="lv-btn lv-btn-ghost">Semua permintaan</Link>} />

      {/* The purchase request lifecycle, left to right, so counts read as a pipeline. */}
      <ol aria-label="Permintaan berjalan per status" className="ar-flow mb-3">
        {flow.map(({ st, n }) => (
          <li key={st} data-empty={n === 0 || undefined}>
            <span className="ar-flow-n">{n}</span>
            <span className="ar-flow-l">{STATUS_LABEL[st]}</span>
          </li>
        ))}
      </ol>
      <dl className="ar-kv mb-8">
        <div className="flex gap-1"><dt>Nilai pesanan berjalan</dt><dd><b>{rpShort(openValue)}</b></dd></div>
        <div className="flex gap-1"><dt>Stok di gudang</dt><dd><b>{rpShort(stockValue)}</b></dd></div>
        <div className="flex gap-1"><dt>Dalam pengiriman</dt><dd><b>{rpShort(transitValue)}</b></dd></div>
      </dl>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="antre-h">
          <h2 id="antre-h" className="ar-h2 mb-3">{purchasing ? "Perlu kamu proses" : "Menunggu purchasing"} ({queue.length})</h2>
          {queue.length === 0 ? (
            <p className="ar-alert" data-tone="info">Tidak ada permintaan yang menunggu. Permintaan baru dari gudang akan muncul di sini.</p>
          ) : (
            <ul className="ar-list">
              {queue.slice(0, 8).map((p) => {
                const late = p.tgl_butuh && p.tgl_butuh < today;
                return (
                  <li key={p.id}>
                    <Link href={`/permintaan/${p.id}`} className="ar-list-row">
                      <span className="flex items-start justify-between gap-3">
                        <span>
                          <span className="font-medium">{p.nomor}</span>
                          <span className="ar-muted"> · {p.lines.map((l) => l.nama).join(", ")}</span>
                        </span>
                        <StatusBadge status={p.status} />
                      </span>
                      <span className="ar-kv">
                        <span>Dari <b>{p.pembuat ?? "Data awal"}</b></span>
                        <span>Dibutuhkan <b>{date(p.tgl_butuh)}</b></span>
                        {late && <span className="ar-badge" data-tone="warn">Terlambat</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="tiba-h">
          <h2 id="tiba-h" className="ar-h2 mb-3">Tiba dalam 3 hari ({arriving.length})</h2>
          {arriving.length === 0 ? (
            <p className="ar-alert" data-tone="info">Tidak ada kiriman yang dijadwalkan tiba dalam 3 hari.</p>
          ) : (
            <ul className="ar-list">
              {arriving.map((p) => (
                <li key={p.id}>
                  <Link href={`/permintaan/${p.id}`} className="ar-list-row">
                    <span className="flex items-start justify-between gap-3">
                      <span>
                        <span className="font-medium">{p.nomor}</span>
                        <span className="ar-muted"> · {p.supplier ?? "supplier belum dicatat"}</span>
                      </span>
                      <StatusBadge status={p.status} />
                    </span>
                    <span className="ar-kv">
                      <span>ETA <b>{date(p.eta)}</b></span>
                      {p.no_surat_jalan && <span>Surat jalan <b>{p.no_surat_jalan}</b></span>}
                      <span><b>{rp(prTotal(p))}</b></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-10" aria-labelledby="kurang-h">
        <h2 id="kurang-h" className="ar-h2 mb-3">Bahan di bawah minimum, belum diajukan</h2>
        {low.length === 0 ? <p className="ar-alert" data-tone="info">Semua bahan di atas minimum atau sudah diajukan.</p> : (
          <div className="ar-table-wrap">
            <table className="ar-table">
              <thead><tr><th>Bahan</th><th className="num">Di gudang</th><th className="num">Minimum</th><th className="w-[160px]"><span className="sr-only">Posisi stok</span></th><th className="num">Harga rata-rata</th></tr></thead>
              <tbody>
                {low.map((p) => (
                  <tr key={p.item_id}>
                    <td><Link href={`/stok/${p.item_id}`} className="lv-link">{p.nama}</Link></td>
                    <td className="num">{qty(p.di_gudang, p.satuan_dasar)}</td>
                    <td className="num">{qty(p.stok_minimum, p.satuan_dasar)}</td>
                    <td><StockBar {...p} /></td>
                    <td className="num">{cost(p.item_id) ? `${rp(cost(p.item_id))}/${p.satuan_dasar}` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
