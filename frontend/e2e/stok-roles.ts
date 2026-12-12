/*
  End-to-end check of Arus Stok per role against a running app and its Supabase project.
  Reads the demo password from DEMO_PASSWORD so it never appears in logs.

  node --env-file=.env.local --import tsx e2e/stok-roles.ts [baseUrl]

  Creates one purchase request (cabai 2 kg), runs it through purchasing and receipt.
  Screenshots go to qa/stok-*.png (git-ignored).
*/
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type Page } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:3123";
const PASSWORD = process.env.DEMO_PASSWORD;
const DOMAIN = process.env.DEMO_EMAIL_DOMAIN ?? "arus-demo.test";
const CABAI = "10000000-0000-0000-0000-000000000008";
if (!PASSWORD) throw new Error("DEMO_PASSWORD kosong");
mkdirSync("qa", { recursive: true });

let failed = 0;
const check = (name: string, ok: boolean, note = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? `  (${note})` : ""}`);
};

async function session(browser: Browser, role: "manajer" | "gudang" | "purchasing") {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${BASE}/masuk`);
  await page.getByLabel("Email").fill(`${role}@${DOMAIN}`);
  await page.getByLabel("Kata sandi").fill(PASSWORD!);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/masuk"), { timeout: 20_000 });
  return { ctx, page, errors };
}

/** "4,9 kg" / "900 gram" -> grams */
function grams(text: string) {
  const m = text.trim().match(/^(−?[\d.,]+)\s*(kg|gram|L|ml)/);
  if (!m) return NaN;
  const n = Number(m[1]!.replace(/\./g, "").replace(",", ".").replace("−", "-"));
  return m[2] === "kg" || m[2] === "L" ? n * 1000 : n;
}

async function onHand(page: Page) {
  await page.goto(`${BASE}/stok/${CABAI}`);
  const t = await page.locator(".ar-card", { hasText: "Di gudang" }).first().locator(".ar-stat").innerText();
  return grams(t);
}

async function statusOk(page: Page, text: string | RegExp) {
  const s = page.getByRole("status").filter({ hasText: text });
  // Not getByRole("alert"): Next's route announcer also has role=alert.
  const e = page.locator('.ar-alert[data-tone="error"]');
  await Promise.race([s.first().waitFor({ timeout: 15_000 }), e.first().waitFor({ timeout: 15_000 })]).catch(() => {});
  if (await e.count()) return `error: ${await e.first().innerText()}`;
  return (await s.count()) ? "ok" : "timeout";
}

const browser = await chromium.launch();

/* ---------- Gudang: no prices, no recipes, creates a request ---------- */
const g = await session(browser, "gudang");
check("gudang: login mendarat di /stok", new URL(g.page.url()).pathname === "/stok", g.page.url());
check("gudang: kolom harga tidak ada di /stok", (await g.page.getByRole("columnheader", { name: /Harga/ }).count()) === 0);
check("gudang: tidak ada 'Rp' di HTML /stok", !(await g.page.content()).includes("Rp"));
check("gudang: menu Resep tidak tampil", (await g.page.getByRole("link", { name: "Resep & HPP" }).count()) === 0);
await g.page.screenshot({ path: "qa/stok-gudang.png", fullPage: true });
await g.page.goto(`${BASE}/resep`);
check("gudang: /resep dialihkan", new URL(g.page.url()).pathname !== "/resep", g.page.url());
await g.page.goto(`${BASE}/supplier`);
check("gudang: /supplier dialihkan", new URL(g.page.url()).pathname !== "/supplier", g.page.url());

const before = await onHand(g.page);
check("gudang: stok cabai terbaca", Number.isFinite(before), String(before));

await g.page.goto(`${BASE}/permintaan/baru?item=${CABAI}`);
await g.page.getByLabel("Jumlah").first().fill("2");
await g.page.getByLabel("Satuan").first().selectOption("kg");
await g.page.getByRole("button", { name: "Ajukan ke purchasing" }).click();
await g.page.waitForURL(/\/permintaan\/[0-9a-f-]{36}$/, { timeout: 20_000 }).catch(() => {});
const prUrl = g.page.url();
check("gudang: permintaan dibuat", /\/permintaan\/[0-9a-f-]{36}$/.test(prUrl), prUrl);
check("gudang: tidak ada 'Rp' di detail permintaan", !(await g.page.content()).includes("Rp"));

/* ---------- Purchasing: prices yes, recipes no, processes the order ---------- */
const p = await session(browser, "purchasing");
check("purchasing: login mendarat di /dasbor", new URL(p.page.url()).pathname === "/dasbor", p.page.url());
await p.page.screenshot({ path: "qa/stok-purchasing-dasbor.png", fullPage: true });
check("purchasing: menu Resep tidak tampil", (await p.page.getByRole("link", { name: "Resep & HPP" }).count()) === 0);
await p.page.goto(`${BASE}/resep`);
check("purchasing: /resep dialihkan", new URL(p.page.url()).pathname !== "/resep", p.page.url());
await p.page.goto(`${BASE}/stok`);
check("purchasing: kolom harga tampil di /stok", (await p.page.getByRole("columnheader", { name: "Harga rata-rata" }).count()) === 1);

await p.page.goto(prUrl);
await p.page.getByLabel("Supplier").selectOption({ index: 3 });
await p.page.getByLabel(/Harga per kg/).fill("60000");
await p.page.getByRole("button", { name: "Simpan pesanan" }).click();
check("purchasing: simpan pesanan + harga", (await statusOk(p.page, "Pesanan disimpan")) === "ok");
await p.page.reload();
await p.page.getByRole("button", { name: "Tandai sudah dipesan ke supplier" }).click();
check("purchasing: tandai dipesan", (await statusOk(p.page, "sudah dipesan")) === "ok");
await p.page.reload();
await p.page.getByLabel("No. surat jalan / resi").fill("SJ-E2E");
await p.page.getByRole("button", { name: "Tandai dikirim supplier" }).click();
check("purchasing: tandai dikirim", (await statusOk(p.page, "Ditandai dikirim")) === "ok");
await p.page.reload();
check("purchasing: subtotal Rp120.000 tampil", (await p.page.content()).includes("Rp120.000"));
await p.page.screenshot({ path: "qa/stok-purchasing-pr.png", fullPage: true });

/* ---------- Gudang: receive ---------- */
await g.page.goto(prUrl);
await g.page.getByRole("button", { name: "Simpan penerimaan" }).click();
check("gudang: terima barang", (await statusOk(g.page, /Permintaan selesai/)) === "ok");
const after = await onHand(g.page);
check("gudang: stok cabai bertambah 2 kg", Math.abs(after - before - 2000) < 1, `${before} -> ${after}`);
await g.page.screenshot({ path: "qa/stok-gudang-detail.png", fullPage: true });

/* ---------- Manajer: everything ---------- */
const m = await session(browser, "manajer");
check("manajer: login mendarat di /dasbor", new URL(m.page.url()).pathname === "/dasbor", m.page.url());
await m.page.goto(`${BASE}/resep`);
check("manajer: tabel HPP tampil", (await m.page.getByRole("columnheader", { name: "HPP" }).count()) === 1);
await m.page.screenshot({ path: "qa/stok-manajer-resep.png", fullPage: true });
await m.page.getByRole("link", { name: "Nasi ayam bakar" }).click();
await m.page.waitForURL(/\/resep\/.+/);
check("manajer: detail resep + HPP per porsi", (await m.page.getByText("HPP per porsi").count()) === 1);
await m.page.screenshot({ path: "qa/stok-manajer-resep-detail.png", fullPage: true });
await m.page.goto(`${BASE}/pengguna`);
check("manajer: 3 akun tampil", (await m.page.getByText(/@arus-demo\.test/).count()) >= 3);
for (const path of ["/bahan", "/supplier", "/permintaan", "/stok"]) {
  const r = await m.page.goto(`${BASE}${path}`);
  check(`manajer: ${path} terbuka`, r?.status() === 200 && new URL(m.page.url()).pathname === path, `${r?.status()} ${m.page.url()}`);
}

/* ---------- Mobile width for gudang ---------- */
await g.page.setViewportSize({ width: 390, height: 844 });
await g.page.goto(`${BASE}/stok`);
const overflow = await g.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("gudang 390px: tidak ada scroll horizontal halaman", overflow <= 1, `${overflow}px`);
await g.page.screenshot({ path: "qa/stok-gudang-mobile.png", fullPage: true });

for (const [name, s] of [["gudang", g], ["purchasing", p], ["manajer", m]] as const) {
  const errs = s.errors.filter((e) => !/favicon|Download the React DevTools/.test(e));
  check(`${name}: tanpa error di console`, errs.length === 0, errs.slice(0, 2).join(" | "));
}

await browser.close();
console.log(`\n${failed ? `${failed} gagal` : "semua lulus"}`);
process.exit(failed ? 1 : 0);
