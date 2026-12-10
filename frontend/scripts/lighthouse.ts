/*
  Lighthouse (mobile preset: Moto G Power emulation, 4x CPU throttle, slow 4G)
  against the production build, driven through Playwright's Chromium.
  Usage: node scripts/lighthouse.ts [url] [outBase]
*/
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const URL_ = args[0] ?? "http://localhost:3200/";
const OUT = args[1] ?? "../docs/qa/lighthouse-mobile";
const PORT = 9333;

const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });
const result = await lighthouse(URL_, { port: PORT, output: ["json", "html"], logLevel: "error" });
await browser.close();
if (!result) throw new Error("no lighthouse result");
const [json, html] = result.report as string[];
writeFileSync(`${OUT}.report.json`, json!);
writeFileSync(`${OUT}.report.html`, html!);

const lhr = result.lhr;
const pct = (k: string) => Math.round((lhr.categories[k]?.score ?? 0) * 100);
const a = (id: string) => lhr.audits[id]?.displayValue ?? "n/a";
console.log({
  performance: pct("performance"),
  accessibility: pct("accessibility"),
  bestPractices: pct("best-practices"),
  seo: pct("seo"),
  LCP: a("largest-contentful-paint"),
  CLS: a("cumulative-layout-shift"),
  TBT: a("total-blocking-time"),
  FCP: a("first-contentful-paint"),
  SI: a("speed-index"),
  lcpElement: (lhr.audits["largest-contentful-paint-element"]?.details as { items?: { items?: { node?: { snippet?: string } }[] }[] } | undefined)?.items?.[0]?.items?.[0]?.node?.snippet?.slice(0, 120),
});
const failing = Object.values(lhr.audits).filter((x) => x.score !== null && x.score < 0.9 && x.scoreDisplayMode === "binary").map((x) => x.id);
console.log("failing binary audits:", failing.join(", ") || "none");
