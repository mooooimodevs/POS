/*
  Click-through of every interactive element on the landing and Mode Demo,
  plus the hero flow and motion rules. Prints PASS/FAIL lines.
  Usage: node e2e/landing-check.ts [baseUrl]
*/
import { chromium, type Browser } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:3200";
const results: { name: string; ok: boolean; note: string }[] = [];
const check = (name: string, ok: boolean, note = "") => {
  results.push({ name, ok, note });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? `  (${note})` : ""}`);
};

const PAUSE = () => localStorage.setItem("arus.landing.motionPaused", "1");

async function open(browser: Browser, opts: Parameters<Browser["newContext"]>[0] = {}, init?: () => void) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, errors };
}


const browser = await chromium.launch();

/* ---------- Desktop, default motion ---------- */
{
  const { ctx, page, errors } = await open(browser, {}, PAUSE);
  await page.goto(BASE, { waitUntil: "load" });

  // Nav anchors resolve to real sections
  for (const id of ["fitur", "demo", "harga", "testimoni", "faq"]) {
    check(`nav #${id} target exists`, (await page.locator(`#${id}`).count()) === 1);
  }
  await page.getByRole("link", { name: "Harga" }).first().click();
  // Smooth scroll crosses the pinned demo track, so wait for arrival instead of a fixed delay.
  await page.waitForFunction(() => Math.abs((document.getElementById("harga")?.getBoundingClientRect().top ?? 999) - 64) < 40, null, { timeout: 5000 }).catch(() => undefined);
  const harga = await page.locator("#harga").boundingBox();
  check("nav Harga scrolls to pricing", !!harga && harga.y < 200, `top=${Math.round(harga?.y ?? -1)}`);

  // Nav becomes solid after 24px
  const navBg = await page.locator("header").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  check("nav solid after scroll", navBg !== "rgba(0, 0, 0, 0)", navBg);
  check("menu button hidden on desktop", !(await page.getByRole("button", { name: "Buka menu" }).isVisible()));

  // Pricing toggle
  await page.getByRole("radio", { name: "Tahunan" }).click();
  await page.waitForTimeout(700);
  const usaha = await page.locator("#harga li").filter({ hasText: "Untuk 1 outlet" }).innerText();
  check("pricing toggle yearly shows Rp79.000", usaha.includes("Rp79.000"), usaha.split("\n").slice(0, 4).join(" | "));
  await page.getByRole("radio", { name: "Tahunan" }).press("ArrowLeft");
  await page.waitForTimeout(700);
  check("pricing toggle arrow key back to monthly", (await page.getByRole("radio", { name: "Bulanan" }).getAttribute("aria-checked")) === "true");
  const usaha2 = await page.locator("#harga li").filter({ hasText: "Untuk 1 outlet" }).innerText();
  check("monthly shows Rp99.000", usaha2.includes("Rp99.000"));
  check("Mitra contact disabled with label", await page.getByRole("button", { name: /Hubungi kami/ }).isDisabled());

  // Compare accordion
  const cmp = page.getByRole("button", { name: "Bandingkan semua fitur" });
  await cmp.click();
  check("compare accordion opens", (await cmp.getAttribute("aria-expanded")) === "true");
  check("compare table visible", await page.getByRole("cell", { name: "Ada" }).first().isVisible());

  // FAQ accordion
  const q = page.getByRole("button", { name: "Harus ganti aplikasi kasir?" });
  await q.click();
  await page.waitForTimeout(350);
  check("FAQ opens", (await q.getAttribute("aria-expanded")) === "true" && (await page.getByText("Kasirnya tetap yang lama").isVisible()));
  await q.press("Enter");
  check("FAQ closes with Enter", (await q.getAttribute("aria-expanded")) === "false");

  // Calculator: success, validation, network error
  await page.locator("#kalkulator").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Hitung perkiraan bocor" }).first().click();
  await page.getByText("Perkiraan bocor per bulan").waitFor({ timeout: 5000 });
  const result = await page.locator("#kalkulator [aria-live]").innerText();
  check("calculator returns range", /Rp[\d.]+ – Rp[\d.]+/.test(result), result.split("\n")[1]);
  await page.getByLabel("Omzet per bulan").fill("0");
  await page.getByRole("button", { name: "Hitung perkiraan bocor" }).first().click();
  await page.getByText("Ada angka yang perlu dicek dulu.").waitFor({ timeout: 5000 });
  check("calculator validation message", await page.getByText(/Perlu dicek: Omzet per bulan/).isVisible());
  await page.getByLabel("Omzet per bulan").fill("30000000");
  await page.route("**/api/public/leak-estimate", (r) => r.abort());
  await page.getByRole("button", { name: "Hitung perkiraan bocor" }).first().click();
  await page.getByText(/Gagal menghitung/).waitFor({ timeout: 5000 });
  check("calculator network error state", true);
  await page.getByRole("button", { name: "Ulangi" }).click();
  check("calculator retry resets", await page.getByText("Isi angka perkiraanmu").isVisible());
  await page.unroute("**/api/public/leak-estimate");

  // Testimonials: every card visible without interaction
  await page.locator("#testimoni").scrollIntoViewIfNeeded();
  const cards = page.locator("#testimoni figure");
  const n = await cards.count();
  let allVisible = n > 0;
  for (let k = 0; k < n; k++) allVisible &&= await cards.nth(k).isVisible();
  check("testimonials: all cards visible, no carousel", allVisible && (await page.locator('[aria-roledescription="carousel"]').count()) === 0, `n=${n}`);
  check("placeholder label visible", await page.getByText("Contoh, akan diganti hasil wawancara").first().isVisible());

  // Footer motion toggle
  await page.getByRole("button", { name: "Putar gerak", exact: true }).click();
  check("footer toggles motion", (await page.locator("[data-motion]").getAttribute("data-motion")) === "running");

  // Comparison table: Arus column plus the three tool categories
  const heads = await page.locator("#fitur table thead th").allInnerTexts();
  const rows = await page.locator("#fitur table tbody tr").count();
  check("comparison table: Arus vs 3 tool types", heads.length === 5 && heads[1]?.trim() === "Arus" && rows === 5, `${heads.length} cols, ${rows} rows`);

  // Hero reply bubble carries the sample-data label
  check("hero threat line marks one source", (await page.locator(".lv-flow-threat").count()) >= 1 && (await page.locator(".lv-flow-tile-threat").count()) >= 1);
  const fams = await page.evaluate(() => [getComputedStyle(document.querySelector("h1")!).fontFamily, getComputedStyle(document.querySelector("main p")!).fontFamily]);
  check("fonts: Outfit headings, Plus Jakarta Sans body", /outfit/i.test(fams[0]!) && /jakarta/i.test(fams[1]!), fams.join(" | "));
  check("hero reply labelled data contoh", await page.locator(".lv-flow-bubble").first().getByText("Data contoh").count() > 0);

  // Links to real pages
  for (const [name, path] of [["Masuk", "/masuk"], ["Privasi", "/privasi"]] as const) {
    const href = await page.getByRole("link", { name, exact: true }).first().getAttribute("href");
    const res = await page.request.get(BASE + href);
    check(`link ${name} -> ${path}`, href === path && res.ok(), `${res.status()}`);
  }
  // The calculator tests deliberately trigger one 400 (validation) and one
  // aborted request (network error); everything else must be clean.
  const unexpected = errors.filter((e) => !/status of 400 \(Bad Request\)|net::ERR_FAILED/.test(e));
  check("no unexpected console errors (desktop)", unexpected.length === 0 && errors.length <= 2, unexpected.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ---------- Scroll demo ---------- */
{
  // Motion pause: no pin, all five screens stacked and fully drawn.
  const { ctx, page, errors } = await open(browser, {}, PAUSE);
  await page.goto(BASE, { waitUntil: "load" });
  await page.locator("#demo").scrollIntoViewIfNeeded();
  // Server HTML is the pinned version; the paused client swaps to stacked after hydration.
  await page.waitForFunction(() => !document.querySelector("#demo .sticky"), null, { timeout: 8000 }).catch(() => undefined);
  const tables = await page.locator("#demo table").count();
  const pins = await page.locator("#demo .sticky").count();
  check("paused motion: demo stacked, 5 tables", tables === 5 && pins === 0, `tables=${tables} pins=${pins}`);
  await page.evaluate(() => localStorage.setItem("arus.landing.motionPaused", "0"));
  await ctx.close();

  const r = await open(browser);
  const p = r.page;
  await p.goto(BASE, { waitUntil: "load" });
  const tab = (name: string) => p.locator("#demo").getByRole("button", { name, exact: true });
  await p.locator("#demo").scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  const geo = await p.locator("#demo > div.relative").evaluate((el) => ({ top: el.getBoundingClientRect().top + scrollY, h: (el as HTMLElement).offsetHeight }));
  const vh = await p.evaluate(() => innerHeight);
  // Pinned: the dashboard stays put while the page scrolls through the track.
  const panelY = async () => p.locator("#demo .sticky").evaluate((el) => Math.round(el.getBoundingClientRect().top));
  await p.evaluate((y) => scrollTo(0, y), geo.top + 200);
  await p.waitForTimeout(300);
  const a = await panelY();
  await p.evaluate((y) => scrollTo(0, y), geo.top + geo.h / 2);
  await p.waitForTimeout(300);
  check("dashboard pinned while scrolling", a === (await panelY()) && a === 64, `a=${a}`);
  await p.evaluate((y) => scrollTo(0, y), geo.top + geo.h - vh - 2);
  await p.waitForTimeout(400);
  check("last screen reached at end of track", (await tab("Papan Basi").getAttribute("aria-current")) === "step");
  await tab("Cek Promo").click();
  await p.waitForTimeout(1500);
  check("tab click scrolls to its screen", (await tab("Cek Promo").getAttribute("aria-current")) === "step");
  check("data contoh label visible", await p.locator("#demo").getByText("Data contoh").first().isVisible());
  await p.locator("#demo").getByRole("link", { name: "Lewati demo" }).click();
  await p.waitForTimeout(1200);
  check("skip link leaves the demo", await p.evaluate(() => (document.getElementById("fitur")?.getBoundingClientRect().top ?? 999) < 200));
  check("no console errors (demo)", r.errors.length === 0 && errors.length === 0, [...r.errors, ...errors].slice(0, 2).join(" | "));
  await r.ctx.close();
}

/* ---------- Hero data flow ---------- */
{
  const { ctx, page } = await open(browser);
  await page.goto(BASE, { waitUntil: "load" });
  const chip = await page.waitForSelector('.lv-flow[data-chip="ready"] canvas', { timeout: 15000 }).then(() => true, () => false);
  check("hero 3D chip loads, one canvas", chip && (await page.locator("canvas").count()) === 1);
  const pulse = await page.locator(".lv-flow-pulse").first().evaluate((el) => getComputedStyle(el).animationName);
  check("hero flow pulses animate", pulse === "lv-flow-run", pulse);
  await page.getByRole("button", { name: "Jeda animasi aliran" }).click();
  const paused = await page.locator(".lv-flow-pulse").first().evaluate((el) => getComputedStyle(el).animationName);
  check("hero pause stops the flow", paused === "none", paused);
  await page.evaluate(() => localStorage.setItem("arus.landing.motionPaused", "0"));
  await ctx.close();
}

/* ---------- Mobile 390 ---------- */
{
  const { ctx, page, errors } = await open(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, PAUSE);
  await page.goto(BASE, { waitUntil: "load" });
  const btn = page.getByRole("button", { name: "Buka menu" });
  await btn.click();
  check("mobile menu opens", (await page.getByRole("button", { name: "Tutup menu" }).getAttribute("aria-expanded")) === "true");
  await page.keyboard.press("Escape");
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-controls"));
  check("mobile menu Escape closes + returns focus", (await page.locator("#menu-hp").isHidden()) && focused === "menu-hp");
  await btn.click();
  await page.locator("#menu-hp").getByRole("link", { name: "FAQ" }).click();
  await page.waitForTimeout(600);
  check("mobile menu link navigates + closes", (await page.locator("#menu-hp").isHidden()) && ((await page.locator("#faq").boundingBox())?.y ?? 999) < 200);
  const tl = await page.locator("#testimoni ul").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  check("mobile testimonials stack, no side scroll", tl.sw <= tl.cw, JSON.stringify(tl));
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("a[href], button")]
      .filter((el) => (el as HTMLElement).offsetParent && !el.closest("table") && !el.classList.contains("sr-only-focusable"))
      .map((el) => ({ t: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24), h: el.getBoundingClientRect().height }))
      .filter((x) => x.h > 0 && x.h < 44),
  );
  check("tap targets >= 44px", small.length === 0, JSON.stringify(small.slice(0, 4)));
  const ov = await page.evaluate(() => document.documentElement.scrollWidth);
  check("no horizontal overflow at 390", ov === 390, `${ov}`);
  check("no console errors (mobile)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ---------- Reduced motion ---------- */
{
  const { ctx, page, errors } = await open(browser, { reducedMotion: "reduce" });
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForTimeout(3000);
  const flow = await page.locator(".lv-flow-pulse").first().evaluate((el) => getComputedStyle(el).animationName);
  check("reduced motion: hero flow static", flow === "none", flow);
  check("no console errors (reduced)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}
await browser.close();

/* ---------- Mode Demo ---------- */
{
  const b = await chromium.launch();
  const { ctx, page, errors } = await open(b);
  await page.goto(`${BASE}/demo`, { waitUntil: "load" });
  await page.getByRole("button", { name: /Komisi aplikasi/ }).click();
  check("demo: leak tile selects", (await page.getByRole("button", { name: /Komisi aplikasi/ }).getAttribute("aria-pressed")) === "true");
  await page.getByRole("link", { name: "Buka Untung Riil" }).click();
  await page.waitForURL("**/demo/untung-riil");
  check("demo: action link -> /demo/untung-riil", true);
  for (const [label, path] of [["Radar Shift", "radar-shift"], ["Cek Promo", "cek-promo"], ["Papan Basi", "papan-basi"], ["Ringkasan", ""]] as const) {
    await page.getByRole("navigation", { name: "Halaman Mode Demo" }).getByRole("link", { name: label }).click();
    await page.waitForURL(`**/demo${path ? "/" + path : ""}`);
    const cur = await page.getByRole("navigation", { name: "Halaman Mode Demo" }).getByRole("link", { name: label }).getAttribute("aria-current");
    check(`demo tab ${label} navigates + aria-current`, cur === "page");
  }
  await page.getByRole("link", { name: "Arus" }).click();
  await page.waitForURL(BASE + "/");
  check("demo: logo back to landing", true);
  check("no console errors (demo)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
