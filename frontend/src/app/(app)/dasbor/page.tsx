import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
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

  const tiles = [
    ...(["diajukan", "diproses", "dipesan", "dikirim"] as PrStatus[]).map((s) => ({ label: STATUS_LABEL[s], value: String(byStatus(s)) })),
    { label: "Nilai pesanan berjalan", value: rpShort(openValue) },
    { label: "Nilai stok di gudang", value: rpShort(stockValue) },
    { label: "Nilai dalam pengiriman", value: rpShort(transitValue) },
    { label: "Bahan perlu diajukan", value: String(low.length) },
  ];

  return (
    <>
      <PageHeader title={profile.role === "purchasing" ? "Dasbor purchasing" : "Dasbor"}
        lead={`Halo, ${profile.nama}. Ringkasan per ${date(today)}.`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="ar-card">
            <p className="ar-muted text-[14px] leading-5">{t.label}</p>
            <p className="ar-stat mt-1">{t.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="antre-h">
          <h2 id="antre-h" className="ar-h2 mb-3">Antrean permintaan ({queue.length})</h2>
          {queue.length === 0 ? <p className="ar-muted">Tidak ada permintaan yang menunggu.</p> : (
            <ul className="grid gap-2">
              {queue.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <Link href={`/permintaan/${p.id}`} className="ar-card flex flex-wrap items-center justify-between gap-2 !p-4 hover:border-line-strong">
                    <span>
                      <span className="font-medium">{p.nomor}</span>
                      <span className="ar-muted"> · {p.lines.map((l) => l.nama).join(", ")}</span>
                      <span className="ar-muted block text-[13px]">butuh {date(p.tgl_butuh)} · dari {p.pembuat ?? "data contoh"}</span>
                    </span>
                    <StatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="tiba-h">
          <h2 id="tiba-h" className="ar-h2 mb-3">Tiba dalam 3 hari ({arriving.length})</h2>
          {arriving.length === 0 ? <p className="ar-muted">Tidak ada kiriman dalam 3 hari ke depan.</p> : (
            <ul className="grid gap-2">
              {arriving.map((p) => (
                <li key={p.id}>
                  <Link href={`/permintaan/${p.id}`} className="ar-card flex flex-wrap items-center justify-between gap-2 !p-4 hover:border-line-strong">
                    <span>
                      <span className="font-medium">{p.nomor}</span>
                      <span className="ar-muted"> · {p.supplier ?? "supplier belum dicatat"}</span>
                      <span className="ar-muted block text-[13px]">ETA {date(p.eta)}{p.no_surat_jalan ? ` · ${p.no_surat_jalan}` : ""} · {rp(prTotal(p))}</span>
                    </span>
                    <StatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-8" aria-labelledby="kurang-h">
        <h2 id="kurang-h" className="ar-h2 mb-3">Bahan di bawah minimum, belum diajukan</h2>
        {low.length === 0 ? <p className="ar-muted">Semua bahan aman atau sudah dalam proses.</p> : (
          <div className="ar-table-wrap">
            <table className="ar-table">
              <thead><tr><th>Bahan</th><th className="num">Di gudang</th><th className="num">Minimum</th><th className="num">Harga rata-rata</th></tr></thead>
              <tbody>
                {low.map((p) => (
                  <tr key={p.item_id}>
                    <td><Link href={`/stok/${p.item_id}`} className="lv-link">{p.nama}</Link></td>
                    <td className="num">{qty(p.di_gudang, p.satuan_dasar)}</td>
                    <td className="num">{qty(p.stok_minimum, p.satuan_dasar)}</td>
                    <td className="num">{cost(p.item_id) ? `${rp(cost(p.item_id))}/${p.satuan_dasar}` : "—"}</td>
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
