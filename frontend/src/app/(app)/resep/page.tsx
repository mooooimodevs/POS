import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { pct, rp } from "@/lib/format";
import { createMenu } from "./actions";
import { getRecipeData } from "@/lib/recipes";

export const metadata: Metadata = { title: "Resep & HPP" };

export default async function ResepPage() {
  const { supabase } = await requireRole("manajer");
  const { menus, costs } = await getRecipeData(supabase);
  const main = menus.filter((m) => !m.is_sub_resep);
  const subs = menus.filter((m) => m.is_sub_resep);

  return (
    <>
      <PageHeader title="Resep & HPP"
        lead="HPP dihitung dari resep dan harga rata-rata tertimbang bahan. Hanya manajer yang bisa melihat halaman ini." />

      <div className="ar-table-wrap">
        <table className="ar-table">
          <thead><tr><th>Menu</th><th className="num">HPP</th><th className="num">Harga jual</th><th className="num">Untung kotor</th><th className="num">Food cost</th></tr></thead>
          <tbody>
            {main.length === 0 && <tr><td colSpan={5} className="ar-muted py-6 text-center">Belum ada menu.</td></tr>}
            {main.map((m) => {
              const c = costs.get(m.id);
              const hpp = c?.perUnit ?? 0;
              const fc = m.harga_jual ? hpp / m.harga_jual : null;
              return (
                <tr key={m.id}>
                  <td>
                    <Link href={`/resep/${m.id}`} className="lv-link font-medium">{m.nama}</Link>
                    {c && c.missing.length > 0 && <span className="ar-badge ml-2" data-tone="warn">Ada bahan tanpa harga</span>}
                  </td>
                  <td className="num">{rp(hpp)}</td>
                  <td className="num">{m.harga_jual ? rp(m.harga_jual) : "–"}</td>
                  <td className="num">{m.harga_jual ? rp(m.harga_jual - hpp) : "–"}</td>
                  <td className="num">{fc === null ? "–" : <span className={fc > 0.4 ? "font-semibold text-loss" : ""}>{pct(fc, 1)}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ar-muted mt-2 text-[13px]">Food cost di atas 40% ditandai.</p>

      <h2 className="ar-h2 mt-8 mb-3">Sub-resep (bumbu racikan)</h2>
      <div className="ar-table-wrap">
        <table className="ar-table">
          <thead><tr><th>Sub-resep</th><th className="num">Hasil</th><th className="num">Biaya total</th><th className="num">Biaya per satuan</th></tr></thead>
          <tbody>
            {subs.length === 0 && <tr><td colSpan={4} className="ar-muted py-6 text-center">Belum ada sub-resep.</td></tr>}
            {subs.map((m) => {
              const c = costs.get(m.id);
              return (
                <tr key={m.id}>
                  <td><Link href={`/resep/${m.id}`} className="lv-link font-medium">{m.nama}</Link></td>
                  <td className="num">{m.hasil_qty.toLocaleString("id-ID")} {m.hasil_satuan}</td>
                  <td className="num">{rp(c?.total ?? 0)}</td>
                  <td className="num">{(c?.perUnit ?? 0).toLocaleString("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 2 })}/{m.hasil_satuan}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="ar-card mt-8 max-w-[640px]" aria-labelledby="baru-h">
        <h2 id="baru-h" className="ar-h2 mb-4">Tambah menu atau sub-resep</h2>
        <ActionForm action={createMenu} submitLabel="Buat lalu isi resep">
          <label className="ar-field">Nama
            <input className="ar-input" name="nama" required placeholder="Mis. Nasi ayam geprek" />
          </label>
          <label className="ar-field">Harga jual (Rp, untuk menu)
            <input className="ar-input" name="harga_jual" type="number" min="0" step="any" inputMode="decimal" />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-[14px]">
            <input type="checkbox" name="is_sub_resep" value="1" className="size-4" /> Ini sub-resep (bumbu racikan, saus, kaldu)
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="ar-field">Hasil sub-resep
              <input className="ar-input" name="hasil_qty" type="number" min="0" step="any" placeholder="1000" />
            </label>
            <label className="ar-field">Satuan hasil
              <input className="ar-input" name="hasil_satuan" placeholder="gram" />
            </label>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
