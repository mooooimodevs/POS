import type { Metadata } from "next";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { createSupplier } from "./actions";

export const metadata: Metadata = { title: "Supplier" };

export default async function SupplierPage() {
  const { supabase } = await requireRole("manajer", "purchasing");
  const { data } = await supabase.from("suppliers").select("id, nama, kontak").order("nama");
  const rows = data ?? [];
  return (
    <>
      <PageHeader title="Supplier" />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="ar-table-wrap self-start">
          <table className="ar-table">
            <thead><tr><th>Nama</th><th>Kontak</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={2} className="ar-muted py-6 text-center">Belum ada supplier.</td></tr>}
              {rows.map((s) => <tr key={s.id}><td className="font-medium">{s.nama}</td><td>{s.kontak ?? "–"}</td></tr>)}
            </tbody>
          </table>
        </div>
        <section className="ar-card" aria-labelledby="s-new">
          <h2 id="s-new" className="ar-h2 mb-4">Tambah supplier</h2>
          <ActionForm action={createSupplier} submitLabel="Tambah" resetOnOk>
            <label className="ar-field">Nama<input className="ar-input" name="nama" required /></label>
            <label className="ar-field">Kontak<input className="ar-input" name="kontak" placeholder="No. HP atau email" /></label>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
