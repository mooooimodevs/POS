import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/app/StatusBadge";
import { StockBar } from "@/components/app/StockBar";
import { BarChart, HBarChart, type Datum } from "@/components/app/charts";
import { requireRole } from "@/lib/auth";
import { getCosts, getPositions, stockFlag } from "@/lib/data";
import { dayLabel, getMovements, isUsage, lastDays, priceRises, receiptValue, stockValueByCategory, sumByDay, dayOf } from "@/lib/dashboard";
import { date, isoDay, pct, qty, rp, rpShort } from "@/lib/format";
import { getRecipeData } from "@/lib/recipes";
import { listPrs, OPEN, prTotal, type Pr } from "@/lib/purchase-requests";
import { CATEGORY_LABEL, STATUS_LABEL, type PrStatus, type StockPosition } from "@/lib/types";

export const metadata: Metadata = { title: "Dasbor" };

const FOOD_COST_LIMIT = 0.4;

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Jakarta" }));
  return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam";
}

function Kpi({ label, value, hint, tone, href }: { label: string; value: string; hint?: string; tone?: "warn"; href?: string }) {
  const body = (
    <>
      <p className="text-[13px] leading-5 text-fg-muted">{label}</p>
      <p className={`ar-stat mt-1 ${tone === "warn" ? "text-loss" : ""}`}>{value}</p>
      {hint && <p className="mt-1 text-[13px] leading-5 text-fg-muted">{hint}</p>}
    </>
  );
  return href ? <Link href={href} className="ar-card ar-card-link block">{body}</Link> : <div className="ar-card">{body}</div>;
}

function Panel({ title, desc, action, children, className = "" }: { title: string; desc?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const id = `p-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={`ar-card flex flex-col ${className}`}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={id} className="text-[16px] leading-6 font-semibold">{title}</h2>
          {desc && <p className="text-[13px] leading-5 text-fg-muted">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Flow({ prs }: { prs: Pr[] }) {
  const steps: PrStatus[] = ["diajukan", "diproses", "dipesan", "dikirim"];
  return (
    <ol aria-label="Permintaan berjalan per status" className="ar-flow">
      {steps.map((st) => {
        const n = prs.filter((p) => p.status === st || (st === "dikirim" && p.status === "sebagian")).length;
        return (
          <li key={st} data-empty={n === 0 || undefined}>
            <span className="ar-flow-n">{n}</span>
            <span className="ar-flow-l">{STATUS_LABEL[st]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function PrList({ prs, empty, show }: { prs: Pr[]; empty: string; show: "butuh" | "eta" }) {
  const today = isoDay();
  if (prs.length === 0) return <p className="ar-alert" data-tone="info">{empty}</p>;
  return (
    <ul className="ar-list">
      {prs.map((p) => {
        const late = show === "butuh" && p.tgl_butuh && p.tgl_butuh < today;
        return (
          <li key={p.id}>
            <Link href={`/permintaan/${p.id}`} className="ar-list-row">
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="font-medium">{p.nomor}</span>
                  <span className="ar-muted"> · {p.lines.map((l) => l.nama).join(", ")}</span>
                </span>
                <StatusBadge status={p.status} />
              </span>
              <span className="ar-kv">
                {show === "butuh" ? (
                  <>
                    <span>Dari <b>{p.pembuat ?? "Data awal"}</b></span>
                    <span>Dibutuhkan <b>{date(p.tgl_butuh)}</b></span>
                    {late && <span className="ar-badge" data-tone="warn">Lewat tanggal butuh</span>}
                  </>
                ) : (
                  <>
                    <span>Tiba <b>{date(p.eta)}</b></span>
                    {p.supplier && <span>{p.supplier}</span>}
                    {p.no_surat_jalan && <span>Surat jalan <b>{p.no_surat_jalan}</b></span>}
                  </>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function LowStock({ items }: { items: StockPosition[] }) {
  if (items.length === 0) return <p className="ar-alert" data-tone="info">Semua bahan di atas minimum atau sudah diajukan.</p>;
  return (
    <ul className="ar-list">
      {items.map((p) => (
        <li key={p.item_id}>
          <Link href={`/stok/${p.item_id}`} className="ar-list-row">
            <span className="flex items-center justify-between gap-3">
              <span className="font-medium">{p.nama}</span>
              <span className="ar-badge" data-tone="warn">Perlu diajukan</span>
            </span>
            <StockBar {...p} />
            <span className="ar-kv">
              <span>Gudang <b>{qty(p.di_gudang, p.satuan_dasar)}</b></span>
              <span>Minimum <b>{qty(p.stok_minimum, p.satuan_dasar)}</b></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Days of stock left at the average daily usage of the last 7 days. */
function coverage(positions: StockPosition[], movements: Awaited<ReturnType<typeof getMovements>>) {
  const week = new Set(lastDays(7));
  const used = new Map<string, number>();
  for (const m of movements) if (isUsage(m) && week.has(dayOf(m.created_at))) used.set(m.item_id, (used.get(m.item_id) ?? 0) - m.qty);
  return positions
    .map((p) => {
      const perDay = (used.get(p.item_id) ?? 0) / 7;
      return { p, perDay, days: perDay > 0 ? p.di_gudang / perDay : Infinity };
    })
    .filter((r) => Number.isFinite(r.days))
    .sort((a, b) => a.days - b.days)
    .slice(0, 6);
}

export default async function DasborPage() {
  const { supabase, profile } = await requireRole();
  const role = profile.role;
  const [prs, positions, costs, movements, recipe] = await Promise.all([
    listPrs(supabase, role),
    getPositions(supabase),
    getCosts(supabase, role),
    getMovements(supabase, 30),
    role === "manajer" ? getRecipeData(supabase) : Promise.resolve(null),
  ]);

  const today = isoDay();
  const open = prs.filter((p) => OPEN.includes(p.status));
  const queue = open.filter((p) => p.status === "diajukan" || p.status === "diproses").sort((a, b) => (a.tgl_butuh ?? "9").localeCompare(b.tgl_butuh ?? "9"));
  const late = queue.filter((p) => p.tgl_butuh && p.tgl_butuh < today);
  const incoming = open.filter((p) => p.status === "dikirim" || p.status === "sebagian").sort((a, b) => (a.eta ?? "9").localeCompare(b.eta ?? "9"));
  const toRequest = positions.filter((p) => stockFlag(p) === "perlu");
  const belowMin = positions.filter((p) => p.di_gudang < p.stok_minimum);
  const cost = (id: string) => costs.get(id)?.harga_rata ?? 0;
  const prMap = new Map(prs.map((p) => [p.id, p]));

  const days14 = lastDays(14);
  const toDatum = (rows: { day: string; value: number }[], display: (v: number) => string): Datum[] =>
    rows.map((r) => ({ label: dayLabel(r.day), value: r.value, display: display(r.value) }));
  const received = toDatum(sumByDay(days14, movements, (m) => receiptValue(m, prMap)), rp);
  const receivedTotal = received.reduce((s, d) => s + d.value, 0);
  const usageCost = toDatum(sumByDay(days14, movements.filter(isUsage), (m) => -m.qty * cost(m.item_id)), rp);
  const activity = toDatum(sumByDay(days14, movements.filter((m) => m.tipe !== "saldo_awal"), () => 1), (v) => `${v} catatan`);
  const stockValue = positions.reduce((s, p) => s + p.di_gudang * cost(p.item_id), 0);
  const openValue = open.reduce((s, p) => s + prTotal(p), 0);
  const cover = coverage(positions, movements);
  const rises = priceRises(positions, costs);
  const firstName = profile.nama.split(" ")[0];

  const coverChart = (
    <Panel title="Stok cukup untuk berapa hari" desc="Stok di gudang dibagi rata-rata pemakaian 7 hari terakhir">
      <HBarChart
        caption="Perkiraan hari sampai stok habis per bahan"
        head={["Bahan", "Hari"]}
        limit={3}
        max={14}
        limitLabel="Kurang dari 3 hari ditandai"
        data={cover.map((c) => ({ label: c.p.nama, value: Math.min(c.days, 14), display: c.days >= 14 ? "14+ hari" : `${c.days.toLocaleString("id-ID", { maximumFractionDigits: 1 })} hari` }))}
      />
    </Panel>
  );

  const header = (lead: string, action?: React.ReactNode) => (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[14px] leading-5 text-fg-muted">{date(today)}</p>
        <h1 className="ar-h1 mt-1">{greeting()}, {firstName}</h1>
        <p className="ar-muted mt-1 text-[15px] leading-6">{lead}</p>
      </div>
      {action}
    </div>
  );

  if (role === "gudang") {
    const mine = open.filter((p) => p.dibuat_oleh === profile.id);
    return (
      <>
        {header(
          toRequest.length ? `${toRequest.length} bahan perlu diajukan dan ${incoming.length} kiriman menunggu dicatat.` : `${incoming.length} kiriman menunggu dicatat saat barang tiba.`,
          toRequest.length > 0 ? <Link href="/permintaan/baru?saran=1" className="lv-btn lv-btn-primary">Ajukan {toRequest.length} bahan yang kurang</Link> : <Link href="/permintaan/baru" className="lv-btn lv-btn-primary">Buat permintaan</Link>,
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Perlu diajukan" value={String(toRequest.length)} hint="Di bawah minimum, belum diajukan" tone={toRequest.length ? "warn" : undefined} href="/stok?kurang=1" />
          <Kpi label="Kiriman untuk diterima" value={String(incoming.length)} hint="Sudah dikirim supplier" href="/permintaan" />
          <Kpi label="Permintaan saya berjalan" value={String(mine.length)} hint="Belum selesai" href="/permintaan" />
          <Kpi label="Di bawah minimum" value={String(belowMin.length)} hint="Termasuk yang sudah diajukan" href="/stok?kurang=1" />
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title="Bahan yang perlu diajukan" desc="Stok ditambah yang sedang dipesan masih di bawah minimum">
            <LowStock items={toRequest} />
          </Panel>
          <Panel title="Kiriman untuk diterima" desc="Catat jumlah yang benar-benar datang">
            <PrList prs={incoming} show="eta" empty="Tidak ada kiriman yang sedang dalam perjalanan." />
          </Panel>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Aktivitas gudang, 14 hari" desc="Jumlah catatan barang masuk, keluar, dan opname per hari">
            <BarChart data={activity} unit="jumlah" caption="Catatan gudang per hari" head={["Tanggal", "Catatan"]} labelEvery={2} />
          </Panel>
          {coverChart}
        </div>
      </>
    );
  }

  if (role === "purchasing") {
    const bySupplier = new Map<string, number>();
    for (const m of movements) {
      const v = receiptValue(m, prMap);
      const s = m.pr_id ? prMap.get(m.pr_id)?.supplier : null;
      if (v && s) bySupplier.set(s, (bySupplier.get(s) ?? 0) + v);
    }
    return (
      <>
        {header(
          queue.length ? `${queue.length} permintaan menunggu diproses${late.length ? `, ${late.length} sudah lewat tanggal butuh` : ""}.` : "Tidak ada permintaan yang menunggu.",
          <Link href="/permintaan" className="lv-btn lv-btn-primary">Buka antrean permintaan</Link>,
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Menunggu diproses" value={String(queue.length)} hint="Diajukan atau sedang diproses" href="/permintaan" />
          <Kpi label="Lewat tanggal butuh" value={String(late.length)} hint="Prioritaskan ini dulu" tone={late.length ? "warn" : undefined} href="/permintaan" />
          <Kpi label="Dalam pengiriman" value={String(incoming.length)} hint="Menunggu diterima gudang" href="/permintaan" />
          <Kpi label="Nilai pesanan berjalan" value={rpShort(openValue)} hint={`${open.length} permintaan terbuka`} />
        </div>
        <div className="mt-6"><Flow prs={open} /></div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Antrean permintaan" desc="Urut dari tanggal butuh paling dekat">
            <PrList prs={queue.slice(0, 6)} show="butuh" empty="Tidak ada permintaan yang menunggu. Permintaan baru dari gudang muncul di sini." />
          </Panel>
          <Panel title="Kiriman berjalan" desc="Sudah dikirim, menunggu diterima gudang">
            <PrList prs={incoming.slice(0, 5)} show="eta" empty="Tidak ada kiriman dalam perjalanan." />
          </Panel>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Nilai barang diterima, 14 hari" desc={`Total ${rp(receivedTotal)}`}>
            <BarChart data={received} unit="rp" caption="Nilai barang diterima per hari" head={["Tanggal", "Nilai"]} labelEvery={2} />
          </Panel>
          <Panel title="Pembelian per supplier, 30 hari" desc="Nilai barang yang sudah diterima">
            <HBarChart caption="Nilai diterima per supplier" head={["Supplier", "Nilai"]}
              data={[...bySupplier].sort((a, b) => b[1] - a[1]).map(([s, v]) => ({ label: s, value: v, display: rpShort(v) }))} />
          </Panel>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title="Harga beli naik" desc="Harga terakhir lebih dari 2% di atas rata-rata">
            <PriceRises rises={rises} />
          </Panel>
          <Panel title="Bahan perlu diajukan" desc="Gudang belum mengajukan bahan ini">
            <LowStock items={toRequest} />
          </Panel>
        </div>
      </>
    );
  }

  // Manajer
  const menus = (recipe?.menus ?? []).filter((m) => !m.is_sub_resep && m.harga_jual);
  const foodCosts = menus
    .map((m) => ({ m, fc: (recipe!.costs.get(m.id)?.perUnit ?? 0) / m.harga_jual! }))
    .sort((a, b) => b.fc - a.fc);
  const avgFc = foodCosts.length ? foodCosts.reduce((s, f) => s + f.fc, 0) / foodCosts.length : 0;
  const overLimit = foodCosts.filter((f) => f.fc > FOOD_COST_LIMIT).length;
  const byCat = stockValueByCategory(positions, costs);

  return (
    <>
      {header(
        `${queue.length} permintaan menunggu purchasing, ${incoming.length} kiriman dalam perjalanan, ${toRequest.length} bahan perlu diajukan.`,
        <div className="flex flex-wrap gap-2">
          <Link href="/resep" className="lv-btn lv-btn-ghost">Resep & HPP</Link>
          <Link href="/permintaan" className="lv-btn lv-btn-primary">Lihat permintaan</Link>
        </div>,
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Nilai stok di gudang" value={rpShort(stockValue)} hint="Harga rata-rata tertimbang" href="/stok" />
        <Kpi label="Barang diterima, 14 hari" value={rpShort(receivedTotal)} hint="Nilai pembelian yang sudah masuk" />
        <Kpi label="Permintaan berjalan" value={String(open.length)} hint={late.length ? `${late.length} lewat tanggal butuh` : "Semua sesuai jadwal"} tone={late.length ? "warn" : undefined} href="/permintaan" />
        <Kpi label="Rata-rata food cost" value={pct(avgFc, 1)} hint={overLimit ? `${overLimit} menu di atas ${pct(FOOD_COST_LIMIT)}` : `Semua menu di bawah ${pct(FOOD_COST_LIMIT)}`} tone={overLimit ? "warn" : undefined} href="/resep" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Nilai barang diterima, 14 hari" desc={`Total ${rp(receivedTotal)} dari ${new Set(movements.filter((m) => m.tipe === "terima").map((m) => m.pr_id)).size} pesanan`}>
          <BarChart data={received} unit="rp" caption="Nilai barang diterima per hari" head={["Tanggal", "Nilai"]} labelEvery={2} />
        </Panel>
        <Panel title="Nilai stok per kategori" desc={`Total ${rp(stockValue)}`}>
          <HBarChart caption="Nilai stok di gudang per kategori" head={["Kategori", "Nilai"]}
            data={byCat.map(([k, v]) => ({ label: CATEGORY_LABEL[k], value: v, display: rpShort(v) }))} />
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Biaya bahan terpakai, 14 hari" desc="Barang keluar dan rusak, dihitung dengan harga rata-rata">
          <BarChart data={usageCost} unit="rp" caption="Biaya bahan terpakai per hari" head={["Tanggal", "Biaya"]} labelEvery={2} />
        </Panel>
        <Panel title="Food cost per menu" desc="HPP dibagi harga jual" action={<Link href="/resep" className="lv-link text-[14px]">Rincian</Link>}>
          <HBarChart caption="Food cost per menu" head={["Menu", "Food cost"]} limit={FOOD_COST_LIMIT} max={0.6}
            limitLabel={`Batas ${pct(FOOD_COST_LIMIT)}`}
            data={foodCosts.map((f) => ({ label: f.m.nama, value: f.fc, display: pct(f.fc, 1) }))} />
        </Panel>
      </div>

      <div className="mt-6"><Flow prs={open} /></div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Menunggu purchasing" desc="Urut dari tanggal butuh paling dekat">
          <PrList prs={queue.slice(0, 5)} show="butuh" empty="Tidak ada permintaan yang menunggu purchasing." />
        </Panel>
        <Panel title="Harga beli naik" desc="Harga terakhir lebih dari 2% di atas rata-rata">
          <PriceRises rises={rises} />
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Bahan perlu diajukan" desc="Stok ditambah yang sedang dipesan masih di bawah minimum">
          <LowStock items={toRequest} />
        </Panel>
        {coverChart}
      </div>
    </>
  );
}

/** Price per base unit shown per kg or litre, the way suppliers quote it. */
function unitPrice(perBase: number, unit: string) {
  if (unit === "gram") return `${rp(perBase * 1000)}/kg`;
  if (unit === "ml") return `${rp(perBase * 1000)}/L`;
  return `${rp(perBase)}/${unit}`;
}

function PriceRises({ rises }: { rises: ReturnType<typeof priceRises> }) {
  if (rises.length === 0) return <p className="ar-alert" data-tone="info">Tidak ada harga yang naik lebih dari 2%.</p>;
  return (
    <ul className="ar-list">
      {rises.slice(0, 5).map((r) => (
        <li key={r.item.item_id}>
          <Link href={`/stok/${r.item.item_id}`} className="ar-list-row">
            <span className="flex items-center justify-between gap-3">
              <span className="font-medium">{r.item.nama}</span>
              <span className="text-[14px] font-semibold text-loss tabular-nums">+{pct(r.rise, 1)}</span>
            </span>
            <span className="ar-kv">
              <span>Rata-rata <b>{unitPrice(r.cost!.harga_rata, r.item.satuan_dasar)}</b></span>
              <span>Terakhir <b>{unitPrice(r.cost!.harga_terakhir!, r.item.satuan_dasar)}</b></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
