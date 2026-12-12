/*
  Kalkulator estimasi kebocoran (US-05).
  Rumus sengaja sederhana dan terbuka. Semua asumsi dikirim balik ke UI dan
  ditampilkan, karena input pengguna sendiri berupa perkiraan.
*/

export type LeakInput = {
  /** Omzet per bulan, rupiah */
  revenue: number;
  /** Porsi omzet dari aplikasi pesan-antar, 0..100 */
  deliveryShare: number;
  /** Komisi aplikasi, 0..40 persen */
  commission: number;
  /** Harga di aplikasi sudah dinaikkan untuk menutup komisi */
  deliveryMarkedUp: boolean;
  /** Bahan terbuang per hari, rupiah */
  wastePerDay: number;
  /** Selisih kas rata-rata per hari, rupiah */
  cashGapPerDay: number;
  /** Hari buka per bulan */
  openDays: number;
};

export type LeakEstimate = {
  low: number;
  high: number;
  mid: number;
  parts: { id: "komisi" | "basi" | "kas"; label: string; amount: number }[];
  assumptions: string[];
};

export const LEAK_DEFAULTS: LeakInput = {
  revenue: 30_000_000,
  deliveryShare: 20,
  commission: 20,
  deliveryMarkedUp: false,
  wastePerDay: 40_000,
  cashGapPerDay: 30_000,
  openDays: 26,
};

const LIMITS = {
  revenue: [1_000_000, 2_000_000_000],
  deliveryShare: [0, 100],
  commission: [0, 40],
  wastePerDay: [0, 50_000_000],
  cashGapPerDay: [0, 50_000_000],
  openDays: [1, 31],
} as const;

export type FieldErrors = Partial<Record<keyof LeakInput, string>>;

export function validateLeakInput(raw: unknown): { ok: true; value: LeakInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (k: keyof typeof LIMITS, label: string) => {
    const v = Number(src[k]);
    const [min, max] = LIMITS[k];
    if (!Number.isFinite(v)) errors[k] = `${label} harus berupa angka.`;
    else if (v < min || v > max) errors[k] = `${label} harus antara ${min.toLocaleString("id-ID")} dan ${max.toLocaleString("id-ID")}.`;
    return v;
  };
  const value: LeakInput = {
    revenue: num("revenue", "Omzet per bulan"),
    deliveryShare: num("deliveryShare", "Porsi pesan-antar"),
    commission: num("commission", "Komisi aplikasi"),
    deliveryMarkedUp: src.deliveryMarkedUp === true,
    wastePerDay: num("wastePerDay", "Bahan terbuang per hari"),
    cashGapPerDay: num("cashGapPerDay", "Selisih kas per hari"),
    openDays: num("openDays", "Hari buka"),
  };
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function estimateLeak(i: LeakInput): LeakEstimate {
  const komisi = i.deliveryMarkedUp ? 0 : i.revenue * (i.deliveryShare / 100) * (i.commission / 100);
  const basi = i.wastePerDay * i.openDays;
  const kas = i.cashGapPerDay * i.openDays;
  const mid = komisi + basi + kas;
  return {
    mid,
    low: Math.round(mid * 0.8),
    high: Math.round(mid * 1.2),
    parts: [
      { id: "komisi", label: "Komisi yang belum masuk harga", amount: komisi },
      { id: "basi", label: "Bahan terbuang", amount: basi },
      { id: "kas", label: "Selisih kas", amount: kas },
    ],
    assumptions: [
      i.deliveryMarkedUp
        ? "Harga di aplikasi dianggap sudah menutup komisi, jadi komisi tidak dihitung bocor."
        : "Harga di aplikasi dianggap sama dengan harga di warung, jadi seluruh komisi memotong untung.",
      `Bahan terbuang dan selisih kas dikali ${i.openDays} hari buka.`,
      "Rentang ±20% karena angka yang kamu isi adalah perkiraan.",
      "Belum termasuk promo rugi dan porsi berlebih. Itu butuh data transaksi, dan baru terlihat di dashboard.",
    ],
  };
}
