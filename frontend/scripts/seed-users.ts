/*
  Buat tiga akun demo (manajer, gudang, purchasing) di project Supabase.

  NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... DEMO_PASSWORD=... pnpm --filter frontend seed:users

  Tanpa DEMO_PASSWORD, kata sandi acak dibuat dan dicetak sekali.
*/
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const domain = process.env.DEMO_EMAIL_DOMAIN ?? "takar-demo.test";
if (!url || !key) {
  console.error("Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const password = process.env.DEMO_PASSWORD ?? randomBytes(9).toString("base64url");
const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
  // supabase-js default fetch fails on some local Node builds; the global one works.
  global: { fetch: (...args) => fetch(...args) },
});

const accounts = [
  { role: "manajer", nama: "Manajer Demo" },
  { role: "gudang", nama: "Gudang Demo" },
  { role: "purchasing", nama: "Purchasing Demo" },
] as const;

for (const a of accounts) {
  const email = `${a.role}@${domain}`;
  const { error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { role: a.role }, user_metadata: { nama: a.nama },
  });
  console.log(error ? `  ${email}: ${error.message}` : `  ${email}: dibuat`);
}
console.log(process.env.DEMO_PASSWORD
  ? "\nKata sandi: nilai DEMO_PASSWORD (tidak dicetak)."
  : `\nKata sandi acak untuk semua akun: ${password}`);
