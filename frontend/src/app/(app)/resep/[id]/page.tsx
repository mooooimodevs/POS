import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { pct, rp } from "@/lib/format";
import { addLine, archiveMenu, deleteLine, updateMenu } from "../actions";
import { getRecipeData } from "@/lib/recipes";

export const metadata: Metadata = { title: "Resep" };

const n2 = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 2 });

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole("manajer");
  const { menus, items, costs, priceMap } = await getRecipeData(supabase);
  const menu = menus.find((m) => m.id === id);
  if (!menu) notFound();

  const c = costs.get(id)!;
  const itemById = new Map(items.map((i) => [i.id, i]));
  const menuById = new Map(menus.map((m) => [m.id, m]));
  const subs = menus.filter((m) => m.is_sub_resep && m.id !== id);
  const fc = menu.harga_jual ? c.perUnit / menu.harga_jual : null;

  return (
    <>
      <p className="mb-2 text-[14px]"><Link href="/resep" className="lv-link">← Resep & HPP</Link></p>
      <PageHeader title={menu.nama}
        lead={menu.is_sub_resep
          ? `Sub-resep, hasil ${n2(menu.hasil_qty)} ${menu.hasil_satuan}.`
          : "Biaya per porsi dari resep di bawah."} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="ar-card"><p className="ar-muted text-[14px]">{menu.is_sub_resep ? "Biaya total" : "HPP per porsi"}</p><p className="ar-stat mt-1">{rp(c.total)}</p></div>
        {menu.is_sub_resep ? (
          <div className="ar-card"><p className="ar-muted text-[14px]">Per {menu.hasil_satuan}</p><p className="ar-stat mt-1">Rp{n2(c.perUnit)}</p></div>
        ) : (
          <>
            <div className="ar-card"><p className="ar-muted text-[14px]">Harga jual</p><p className="ar-stat mt-1">{menu.harga_jual ? rp(menu.harga_jual) : "–"}</p></div>
            <div className="ar-card"><p className="ar-muted text-[14px]">Untung kotor</p><p className="ar-stat mt-1">{menu.harga_jual ? rp(menu.harga_jual - c.perUnit) : "–"}</p></div>
            <div className="ar-card"><p className="ar-muted text-[14px]">Food cost</p><p className={`ar-stat mt-1 ${fc && fc > 0.4 ? "text-loss" : ""}`}>{fc === null ? "–" : pct(fc, 1)}</p></div>
          </>
        )}
      </div>
      {c.missing.length > 0 && <p className="ar-alert mt-3" data-tone="error">Ada bahan yang belum punya harga, jadi HPP di atas lebih rendah dari sebenarnya.</p>}

      <h2 className="ar-h2 mt-8 mb-3">Komposisi</h2>
      <div className="ar-table-wrap">
        <table className="ar-table">
          <thead>
            <tr><th>Bahan</th><th className="num">Per porsi</th><th className="num">Terpakai</th><th className="num">Perlu dibeli</th><th className="num">Harga/satuan</th><th className="num">Biaya</th><th className="num">Porsi biaya</th><th><span className="sr-only">Aksi</span></th></tr>
          </thead>
          <tbody>
            {c.lines.length === 0 && <tr><td colSpan={8} className="ar-muted py-6 text-center">Belum ada bahan. Tambahkan di bawah.</td></tr>}
            {[...c.lines].sort((a, b) => b.cost - a.cost).map((l) => {
              const item = l.item_id ? itemById.get(l.item_id) : null;
              const sub = l.sub_menu_id ? menuById.get(l.sub_menu_id) : null;
              const unit = item?.satuan_dasar ?? sub?.hasil_satuan ?? "";
              return (
                <tr key={l.id}>
                  <td>
                    {item ? <Link href={`/stok/${item.id}`} className="lv-link">{item.nama}</Link>
                      : sub ? <><Link href={`/resep/${sub.id}`} className="lv-link">{sub.nama}</Link> <span className="ar-badge ml-1" data-tone="info">sub-resep</span></>
                      : "?"}
                  </td>
                  <td className="num">{n2(l.qty)} {unit}</td>
                  <td className="num">{n2(l.yield_pct)}%</td>
                  <td className="num">{n2(l.grossQty)} {unit}</td>
                  <td className="num">{l.unitCost === null ? <span className="text-loss">belum ada</span> : `Rp${n2(l.unitCost)}`}</td>
                  <td className="num font-medium">{rp(l.cost)}</td>
                  <td className="num ar-muted">{c.total ? pct(l.cost / c.total) : "–"}</td>
                  <td>
                    <ActionForm action={deleteLine} submitLabel="Hapus" pendingLabel="…" variant="ghost" size="sm" className="contents">
                      <input type="hidden" name="id" value={l.id} /><input type="hidden" name="menu_id" value={id} />
                    </ActionForm>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ar-muted mt-2 text-[13px] leading-5">Terpakai adalah bagian bahan yang masuk ke piring setelah dibersihkan. Ayam 200 g di piring dengan 85% terpakai berarti perlu dibeli 235 g ayam mentah.</p>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <section className="ar-card" aria-labelledby="tambah-h">
          <h2 id="tambah-h" className="ar-h2 mb-4">Tambah bahan</h2>
          <ActionForm action={addLine} submitLabel="Tambah" resetOnOk>
            <input type="hidden" name="menu_id" value={id} />
            <label className="ar-field">Bahan atau sub-resep
              <select className="ar-input" name="bahan" required defaultValue="">
                <option value="" disabled>Pilih</option>
                <optgroup label="Bahan">
                  {items.map((i) => <option key={i.id} value={`item:${i.id}`}>{i.nama} ({i.satuan_dasar}{priceMap.has(i.id) ? "" : ", belum ada harga"})</option>)}
                </optgroup>
                {subs.length > 0 && (
                  <optgroup label="Sub-resep">
                    {subs.map((m) => <option key={m.id} value={`sub:${m.id}`}>{m.nama} ({m.hasil_satuan})</option>)}
                  </optgroup>
                )}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="ar-field">Jumlah per porsi (gram, ml, atau pcs)
                <input className="ar-input" name="qty" type="number" step="any" min="0" inputMode="decimal" required />
              </label>
              <label className="ar-field">Bagian terpakai (%)
                <input className="ar-input" name="yield_pct" type="number" step="any" min="1" max="100" defaultValue={100} inputMode="decimal" />
              </label>
            </div>
          </ActionForm>
        </section>

        <section className="ar-card" aria-labelledby="ubah-h">
          <h2 id="ubah-h" className="ar-h2 mb-4">Ubah {menu.is_sub_resep ? "sub-resep" : "menu"}</h2>
          <ActionForm action={updateMenu} submitLabel="Simpan">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="is_sub_resep" value={menu.is_sub_resep ? "1" : "0"} />
            <label className="ar-field">Nama<input className="ar-input" name="nama" defaultValue={menu.nama} required /></label>
            {menu.is_sub_resep ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="ar-field">Hasil<input className="ar-input" name="hasil_qty" type="number" step="any" min="0" defaultValue={menu.hasil_qty} /></label>
                <label className="ar-field">Satuan hasil<input className="ar-input" name="hasil_satuan" defaultValue={menu.hasil_satuan} /></label>
              </div>
            ) : (
              <label className="ar-field">Harga jual (Rp)
                <input className="ar-input" name="harga_jual" type="number" step="any" min="0" defaultValue={menu.harga_jual ?? ""} />
              </label>
            )}
          </ActionForm>
          <div className="mt-6 border-t border-line pt-4">
            <ActionForm action={archiveMenu} submitLabel={`Arsipkan ${menu.is_sub_resep ? "sub-resep" : "menu"}`} variant="danger" size="sm">
              <input type="hidden" name="id" value={id} />
            </ActionForm>
          </div>
        </section>
      </div>
    </>
  );
}
