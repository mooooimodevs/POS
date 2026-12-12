import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { getCosts, getPositions } from "@/lib/data";
import { num, qty } from "@/lib/format";
import { CATEGORY_LABEL, type ItemCategory } from "@/lib/types";
import { addConversion, createItem, updateItem } from "./actions";

export const metadata: Metadata = { title: "Bahan" };

export default async function BahanPage() {
  const { supabase, profile } = await requireRole("manajer");
  const [items, costs, convRes] = await Promise.all([
    getPositions(supabase, { includeInactive: true }),
    getCosts(supabase, profile.role),
    supabase.from("unit_conversions").select("item_id, satuan, faktor").order("faktor"),
  ]);
  const convs = convRes.data ?? [];
  const itemSelect = (
    <select className="ar-input" name="item_id" required defaultValue="">
      <option value="" disabled>Pilih bahan</option>
      {items.map((i) => <option key={i.item_id} value={i.item_id}>{i.nama} ({i.satuan_dasar})</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Bahan" lead="Daftar bahan, satuan, konversi, stok minimum, dan harga. Harga di sini dipakai untuk HPP sampai ada harga dari penerimaan barang." />

      <div className="ar-table-wrap">
        <table className="ar-table">
          <thead><tr><th>Bahan</th><th>Kategori</th><th>Satuan dasar</th><th>Konversi</th><th className="num">Minimum</th><th className="num">Harga rata-rata</th><th>Status</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.item_id}>
                <td><Link href={`/stok/${i.item_id}`} className="lv-link font-medium">{i.nama}</Link><div className="ar-muted text-[13px]">{i.sku ?? "—"}</div></td>
                <td>{CATEGORY_LABEL[i.kategori]}</td>
                <td>{i.satuan_dasar}</td>
                <td className="ar-muted text-[13px]">
                  {convs.filter((c) => c.item_id === i.item_id).map((c) => `1 ${c.satuan} = ${num(c.faktor).toLocaleString("id-ID")} ${i.satuan_dasar}`).join(" · ") || "—"}
                </td>
                <td className="num">{qty(i.stok_minimum, i.satuan_dasar)}</td>
                <td className="num">{costs.has(i.item_id) ? `Rp${costs.get(i.item_id)!.harga_rata.toLocaleString("id-ID", { maximumFractionDigits: 2 })}/${i.satuan_dasar}` : "—"}</td>
                <td>{i.aktif ? <span className="ar-badge" data-tone="ok">Aktif</span> : <span className="ar-badge" data-tone="mute">Nonaktif</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <section className="ar-card" aria-labelledby="b-new">
          <h2 id="b-new" className="ar-h2 mb-4">Tambah bahan</h2>
          <ActionForm action={createItem} submitLabel="Tambah bahan" resetOnOk>
            <label className="ar-field">Nama<input className="ar-input" name="nama" required /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="ar-field">SKU<input className="ar-input" name="sku" placeholder="Opsional" /></label>
              <label className="ar-field">Kategori
                <select className="ar-input" name="kategori">
                  {(Object.keys(CATEGORY_LABEL) as ItemCategory[]).map((k) => <option key={k} value={k}>{CATEGORY_LABEL[k]}</option>)}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="ar-field">Satuan dasar<input className="ar-input" name="satuan_dasar" required placeholder="gram, ml, pcs" /></label>
              <label className="ar-field">Stok minimum<input className="ar-input" name="stok_minimum" type="number" min="0" step="any" /></label>
            </div>
            <label className="ar-field">Harga per satuan dasar (Rp)<input className="ar-input" name="harga" type="number" min="0" step="any" placeholder="Opsional" /></label>
          </ActionForm>
        </section>

        <section className="ar-card" aria-labelledby="b-edit">
          <h2 id="b-edit" className="ar-h2 mb-4">Ubah bahan</h2>
          <ActionForm action={updateItem} submitLabel="Simpan perubahan">
            <label className="ar-field">Bahan{itemSelect}</label>
            <label className="ar-field">Stok minimum baru (satuan dasar)<input className="ar-input" name="stok_minimum" type="number" min="0" step="any" placeholder="Kosongkan bila tetap" /></label>
            <label className="ar-field">Koreksi harga rata-rata (Rp/satuan dasar)<input className="ar-input" name="harga" type="number" min="0" step="any" placeholder="Kosongkan bila tetap" /></label>
            <label className="ar-field">Status
              <select className="ar-input" name="aktif" defaultValue=""><option value="">Tetap</option><option value="1">Aktif</option><option value="0">Nonaktif</option></select>
            </label>
          </ActionForm>
        </section>

        <section className="ar-card" aria-labelledby="b-conv">
          <h2 id="b-conv" className="ar-h2 mb-4">Tambah satuan beli</h2>
          <ActionForm action={addConversion} submitLabel="Tambah satuan" resetOnOk>
            <label className="ar-field">Bahan{itemSelect}</label>
            <label className="ar-field">Nama satuan<input className="ar-input" name="satuan" required placeholder="karung 25 kg" /></label>
            <label className="ar-field">Isi dalam satuan dasar<input className="ar-input" name="faktor" type="number" min="0" step="any" required placeholder="25000" /></label>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
