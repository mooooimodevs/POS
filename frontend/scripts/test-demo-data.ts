/*
  Runs supabase/demo-data.sql on a local PGlite copy of the schema and checks
  that each demo role lands on the intended work. Run twice to prove it resets.

  pnpm --filter frontend test:demo
*/
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(import.meta.dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const db = new PGlite();
let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}`, ok ? "" : JSON.stringify(detail));
};

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb not null default '{}',
    raw_user_meta_data jsonb not null default '{}', created_at timestamptz not null default now());
  create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid, identity_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
`);
for (const f of ["supabase/migrations/20261212000000_arus_stok.sql", "supabase/migrations/20261212010000_api_grants.sql",
  "supabase/migrations/20261212020000_profile_sync.sql", "supabase/seed.sql", "supabase/migrations/20261214000000_demo_names.sql"]) {
  await db.exec(read(f));
}
await db.exec(`insert into auth.users (id, email, raw_app_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'manajer@arus-demo.test', '{"role":"manajer"}'),
  ('a0000000-0000-0000-0000-000000000002', 'gudang@arus-demo.test', '{"role":"gudang"}'),
  ('a0000000-0000-0000-0000-000000000003', 'purchasing@arus-demo.test', '{"role":"purchasing"}');`);

const demo = read("supabase/demo-data.sql");
for (const run of [1, 2]) {
  await db.exec(demo);
  console.log(`Jalan ke-${run}`);
  const q = async <T,>(sql: string) => (await db.query<T>(sql)).rows;
  const pos = await q<{ nama: string; di_gudang: string; dalam_proses: string; dalam_pengiriman: string; stok_minimum: string }>(
    "select nama, di_gudang, dalam_proses, dalam_pengiriman, stok_minimum from stock_positions order by nama");
  const n = (v: string) => Number(v);
  const perlu = pos.filter((p) => n(p.di_gudang) + n(p.dalam_proses) + n(p.dalam_pengiriman) < n(p.stok_minimum)).map((p) => p.nama).sort();
  check("gudang: tepat tahu dan teh perlu diajukan", JSON.stringify(perlu) === JSON.stringify(["Tahu putih", "Teh tubruk"]), perlu);
  check("tidak ada stok negatif", pos.every((p) => n(p.di_gudang) >= 0), pos.filter((p) => n(p.di_gudang) < 0));
  const get = (name: string) => pos.find((p) => p.nama === name)!;
  check("ayam di gudang 8,5 kg, 15 kg dalam proses", n(get("Ayam potong").di_gudang) === 8500 && n(get("Ayam potong").dalam_proses) === 15000, get("Ayam potong"));
  check("beras 50 kg dalam pengiriman", n(get("Beras").dalam_pengiriman) === 50000, get("Beras"));
  check("gula pasir sisa 10 kg dalam pengiriman", n(get("Gula pasir").dalam_pengiriman) === 10000 && n(get("Gula pasir").di_gudang) === 9000, get("Gula pasir"));
  check("garam 3 kg setelah opname", n(get("Garam").di_gudang) === 3000, get("Garam"));
  const st = Object.fromEntries((await q<{ status: string; n: number }>("select status, count(*)::int n from purchase_requests group by status")).map((r) => [r.status, r.n]));
  check("status permintaan sesuai", JSON.stringify(st) === JSON.stringify({ ...st, diajukan: 2, diproses: 1, dipesan: 1, dikirim: 1, sebagian: 1, selesai: 4, dibatalkan: 1 }), st);
  const late = await q<{ nomor: string }>("select nomor from purchase_requests where status = 'diajukan' and tgl_butuh < current_date");
  check("satu permintaan lewat tanggal butuh", late.length === 1, late);
  const first = await q<{ nomor: string }>("select min(nomor) nomor from purchase_requests");
  check("nomor dimulai dari PR-00001", first[0]?.nomor === "PR-00001", first);
  const names = await q<{ nama: string }>("select nama from profiles order by nama");
  check("nama akun demo", names.map((r) => r.nama).join(",") === "Dimas Pratama,Rina Wulandari,Sari Hartono", names);
  const emails = await q<{ email: string }>("select email from auth.users order by email");
  check("email demo pindah ke takar-demo.test", emails.every((e) => e.email.endsWith("@takar-demo.test")), emails);
  const contoh = await q<{ nama: string }>("select nama from suppliers where nama ilike '%contoh%'");
  check("tidak ada supplier berlabel contoh", contoh.length === 0, contoh);
}
console.log(failed ? `${failed} gagal` : "semua lulus");
process.exit(failed ? 1 : 0);
