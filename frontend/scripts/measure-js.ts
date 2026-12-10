/*
  Measures JavaScript the landing actually downloads, gzip-compressed, split
  into React (react + react-dom + scheduler), Next.js runtime, and the rest.
  Two snapshots: at load, and after scrolling the page so lazily hydrated
  sections fetch their chunks.
  Usage: node scripts/measure-js.ts [baseUrl]
*/
import { chromium } from "@playwright/test";
import { gzipSync } from "node:zlib";

const BASE = process.argv[2] ?? "http://localhost:3200";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => localStorage.setItem("arus.landing.motionPaused", "1"));

type Entry = { url: string; raw: number; gz: number; kind: "react" | "next" | "app"; phase: "load" | "after" };
const entries: Entry[] = [];
let phase: Entry["phase"] = "load";

page.on("response", async (res) => {
  const url = res.url();
  if (!url.endsWith(".js") && !url.includes(".js?")) return;
  const body = await res.body().catch(() => null);
  if (!body) return;
  const text = body.toString("utf8");
  // Classify by content. The React DOM chunk is the one that defines the
  // scheduler (many unstable_scheduleCallback references); Next runtime chunks
  // carry router / flight markers. Everything else is landing code.
  let kind: Entry["kind"] = "app";
  const sched = (text.match(/unstable_scheduleCallback/g) ?? []).length;
  if (sched >= 3 && /hydrateRoot/.test(text)) kind = "react";
  else if (/__next_f|NEXT_|turbopack|prefetch/.test(text) && !/landing-v3|Hitung perkiraan/.test(text)) kind = "next";
  entries.push({ url: url.replace(BASE, ""), raw: body.length, gz: gzipSync(body, { level: 9 }).length, kind, phase });
});

await page.goto(BASE, { waitUntil: "load" });
await page.waitForTimeout(500);
phase = "after";
const h = await page.evaluate(() => document.documentElement.scrollHeight);
for (let y = 0; y < h; y += 700) {
  await page.evaluate((yy) => window.scrollTo(0, yy), y);
  await page.waitForTimeout(150);
}
await page.waitForTimeout(800);
await browser.close();

const kb = (n: number) => (n / 1024).toFixed(1);
const sum = (f: (e: Entry) => boolean) => entries.filter(f).reduce((s, e) => s + e.gz, 0);
for (const e of entries.sort((a, b) => b.gz - a.gz)) {
  console.log(`${e.phase.padEnd(5)} ${e.kind.padEnd(5)} ${kb(e.gz).padStart(6)} KB gz  ${kb(e.raw).padStart(7)} KB raw  ${e.url.slice(0, 70)}`);
}
const atLoad = (k: Entry["kind"]) => sum((e) => e.phase === "load" && e.kind === k);
const total = (k: Entry["kind"]) => sum((e) => e.kind === k);
console.log("\n               at load    after scroll");
for (const k of ["react", "next", "app"] as const) console.log(`${k.padEnd(14)} ${kb(atLoad(k)).padStart(7)} KB  ${kb(total(k)).padStart(9)} KB`);
console.log(`non-React      ${kb(atLoad("next") + atLoad("app")).padStart(7)} KB  ${kb(total("next") + total("app")).padStart(9)} KB   (budget 150 KB)`);
