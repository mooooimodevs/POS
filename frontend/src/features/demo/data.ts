/*
  Mode Demo dataset: "Warung contoh", satu outlet, data Oktober 2026.
  Semua angka di sini KARANGAN untuk simulasi dan selalu tampil dengan label
  "data contoh" / "simulasi data demo". Angka turunan (total bocor, potensi
  terselamatkan) dihitung dari tabel di bawah, bukan diketik ulang.
*/

export const DEMO_OUTLET = {
  name: "Warung contoh",
  period: "Oktober 2026",
  openDays: 26,
};

/* ---------- Untung riil per channel ---------- */

export type Channel = {
  id: string;
  name: string;
  revenue: number;
  /** HPP as a share of revenue */
  cogsRate: number;
  /** Channel fee as a share of revenue (commission, MDR) */
  feeRate: number;
  feeLabel: string;
};

export const CHANNELS: Channel[] = [
  { id: "dine-in", name: "Makan di tempat", revenue: 18_400_000, cogsRate: 0.45, feeRate: 0, feeLabel: "Tanpa biaya" },
  { id: "qris", name: "QRIS", revenue: 9_200_000, cogsRate: 0.45, feeRate: 0.003, feeLabel: "MDR 0,3%" },
  { id: "tunai", name: "Bungkus tunai", revenue: 5_300_000, cogsRate: 0.45, feeRate: 0, feeLabel: "Tanpa biaya" },
  { id: "antar", name: "Aplikasi pesan-antar", revenue: 7_600_000, cogsRate: 0.45, feeRate: 0.2, feeLabel: "Komisi 20%" },
];

export function channelProfit(c: Channel) {
  const cogs = c.revenue * c.cogsRate;
  const fee = c.revenue * c.feeRate;
  const profit = c.revenue - cogs - fee;
  return { cogs, fee, profit, margin: profit / c.revenue };
}

/* ---------- Radar shift: rata-rata selisih kas per shift ---------- */

export const SHIFTS = ["Pagi", "Siang", "Malam"] as const;
export const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

/** Average cash gap per shift in rupiah (negative = cash short). Rows = SHIFTS, cols = DAYS. */
export const SHIFT_GAPS: number[][] = [
  [-4_000, 0, -2_000, -6_000, 0, -3_000, -5_000],
  [-8_000, -5_000, -6_000, -4_000, -9_000, -7_000, -10_000],
  [-22_000, -18_000, -25_000, -31_000, -94_000, -112_000, -38_000],
];

/** Shift-days per month for each weekday (26 open days, closed some Mondays). */
const WEEKDAY_COUNT = [3, 4, 4, 4, 4, 4, 3];

export const cashGapMonthly = SHIFT_GAPS.reduce(
  (sum, row) => sum + row.reduce((s, v, i) => s + Math.abs(v) * (WEEKDAY_COUNT[i] ?? 0), 0),
  0,
);

/* ---------- Cek promo ---------- */

export type Promo = {
  id: string;
  name: string;
  normalPrice: number;
  promoPrice: number;
  cogs: number;
  soldPromo: number;
  /** Units the same item sold per month before the promo ran. */
  soldBefore: number;
};

export const PROMOS: Promo[] = [
  { id: "paket-hemat", name: "Paket hemat nasi ayam + es teh", normalPrice: 25_000, promoPrice: 20_000, cogs: 12_400, soldPromo: 210, soldBefore: 140 },
  { id: "teh-b2g1", name: "Beli 2 gratis 1 es teh", normalPrice: 15_000, promoPrice: 10_000, cogs: 5_400, soldPromo: 180, soldBefore: 150 },
  { id: "jumat-berkah", name: "Diskon 10% Jumat", normalPrice: 18_000, promoPrice: 16_200, cogs: 8_100, soldPromo: 260, soldBefore: 190 },
];

export function promoResult(p: Promo) {
  const withPromo = (p.promoPrice - p.cogs) * p.soldPromo;
  const without = (p.normalPrice - p.cogs) * p.soldBefore;
  return { perUnit: p.promoPrice - p.cogs, withPromo, without, delta: withPromo - without };
}

export const promoLossMonthly = PROMOS.reduce((s, p) => s + Math.min(0, promoResult(p).delta), 0) * -1;

/* ---------- Papan basi + saran produksi ---------- */

export type StockItem = { id: string; name: string; left: string; daysLeft: number; valueAtRisk: number };

export const STOCK: StockItem[] = [
  { id: "sayur", name: "Sayur sop", left: "2 ikat", daysLeft: 0, valueAtRisk: 18_000 },
  { id: "tahu", name: "Tahu putih", left: "40 pcs", daysLeft: 0, valueAtRisk: 32_000 },
  { id: "ayam", name: "Ayam potong", left: "6 kg", daysLeft: 1, valueAtRisk: 228_000 },
  { id: "santan", name: "Santan segar", left: "3 bungkus", daysLeft: 2, valueAtRisk: 21_000 },
];

export type ProductionTip = { id: string; menu: string; avgSold: number; suggest: number; madeLast: number };

/** Tomorrow is Tuesday. avgSold = average of the last 4 Tuesdays. */
export const PRODUCTION: ProductionTip[] = [
  { id: "nasi-ayam", menu: "Nasi ayam bakar", avgSold: 58, suggest: 62, madeLast: 80 },
  { id: "sayur-sop", menu: "Sayur sop", avgSold: 24, suggest: 26, madeLast: 35 },
  { id: "tahu-isi", menu: "Tahu isi", avgSold: 45, suggest: 48, madeLast: 60 },
];

/** Waste logged in October. */
export const wasteMonthly = 860_000;

/* ---------- Porsi melebihi resep ---------- */

export const portionOverrunMonthly = 630_000;

/* ---------- Peta Kebocoran ---------- */

export type Leak = {
  id: string;
  title: string;
  where: string;
  amount: number;
  action: string;
  /** Share of this leak the suggested action plausibly recovers (simulation). */
  recoverRate: number;
  page: "radar-shift" | "untung-riil" | "cek-promo" | "papan-basi" | null;
};

const antar = CHANNELS.find((c) => c.id === "antar")!;
const antarFee = antar.revenue * antar.feeRate;

export const LEAKS: Leak[] = [
  {
    id: "komisi",
    title: "Komisi aplikasi tidak masuk harga",
    where: "Aplikasi pesan-antar",
    amount: antarFee,
    action: "Naikkan harga menu di aplikasi sekitar 15% supaya komisi tertutup.",
    recoverRate: 0.75,
    page: "untung-riil",
  },
  {
    id: "kas",
    title: "Selisih kas shift malam",
    where: "Kasir, Jumat dan Sabtu malam",
    amount: cashGapMonthly,
    action: "Tutup kas berdua di shift malam dan catat uang kembalian awal.",
    recoverRate: 0.7,
    page: "radar-shift",
  },
  {
    id: "basi",
    title: "Bahan basi",
    where: "Ayam, sayur, tahu",
    amount: wasteMonthly,
    action: "Masak sesuai saran produksi harian, bukan perkiraan.",
    recoverRate: 0.6,
    page: "papan-basi",
  },
  {
    id: "porsi",
    title: "Porsi melebihi resep",
    where: "Nasi ayam bakar",
    amount: portionOverrunMonthly,
    action: "Pakai takaran centong yang sama untuk semua juru masak.",
    recoverRate: 0.5,
    page: null,
  },
  {
    id: "promo",
    title: "Promo yang malah rugi",
    where: "Beli 2 gratis 1 es teh, paket hemat",
    amount: promoLossMonthly,
    action: "Hentikan beli 2 gratis 1. Naikkan paket hemat ke Rp22.000.",
    recoverRate: 1,
    page: "cek-promo",
  },
].sort((a, b) => b.amount - a.amount) as Leak[];

export const totalLeakMonthly = LEAKS.reduce((s, l) => s + l.amount, 0);
export const recoverableMonthly = LEAKS.reduce((s, l) => s + l.amount * l.recoverRate, 0);
