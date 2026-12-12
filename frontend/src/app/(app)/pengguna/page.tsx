import type { Metadata } from "next";
import { ActionForm } from "@/components/app/ActionForm";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_LABEL, type Profile, type Role } from "@/lib/types";
import { createUser, updateUser } from "./actions";

export const metadata: Metadata = { title: "Pengguna" };

async function emails() {
  try {
    const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 200 });
    return new Map(data.users.map((u) => [u.id, u.email ?? ""]));
  } catch {
    return null;
  }
}

export default async function PenggunaPage() {
  const { supabase, user } = await requireRole("manajer");
  const [{ data }, emailMap] = await Promise.all([
    supabase.from("profiles").select("id, nama, role, aktif").order("nama"),
    emails(),
  ]);
  const rows = (data ?? []) as Profile[];

  return (
    <>
      <PageHeader title="Pengguna" lead="Akun hanya dibuat di sini. Role menentukan data yang terlihat: gudang tidak melihat harga, gudang dan purchasing tidak melihat resep." />
      {!emailMap && (
        <p className="ar-alert mb-4" data-tone="error">SUPABASE_SERVICE_ROLE_KEY belum diisi, jadi akun baru belum bisa dibuat dari sini.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="ar-table-wrap self-start">
          <table className="ar-table">
            <thead><tr><th>Nama</th><th>Role dan status</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><span className="font-medium">{p.nama}</span>{p.id === user.id && <span className="ar-muted"> (kamu)</span>}<div className="ar-muted text-[13px]">{emailMap?.get(p.id) ?? ""}</div></td>
                  <td>
                    {p.id === user.id ? <span className="ar-badge" data-tone="info">{ROLE_LABEL[p.role]}</span> : (
                      <ActionForm action={updateUser} submitLabel="Simpan" variant="ghost" size="sm" className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={p.id} />
                        <select className="ar-input !min-h-9 !w-auto" name="role" defaultValue={p.role} aria-label={`Role ${p.nama}`}>
                          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                        <select className="ar-input !min-h-9 !w-auto" name="aktif" defaultValue={p.aktif ? "1" : "0"} aria-label={`Status ${p.nama}`}>
                          <option value="1">Aktif</option><option value="0">Nonaktif</option>
                        </select>
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section className="ar-card" aria-labelledby="u-new">
          <h2 id="u-new" className="ar-h2 mb-4">Buat akun</h2>
          <ActionForm action={createUser} submitLabel="Buat akun" resetOnOk>
            <label className="ar-field">Nama<input className="ar-input" name="nama" required /></label>
            <label className="ar-field">Email<input className="ar-input" name="email" type="email" required /></label>
            <label className="ar-field">Role
              <select className="ar-input" name="role" defaultValue="gudang">
                {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </label>
            <label className="ar-field">Kata sandi awal<input className="ar-input" name="password" type="text" minLength={8} required autoComplete="off" /></label>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
