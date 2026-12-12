import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { requireRole } from "@/lib/auth";
import { date, dateTime, qty, rp } from "@/lib/format";
import { canSeePrices } from "@/lib/types";
import { receive, setStatus, updateOrder } from "../actions";
import { mapPr, prSelect, prTotal } from "@/lib/purchase-requests";

export const metadata: Metadata = { title: "Detail permintaan" };

const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 3 });

const OK_MESSAGE: Record<string, string> = {
  diproses: "Permintaan mulai diproses.",
  dipesan: "Ditandai sudah dipesan ke supplier.",
  dikirim: "Ditandai dikirim. Gudang bisa mencatat penerimaan saat barang tiba.",
  dibatalkan: "Permintaan dibatalkan.",
  diterima: "Barang diterima. Permintaan selesai, stok sudah bertambah.",
  sebagian: "Penerimaan sebagian dicatat. Sisanya masih dalam pengiriman.",
};

export default async function PrPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  const { id } = await params;
  const { ok } = await searchParams;
  const { supabase, profile, user } = await requireRole();
  const { data } = await supabase.from("purchase_requests").select(prSelect(profile.role)).eq("id", id).maybeSingle();
  if (!data) notFound();
  const pr = mapPr(data as unknown as Record<string, unknown>);

  const prices = canSeePrices(profile.role);
  const isBuyer = profile.role === "purchasing" || profile.role === "manajer";
  const isWarehouse = profile.role === "gudang" || profile.role === "manajer";
  const editable = isBuyer && ["diajukan", "diproses", "dipesan"].includes(pr.status);
  const receivable = isWarehouse && ["dikirim", "sebagian"].includes(pr.status);
  const ownCancel = profile.role === "gudang" && pr.status === "diajukan" && pr.dibuat_oleh === user.id;

  const suppliers = prices
    ? ((await supabase.from("suppliers").select("id, nama").order("nama")).data ?? [])
    : [];

  return (
    <>
      <p className="mb-2 text-[14px]"><Link href="/permintaan" className="lv-link">← Permintaan</Link></p>
      <PageHeader
        title={pr.nomor}
        lead={<>Dibuat {dateTime(pr.created_at)} oleh {pr.pembuat ?? "data contoh"} · terakhir diubah {dateTime(pr.updated_at)}</>}
        actions={<StatusBadge status={pr.status} />}
      />

      {ok && OK_MESSAGE[ok] && <p role="status" className="ar-alert mb-4" data-tone="ok">{OK_MESSAGE[ok]}</p>}

      <dl className="ar-card mb-6 grid gap-x-8 gap-y-3 text-[15px] sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="ar-muted text-[13px]">Dibutuhkan</dt><dd>{date(pr.tgl_butuh)}</dd></div>
        <div><dt className="ar-muted text-[13px]">ETA</dt><dd>{date(pr.eta)}</dd></div>
        <div><dt className="ar-muted text-[13px]">Surat jalan</dt><dd>{pr.no_surat_jalan ?? "—"}</dd></div>
        {prices && <div><dt className="ar-muted text-[13px]">Supplier</dt><dd>{pr.supplier ?? "Belum dipilih"}</dd></div>}
        {pr.catatan && <div className="sm:col-span-2 lg:col-span-4"><dt className="ar-muted text-[13px]">Catatan</dt><dd>{pr.catatan}</dd></div>}
      </dl>

      <div className="ar-table-wrap">
        <table className="ar-table">
          <thead>
            <tr>
              <th>Bahan</th><th className="num">Jumlah</th><th className="num">Sudah diterima</th><th className="num">Sisa</th>
              {prices && <th className="num">Harga/satuan</th>}
              {prices && <th className="num">Subtotal</th>}
            </tr>
          </thead>
          <tbody>
            {pr.lines.map((l) => {
              const sisa = Math.max(l.qty * l.faktor - l.qty_diterima_dasar, 0);
              return (
                <tr key={l.id}>
                  <td><Link href={`/stok/${l.item_id}`} className="font-medium underline decoration-line-strong underline-offset-4">{l.nama}</Link></td>
                  <td className="num">{fmt(l.qty)} {l.satuan}</td>
                  <td className="num">{qty(l.qty_diterima_dasar, l.satuan_dasar)}</td>
                  <td className="num">{["selesai", "dibatalkan"].includes(pr.status) ? "—" : qty(sisa, l.satuan_dasar)}</td>
                  {prices && <td className="num">{l.harga !== null ? `${rp(l.harga)}/${l.satuan}` : "—"}</td>}
                  {prices && <td className="num">{l.harga !== null ? rp(l.harga * l.qty) : "—"}</td>}
                </tr>
              );
            })}
          </tbody>
          {prices && (
            <tfoot>
              <tr><td colSpan={5} className="num font-medium">Total</td><td className="num font-semibold">{rp(prTotal(pr))}</td></tr>
            </tfoot>
          )}
        </table>
      </div>

      {editable && (
        <div className="mt-8 grid gap-4 lg:grid-cols-[3fr_2fr]">
          <section className="ar-card" aria-labelledby="ubah-h">
            <h2 id="ubah-h" className="ar-h2 mb-4">Ubah pesanan</h2>
            <ActionForm action={updateOrder} submitLabel="Simpan pesanan">
              <input type="hidden" name="pr_id" value={pr.id} />
              <label className="ar-field">Supplier
                <select className="ar-input" name="supplier_id" defaultValue={pr.supplier_id ?? ""}>
                  <option value="">Belum dipilih</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
                </select>
              </label>
              {suppliers.length === 0 && <p className="ar-muted text-[13px]">Belum ada supplier. <Link href="/supplier" className="lv-link">Tambah supplier</Link>.</p>}
              {pr.lines.map((l) => (
                <fieldset key={l.id} className="grid grid-cols-2 gap-3 border-t border-line pt-3">
                  <legend className="col-span-2 float-left mb-1 text-[14px] font-medium">{l.nama}</legend>
                  <input type="hidden" name="line_id" value={l.id} />
                  <label className="ar-field">Jumlah ({l.satuan})
                    <input className="ar-input" name="qty" type="number" step="any" min="0" inputMode="decimal" defaultValue={l.qty} required />
                  </label>
                  <label className="ar-field">Harga per {l.satuan} (Rp)
                    <input className="ar-input" name="harga" type="number" step="any" min="0" inputMode="decimal" defaultValue={l.harga ?? ""} />
                  </label>
                </fieldset>
              ))}
            </ActionForm>
          </section>

          <section className="ar-card grid content-start gap-4" aria-labelledby="status-h">
            <h2 id="status-h" className="ar-h2">Status</h2>
            {pr.status === "diajukan" && (
              <ActionForm action={setStatus} submitLabel="Mulai proses" variant="ghost">
                <input type="hidden" name="pr_id" value={pr.id} /><input type="hidden" name="status" value="diproses" />
              </ActionForm>
            )}
            {(pr.status === "diajukan" || pr.status === "diproses") && (
              <ActionForm action={setStatus} submitLabel="Tandai sudah dipesan ke supplier">
                <input type="hidden" name="pr_id" value={pr.id} /><input type="hidden" name="status" value="dipesan" />
                <p className="ar-muted text-[13px] leading-5">Simpan supplier di form pesanan dulu.</p>
              </ActionForm>
            )}
            {pr.status === "dipesan" && (
              <ActionForm action={setStatus} submitLabel="Tandai dikirim supplier">
                <input type="hidden" name="pr_id" value={pr.id} /><input type="hidden" name="status" value="dikirim" />
                <label className="ar-field">Perkiraan tiba (ETA)
                  <input className="ar-input" name="eta" type="date" />
                </label>
                <label className="ar-field">No. surat jalan / resi
                  <input className="ar-input" name="no_surat_jalan" />
                </label>
              </ActionForm>
            )}
            <div className="border-t border-line pt-4">
              <ActionForm action={setStatus} submitLabel="Batalkan pesanan" variant="danger" size="sm">
                <input type="hidden" name="pr_id" value={pr.id} /><input type="hidden" name="status" value="dibatalkan" />
              </ActionForm>
            </div>
          </section>
        </div>
      )}

      {receivable && (
        <section className="ar-card mt-8" aria-labelledby="terima-h">
          <h2 id="terima-h" className="ar-h2">Terima barang</h2>
          <p className="ar-muted mt-1 mb-4 text-[14px] leading-5">Isi jumlah yang benar-benar datang. Bisa diterima sebagian.</p>
          <ActionForm action={receive} submitLabel="Simpan penerimaan">
            <input type="hidden" name="pr_id" value={pr.id} />
            {pr.lines.map((l) => {
              const sisa = Math.max(l.qty * l.faktor - l.qty_diterima_dasar, 0) / l.faktor;
              return (
                <div key={l.id} className="grid gap-2 sm:grid-cols-[2fr_1fr] sm:items-end">
                  <input type="hidden" name="line_id" value={l.id} />
                  <p className="text-[15px]"><span className="font-medium">{l.nama}</span> <span className="ar-muted">· sisa {fmt(sisa)} {l.satuan}</span></p>
                  <label className="ar-field">Diterima ({l.satuan})
                    <input className="ar-input" name="qty" type="number" step="any" min="0" max={sisa} inputMode="decimal" defaultValue={sisa > 0 ? sisa : 0} />
                  </label>
                </div>
              );
            })}
            <label className="ar-field">Catatan
              <input className="ar-input" name="catatan" placeholder="Mis. 1 karung basah, ditolak" />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-[14px]">
              <input type="checkbox" name="tutup" value="1" className="size-4" /> Tutup permintaan, sisa tidak akan dikirim
            </label>
          </ActionForm>
        </section>
      )}

      {ownCancel && (
        <div className="mt-8">
          <ActionForm action={setStatus} submitLabel="Batalkan permintaan" variant="danger" size="sm">
            <input type="hidden" name="pr_id" value={pr.id} /><input type="hidden" name="status" value="dibatalkan" />
          </ActionForm>
        </div>
      )}
    </>
  );
}
