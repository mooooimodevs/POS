/*
  Tes skema Supabase di Postgres lokal (PGlite), tanpa akun Supabase.
  Memeriksa hak akses per role (prd.md bagian 4) dan alur permintaan pembelian.

  pnpm --filter frontend test:db
*/
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(import.meta.dirname, "../..");
const migration = readFileSync(resolve(root, "supabase/migrations/20261212000000_arus_stok.sql"), "utf8");
const seed = readFileSync(resolve(root, "supabase/seed.sql"), "utf8");

// Potongan minimal dari skema auth Supabase.
const authStub = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_app_meta_data jsonb not null default '{}',
    raw_user_meta_data jsonb not null default '{}'
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`;

// Same grants as production: the migration, not a test-only blanket grant.
const grants = readFileSync(resolve(root, "supabase/migrations/20261212010000_api_grants.sql"), "utf8");
const profileSync = readFileSync(resolve(root, "supabase/migrations/20261212020000_profile_sync.sql"), "utf8");

const USERS = {
  manajer: "a0000000-0000-0000-0000-000000000001",
  gudang: "a0000000-0000-0000-0000-000000000002",
  purchasing: "a0000000-0000-0000-0000-000000000003",
  liar: "a0000000-0000-0000-0000-000000000004",
} as const;

const db = new PGlite();
let failed = 0;
let passed = 0;

function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}`, detail ?? "");
  }
}

async function as<T>(who: keyof typeof USERS | "anon", fn: () => Promise<T>): Promise<T> {
  if (who === "anon") {
    await db.exec(`reset role; set request.jwt.claim.sub = ''; set role anon;`);
  } else {
    await db.exec(`reset role; set request.jwt.claim.sub = '${USERS[who]}'; set role authenticated;`);
  }
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; set request.jwt.claim.sub = '';`);
  }
}

async function count(sql: string) {
  const r = await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) t`);
  return r.rows[0]!.n;
}

async function fails(sql: string, params: unknown[] = []) {
  try {
    await db.query(sql, params);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

async function onHand(itemId: string) {
  const r = await db.query<{ q: string }>(`select coalesce(sum(qty),0)::text as q from stock_movements where item_id = $1`, [itemId]);
  return Number(r.rows[0]!.q);
}

async function main() {
  await db.exec(authStub);
  await db.exec(migration);
  await db.exec(grants);
  await db.exec(profileSync);
  await db.exec(seed);
  await db.exec(`
    insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
      ('${USERS.manajer}', 'manajer@contoh.test', '{"role":"manajer"}', '{"nama":"Manajer"}'),
      ('${USERS.gudang}', 'gudang@contoh.test', '{"role":"gudang"}', '{"nama":"Gudang"}'),
      ('${USERS.purchasing}', 'purchasing@contoh.test', '{"provider":"email"}', '{"nama":"Purchasing"}'),
      ('${USERS.liar}', 'daftar.sendiri@contoh.test', '{}', '{"nama":"Daftar sendiri", "role":"manajer"}');
  `);

  // Supabase Auth writes custom app_metadata after the insert; the update trigger must catch it.
  await db.exec(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"purchasing"}' where id = '${USERS.purchasing}'`);

  console.log("Profil");
  check("role yang ditulis setelah insert tetap membuat profil",
    (await count(`select 1 from profiles where id = '${USERS.purchasing}' and role = 'purchasing'`)) === 1);
  check("pendaftaran tanpa app_metadata tidak dapat profil (role di user_metadata diabaikan)",
    (await count(`select 1 from profiles where id = '${USERS.liar}'`)) === 0);

  console.log("Akses baca per role");
  for (const role of ["manajer", "gudang", "purchasing"] as const) {
    await as(role, async () => {
      const items = await count("select * from items");
      const positions = await count("select * from stock_positions");
      const costs = await count("select * from item_costs");
      const prices = await count("select * from purchase_prices");
      const menus = await count("select * from menu_items");
      const recipes = await count("select * from recipe_lines");
      const suppliers = await count("select * from suppliers");
      const audit = await count("select * from audit_log");
      check(`${role}: lihat bahan dan posisi stok`, items === 15 && positions === 15, { items, positions });
      const seesPrices = role !== "gudang";
      check(`${role}: harga bahan ${seesPrices ? "terlihat" : "tersembunyi"}`,
        seesPrices ? costs === 15 && prices === 3 : costs === 0 && prices === 0, { costs, prices });
      const seesRecipes = role === "manajer";
      check(`${role}: resep dan menu ${seesRecipes ? "terlihat" : "tersembunyi"}`,
        seesRecipes ? menus === 5 && recipes > 0 : menus === 0 && recipes === 0, { menus, recipes });
      check(`${role}: supplier ${seesPrices ? "terlihat" : "tersembunyi"}`, seesPrices ? suppliers === 3 : suppliers === 0, suppliers);
      check(`${role}: log audit ${seesRecipes ? "terlihat" : "tersembunyi"}`, seesRecipes ? audit > 0 : audit === 0, audit);
    });
  }

  await as("anon", async () => {
    check("anon: tidak bisa membaca tabel", (await fails("select * from items")) !== null && (await fails("select * from stock_positions")) !== null);
    check("anon: tidak bisa memanggil RPC", (await fails(`select create_purchase_request(null, null, '[]')`)) !== null);
  });
  await as("liar", async () => {
    check("akun tanpa profil: tidak melihat apa pun", (await count("select * from items")) === 0);
  });

  console.log("Penulisan langsung ditolak");
  await as("gudang", async () => {
    await db.query(`update item_costs set harga_rata = 1`);
    await db.query(`update items set stok_minimum = 0`);
    await db.query(`update purchase_requests set status = 'selesai'`);
    await db.query(`delete from stock_movements`);
    check("gudang: tidak bisa insert mutasi stok langsung",
      (await fails(`insert into stock_movements (item_id, qty, tipe) values ('10000000-0000-0000-0000-000000000001', 1, 'terima')`)) !== null);
    check("gudang: tidak bisa insert harga", (await fails(`insert into purchase_prices (line_id, harga_per_satuan) values ('40000000-0000-0000-0000-000000000004', 1)`)) !== null);
  });
  await as("purchasing", async () => {
    await db.query(`update menu_items set harga_jual = 1`);
    check("purchasing: tidak bisa insert resep",
      (await fails(`insert into recipe_lines (menu_id, item_id, qty) values ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 1)`)) !== null);
  });
  const r = await db.query<{ min: string; st: string; jual: string; n: number }>(`
    select (select stok_minimum::text from items where sku = 'BB-BERAS') as min,
           (select status::text from purchase_requests where id = '30000000-0000-0000-0000-000000000003') as st,
           (select harga_jual::text from menu_items where id = '50000000-0000-0000-0000-000000000002') as jual,
           (select count(*)::int from stock_movements) as n`);
  check("update/delete tanpa hak tidak mengubah data",
    r.rows[0]!.min === "50000.000" && r.rows[0]!.st === "diajukan" && r.rows[0]!.jual === "28000.00" && r.rows[0]!.n === 15, r.rows[0]!);

  console.log("Alur permintaan pembelian");
  const CABAI = "10000000-0000-0000-0000-000000000008";
  let prId = "";
  await as("gudang", async () => {
    const res = await db.query<{ id: string }>(
      `select create_purchase_request(current_date + 2, 'tes', $1::jsonb) as id`,
      [JSON.stringify([{ item_id: CABAI, satuan: "kg", qty: 2 }])],
    );
    prId = res.rows[0]!.id;
    check("gudang: buat permintaan", !!prId);
    check("gudang: satuan tanpa konversi ditolak",
      (await fails(`select create_purchase_request(null, null, $1::jsonb)`, [JSON.stringify([{ item_id: CABAI, satuan: "karung", qty: 1 }])]))?.includes("konversi") === true);
    check("gudang: tidak bisa ubah pesanan", (await fails(`select update_order($1, null, '[]')`, [prId])) !== null);
    check("gudang: tidak bisa memajukan status", (await fails(`select set_pr_status($1, 'diproses')`, [prId])) !== null);
  });
  const pos = await db.query<{ p: string }>(`select dalam_proses::text as p from stock_positions where item_id = $1`, [CABAI]);
  check("permintaan baru masuk 'dalam proses' (3 kg contoh + 2 kg)", Number(pos.rows[0]!.p) === 5000, pos.rows[0]!);

  const lineId = (await db.query<{ id: string }>(`select id from purchase_request_lines where pr_id = $1`, [prId])).rows[0]!.id;
  await as("purchasing", async () => {
    check("purchasing: tidak bisa buat permintaan",
      (await fails(`select create_purchase_request(null, null, $1::jsonb)`, [JSON.stringify([{ item_id: CABAI, qty: 1 }])])) !== null);
    check("purchasing: tandai dipesan tanpa supplier ditolak", (await fails(`select set_pr_status($1, 'dipesan')`, [prId]))?.includes("supplier") === true);
    await db.query(`select set_pr_status($1, 'diproses')`, [prId]);
    await db.query(`select update_order($1, '20000000-0000-0000-0000-000000000003', $2::jsonb)`, [
      prId, JSON.stringify([{ line_id: lineId, qty: 4, harga: 60000 }]),
    ]);
    await db.query(`select set_pr_status($1, 'dipesan')`, [prId]);
    await db.query(`select set_pr_status($1, 'dikirim', current_date + 1, 'SJ-TES')`, [prId]);
    check("purchasing: tidak bisa ubah pesanan setelah dikirim",
      (await fails(`select update_order($1, null, $2::jsonb)`, [prId, JSON.stringify([{ line_id: lineId, qty: 9 }])])) !== null);
    check("purchasing: tidak bisa terima barang", (await fails(`select receive_goods($1, '[]')`, [prId])) !== null);
  });
  const pos2 = await db.query<{ p: string; t: string }>(`select dalam_proses::text p, dalam_pengiriman::text t from stock_positions where item_id = $1`, [CABAI]);
  check("setelah dikirim: 4 kg pindah ke 'dalam pengiriman'", Number(pos2.rows[0]!.t) === 4000 && Number(pos2.rows[0]!.p) === 3000, pos2.rows[0]!);

  const before = await onHand(CABAI);
  await as("gudang", async () => {
    check("gudang: terima melebihi sisa ditolak",
      (await fails(`select receive_goods($1, $2::jsonb)`, [prId, JSON.stringify([{ line_id: lineId, qty: 5 }])])) !== null);
    const s1 = await db.query<{ s: string }>(`select receive_goods($1, $2::jsonb) as s`, [prId, JSON.stringify([{ line_id: lineId, qty: 1.5 }])]);
    check("gudang: terima sebagian -> status sebagian", s1.rows[0]!.s === "sebagian", s1.rows[0]!);
    const s2 = await db.query<{ s: string }>(`select receive_goods($1, $2::jsonb) as s`, [prId, JSON.stringify([{ line_id: lineId, qty: 2.5 }])]);
    check("gudang: terima sisa -> selesai", s2.rows[0]!.s === "selesai", s2.rows[0]!);
  });
  check("stok di gudang bertambah 4 kg", (await onHand(CABAI)) - before === 4000);
  // Sebelum: 900 g @ 55. Masuk 1500 g @ 60, lalu 2500 g @ 60.
  const cost = await db.query<{ h: string }>(`select harga_rata::text h from item_costs where item_id = $1`, [CABAI]);
  const expected = ((900 * 55 + 1500 * 60) / 2400 * 2400 + 2500 * 60) / 4900;
  check("harga rata-rata tertimbang terhitung", Math.abs(Number(cost.rows[0]!.h) - expected) < 0.001, { got: cost.rows[0]!.h, expected });

  console.log("Stok keluar dan opname");
  await as("gudang", async () => {
    check("keluar melebihi stok ditolak",
      (await fails(`select record_stock_out($1, 999, 'kg', 'keluar', null)`, [CABAI]))?.includes("tidak cukup") === true);
    await db.query(`select record_stock_out($1, 1, 'kg', 'rusak', 'busuk')`, [CABAI]);
    const d = await db.query<{ d: string }>(`select stock_opname($1, 3800, 'hitung ulang')::text d`, [CABAI]);
    check("opname mencatat selisih", Number(d.rows[0]!.d) === 3800 - 3900, d.rows[0]!);
  });
  check("stok akhir sesuai opname", (await onHand(CABAI)) === 3800);

  console.log("Batal");
  await as("gudang", async () => {
    const res = await db.query<{ id: string }>(`select create_purchase_request(null, null, $1::jsonb) as id`, [JSON.stringify([{ item_id: CABAI, qty: 10 }])]);
    await db.query(`select set_pr_status($1, 'dibatalkan')`, [res.rows[0]!.id]);
    check("gudang: batalkan permintaan sendiri yang masih diajukan", true);
    check("gudang: tidak bisa batalkan permintaan orang lain",
      (await fails(`select set_pr_status('30000000-0000-0000-0000-000000000003', 'dibatalkan')`)) !== null);
  });

  console.log(`\n${passed} lulus, ${failed} gagal`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
