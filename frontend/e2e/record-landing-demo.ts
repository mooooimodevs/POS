/*
  Records the landing demo loop from Mode Demo with Playwright recordVideo.
  Golden path (PRD §3.4 steps 2-5, as built in /demo):
    Ringkasan (Peta Kebocoran) -> Radar Shift -> Untung Riil -> Cek Promo -> Papan Basi
  Writes e2e/.recordings/raw.webm and e2e/.recordings/marks.json (chapter
  start times in seconds from the start of the raw recording).
  Then run: node scripts/encode-demo.mjs
  Usage: node e2e/record-landing-demo.ts [baseUrl]
*/
import { chromium, type Page } from "@playwright/test";
import { mkdirSync, renameSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3100";
const DIR = join(import.meta.dirname, ".recordings");
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });

const SIZE = { width: 1280, height: 800 };
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: SIZE,
  deviceScaleFactor: 1,
  recordVideo: { dir: DIR, size: SIZE },
  reducedMotion: "no-preference",
});

// A visible pointer so viewers can follow clicks in a silent loop.
await context.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.setAttribute("aria-hidden", "true");
    dot.style.cssText =
      "position:fixed;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;" +
      "background:rgba(230,234,242,.9);box-shadow:0 0 0 4px rgba(34,211,238,.25);z-index:99999;pointer-events:none;" +
      "transition:transform .45s cubic-bezier(.2,.7,.1,1);transform:translate(-40px,-40px)";
    document.body.appendChild(dot);
    addEventListener("mousemove", (e) => (dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true);
    addEventListener("mousedown", () => (dot.style.scale = "0.75"), true);
    addEventListener("mouseup", () => (dot.style.scale = "1"), true);
  });
});

const page = await context.newPage();
const t0 = Date.now();
const marks: Record<string, number> = {};
const mark = (id: string) => (marks[id] = (Date.now() - t0) / 1000);

async function glide(p: Page, selector: string) {
  const box = await p.locator(selector).first().boundingBox();
  if (!box) throw new Error(`not found: ${selector}`);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await p.waitForTimeout(280);
}

async function openTab(label: string, id: string) {
  await glide(page, `nav[aria-label="Halaman Mode Demo"] a:has-text("${label}")`);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForURL(`**/demo${id === "ringkasan" ? "" : "/" + id}`);
  await page.evaluate(() => document.fonts.ready);
  mark(id);
}

await page.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.mouse.move(900, 420);
mark("ringkasan");
await page.waitForTimeout(500);
// Ringkasan: pick two leaks to show the action panel change.
await glide(page, 'button[aria-pressed]:has-text("Komisi aplikasi")');
await page.mouse.down();
await page.mouse.up();
await page.waitForTimeout(1100);
await glide(page, 'button[aria-pressed]:has-text("Bahan basi")');
await page.mouse.down();
await page.mouse.up();
await page.waitForTimeout(800);

await openTab("Radar Shift", "radar-shift");
await page.waitForTimeout(300);
await glide(page, "td:has-text('−112')");
await page.waitForTimeout(1500);

await openTab("Untung Riil", "untung-riil");
await page.waitForTimeout(300);
await glide(page, "li:has-text('Aplikasi pesan-antar')");
await page.waitForTimeout(1500);

await openTab("Cek Promo", "cek-promo");
await page.waitForTimeout(300);
await glide(page, "li:has-text('Beli 2 gratis 1')");
await page.waitForTimeout(1500);

await openTab("Papan Basi", "papan-basi");
await page.waitForTimeout(300);
await glide(page, "tr:has-text('Nasi ayam bakar')");
await page.waitForTimeout(1900);
mark("end");

const video = page.video();
await context.close();
await browser.close();
const raw = await video!.path();
renameSync(raw, join(DIR, "raw.webm"));
writeFileSync(join(DIR, "marks.json"), JSON.stringify(marks, null, 2));
console.log(marks);
