/*
  Captures landing assets from the running app (default http://localhost:3100):
  - dashboard-ringkasan.avif  1440x900 screenshot of /demo (hero frame)
  - terrain-fallback.avif     still of the live terrain shader
  - orb-fallback.avif         still of the live orb shader
  Usage: node scripts/capture-assets.ts [baseUrl]
*/
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = join(import.meta.dirname, "..", "public", "landing-v3");
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

async function toAvif(png: Buffer, file: string, width?: number, quality = 55) {
  let img = sharp(png);
  if (width) img = img.resize({ width });
  await img.avif({ quality, effort: 6 }).toFile(join(OUT, file));
  console.log("wrote", file);
}

// 1. Dashboard screenshot
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await toAvif(await page.screenshot(), "dashboard-ringkasan.avif", undefined, 62);
  await page.close();
}

// 2. Shader stills: hide everything but the canvas, wait for the fade-in.
async function shaderStill(scrollTo: string | null, viewport: { width: number; height: number }, file: string) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  // Hold the shader on a single frame: a still needs no animation, and
  // software WebGL is too slow to animate during capture.
  await page.addInitScript(() => localStorage.setItem("tambal.landing.motionPaused", "1"));
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (scrollTo) await page.locator(scrollTo).scrollIntoViewIfNeeded();
  const canvas = page.locator("canvas").first();
  await canvas.waitFor({ state: "attached", timeout: 20_000 });
  await page.waitForTimeout(2500);
  // Only the shader may end up in the still: hide every other box.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } canvas { visibility: visible !important; }" });
  await page.waitForTimeout(300);
  const png = await canvas.screenshot({ timeout: 120_000 });
  await toAvif(png, file, undefined, 45);
  await page.close();
}

await shaderStill(null, { width: 1600, height: 1000 }, "terrain-fallback.avif");
await shaderStill("#testimoni", { width: 1440, height: 1000 }, "orb-fallback.avif");

await browser.close();
