/*
  Full-page QA screenshots at the required widths, plus console errors and a
  horizontal-overflow check. Output goes to qa/ (gitignored).
  Usage: node scripts/qa-screens.ts [baseUrl] [path] [widths...]
*/
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const BASE = process.argv[2] ?? "http://localhost:3100";
const PATH = process.argv[3] ?? "/";
const WIDTHS = process.argv.slice(4).map(Number).filter(Boolean);
const widths = WIDTHS.length ? WIDTHS : [390, 1440];
mkdirSync("qa", { recursive: true });

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const w of widths) {
  const page = await browser.newPage({ viewport: { width: w, height: w < 768 ? 844 : 900 }, deviceScaleFactor: 1 });
  // Software WebGL is too slow to animate; hold the shader on one frame.
  await page.addInitScript(() => localStorage.setItem("tambal.landing.motionPaused", "1"));
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text().slice(0, 160)}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(BASE + PATH, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  // Walk down the page so scroll-driven and in-view states settle.
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 600) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad: string[] = [];
    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && getComputedStyle(el).position !== "fixed") {
        let p: Element | null = el.parentElement;
        let clipped = false;
        while (p) {
          const ox = getComputedStyle(p).overflowX;
          if (ox === "hidden" || ox === "clip" || ox === "auto" || ox === "scroll") {
            clipped = true;
            break;
          }
          p = p.parentElement;
        }
        if (!clipped) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)}`);
      }
    });
    return { scrollW: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 8) };
  });
  const name = `qa/${PATH === "/" ? "home" : PATH.replace(/\//g, "_")}-${w}.png`;
  // Viewport-by-viewport capture, stitched. A single fullPage shot resizes the
  // viewport to the page height, which makes software WebGL time out.
  const vh = page.viewportSize()!.height;
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const parts: { input: Buffer; top: number; left: number }[] = [];
  for (let y = 0; y < total; y += vh) {
    const top = Math.min(y, total - vh);
    await page.evaluate((yy) => window.scrollTo(0, yy), top);
    await page.waitForTimeout(350);
    parts.push({ input: await page.screenshot({ timeout: 60_000 }), top, left: 0 });
  }
  await sharp({ create: { width: w, height: total, channels: 3, background: "#070b14" } }).composite(parts).png().toFile(name);
  console.log(JSON.stringify({ w, file: name, overflow, errors: [...new Set(errors)].slice(0, 10) }, null, 1));
  await page.close();
}
await browser.close();
