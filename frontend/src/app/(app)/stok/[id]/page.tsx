import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { requireRole } from "@/lib/auth";
import { getCosts, getPositions, projected } from "@/lib/data";
import { date, dateTime, num, qty, rp } from "@/lib/format";
import { CATEGORY_LABEL, MOVEMENT_LABEL, canSeePrices, type MovementType, type PrStatus } from "@/lib/types";
import { opname, recordOut } from "../actions";

export const metadata: Metadata = { title: "Detail bahan" };

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireRole();
  const [positions, costs, convRes, movRes, lineRes] = await Promise.all([
    getPositions(supabase, { includeInactive: true }),
    getCosts(supabase, profile.role),
    supabase.from("unit_conversions").select("satuan, faktor").eq("item_id", id).order("faktor"),
    supabase.from("stock_movements").select("id, qty, tipe, catatan, created_at, pr_id, profiles(nama)").eq("item_id", id)
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("purchase_request_lines").select("qty, satuan, faktor, qty_diterima_dasar, purchase_requests!inner(id, nomor, status, eta)")
      .eq("item_id", id).in("purchase_requests.status", ["diajukan", "diproses", "dipesan", "dikirim", "sebagian"]),
  ]);
  const p = positions.find((x) => x.item_id === id);
  if (!p) notFound();

  const cost = costs.get(id);
  const units = [{ satuan: p.satuan_dasar, faktor: 1 }, ...(convRes.data ?? []).map((c) => ({ satuan: c.satuan, faktor: num(c.faktor) }))];
  const canWrite = profile.role === "gudang" || profile.role === "manajer";
  const prices = canSeePrices(profile.role);

  const stats = [
    { label: "Di gudang", value: p.di_gudang },
    { label: "Dalam proses purchasing", value: p.dalam_proses },
    { label: "Dalam pengiriman", value: p.dalam_pengiriman },
    { label: "Proyeksi", value: projected(p) },
  ];

  return (
    <>
      <p className="mb-2 text-[14px]"><Link href="/stok" className="lv-link">← Stok</Link></p>
      <PageHeader
        title={p.nama}
        lead={<>{CATEGORY_LABEL[p.kategori]}{p.sku ? ` · ${p.sku}` : ""} · minimum {qty(p.stok_minimum, p.satuan_dasar)}{!p.aktif && " · nonaktif"}</>}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="ar-card">
            <p className="ar-muted text-[14px]">{s.label}</p>
            <p className="ar-stat mt-1">{qty(s.value, p.satuan_dasar)}</p>
          </div>
        ))}
      </div>

      {prices && (
        <div className="ar-card mt-3 flex flex-wrap gap-x-8 gap-y-2 text-[15px]">
          <span>Harga rata-rata: <strong>{cost ? `${rp(cost.harga_rata)}/${p.satuan_dasar}` : "belum ada"}</strong></span>
          <span>Harga beli terakhir: <strong>{cost?.harga_terakhir != null ? `${rp(cost.harga_terakhir)}/${p.satuan_dasar}` : "–"}</strong></span>
          <span>Nilai di gudang: <strong>{cost ? rp(p.di_gudang * cost.harga_rata) : "–"}</strong></span>
        </div>
      )}

      {canWrite && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <section className="ar-card" aria-labelledby="keluar-h">
            <h2 id="keluar-h" className="ar-h2 mb-4">Catat barang keluar atau rusak</h2>
            <ActionForm action={recordOut} submitLabel="Catat" resetOnOk>
              <input type="hidden" name="item_id" value={id} />
              <div className="grid grid-cols-[1fr_1fr] gap-3">
                <label className="ar-field">Jumlah
                  <input className="ar-input" name="qty" type="number" step="any" min="0" inputMode="decimal" required />
                </label>
                <label className="ar-field">Satuan
                  <select className="ar-input" name="satuan">{units.map((u) => <option key={u.satuan}>{u.satuan}</option>)}</select>
                </label>
              </div>
              <fieldset className="flex gap-4 text-[14px]">
                <legend className="sr-only">Jenis</legend>
                <label className="flex min-h-11 items-center gap-2"><input type="radio" name="tipe" value="keluar" defaultChecked className="size-4" /> Keluar ke dapur</label>
                <label className="flex min-h-11 items-center gap-2"><input type="radio" name="tipe" value="rusak" className="size-4" /> Rusak/basi</label>
              </fieldset>
              <label className="ar-field">Catatan
                <input className="ar-input" name="catatan" placeholder="Opsional" />
              </label>
            </ActionForm>
          </section>

          <section className="ar-card" aria-labelledby="opname-h">
            <h2 id="opname-h" className="ar-h2">Stok opname</h2>
            <p className="ar-muted mt-1 mb-4 text-[14px] leading-5">Isi jumlah hasil hitung fisik. Sistem mencatat selisihnya.</p>
            <ActionForm action={opname} submitLabel="Simpan hasil hitung" resetOnOk>
              <input type="hidden" name="item_id" value={id} />
              <div className="grid grid-cols-[1fr_1fr] gap-3">
                <label className="ar-field">Jumlah fisik
                  <input className="ar-input" name="qty" type="number" step="any" min="0" inputMode="decimal" required />
                </label>
                <label className="ar-field">Satuan
                  <select className="ar-input" name="faktor">{units.map((u) => <option key={u.satuan} value={u.faktor}>{u.satuan}</option>)}</select>
                </label>
              </div>
              <label className="ar-field">Catatan
                <input className="ar-input" name="catatan" placeholder="Opsional" />
              </label>
            </ActionForm>
          </section>
        </div>
      )}

      <section className="mt-8" aria-labelledby="pr-h">
        <h2 id="pr-h" className="ar-h2 mb-3">Permintaan yang masih berjalan</h2>
        {(lineRes.data ?? []).length === 0 ? (
          <p className="ar-muted text-[15px]">Tidak ada.</p>
        ) : (
          <div className="ar-table-wrap">
            <table className="ar-table">
              <thead><tr><th>Nomor</th><th>Status</th><th className="num">Jumlah</th><th className="num">Sudah diterima</th><th>ETA</th></tr></thead>
              <tbody>
                {(lineRes.data ?? []).map((l) => {
                  const pr = l.purchase_requests as unknown as { id: string; nomor: string; status: PrStatus; eta: string | null };
                  return (
                    <tr key={pr.id}>
                      <td><Link href={`/permintaan/${pr.id}`} className="lv-link">{pr.nomor}</Link></td>
                      <td><StatusBadge status={pr.status} /></td>
                      <td className="num">{num(l.qty).toLocaleString("id-ID")} {l.satuan}</td>
                      <td className="num">{qty(num(l.qty_diterima_dasar), p.satuan_dasar)}</td>
                      <td>{date(pr.eta)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="mut-h">
        <h2 id="mut-h" className="ar-h2 mb-3">Riwayat mutasi</h2>
        <div className="ar-table-wrap">
          <table className="ar-table">
            <thead><tr><th>Waktu</th><th>Jenis</th><th className="num">Jumlah</th><th>Oleh</th><th>Catatan</th></tr></thead>
            <tbody>
              {(movRes.data ?? []).length === 0 && <tr><td colSpan={5} className="ar-muted py-6 text-center">Belum ada mutasi.</td></tr>}
              {(movRes.data ?? []).map((m) => {
                const v = num(m.qty);
                const by = (m.profiles as unknown as { nama: string } | null)?.nama;
                return (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap">{dateTime(m.created_at)}</td>
                    <td>{MOVEMENT_LABEL[m.tipe as MovementType]}</td>
                    <td className={`num font-medium ${v < 0 ? "text-loss" : ""}`}>{v > 0 ? "+" : ""}{qty(v, p.satuan_dasar)}</td>
                    <td>{by ?? "Sistem"}</td>
                    <td className="ar-muted">{m.catatan ?? "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
