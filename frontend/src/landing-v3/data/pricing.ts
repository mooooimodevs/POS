export type Plan = {
  id: "audit" | "usaha" | "cabang" | "mitra";
  name: string;
  /** Rupiah per bulan; null = hubungi kami */
  monthly: number | null;
  /** Rupiah per bulan bila ditagih tahunan */
  yearly: number | null;
  unit: string;
  summary: string;
  features: string[];
  cta: { label: string; href: string };
  highlight?: boolean;
};

/*
  Usaha disorot karena target utama Tambal adalah warung satu outlet, dan paket
  ini yang menyelesaikan masalah tiap hari (bukan karena posisinya di tengah).
*/
export const PLANS: Plan[] = [
  {
    id: "audit",
    name: "Audit Gratis",
    monthly: 0,
    yearly: 0,
    unit: "sekali",
    summary: "Satu kali Audit Kilat untuk melihat bocor terbesar.",
    features: ["1× Audit Kilat", "Peta Kebocoran 1 bulan", "Ekspor ringkasan PDF"],
    cta: { label: "Coba Mode Demo", href: "/demo" },
  },
  {
    id: "usaha",
    name: "Usaha",
    monthly: 99_000,
    yearly: 79_000,
    unit: "/bulan",
    summary: "Untuk satu outlet yang mau menambal bocor tiap minggu.",
    features: ["1 outlet", "Semua fitur inti", "Laporan Pagi tiap hari", "Riwayat 12 bulan"],
    cta: { label: "Coba Mode Demo", href: "/demo" },
    highlight: true,
  },
  {
    id: "cabang",
    name: "Cabang",
    monthly: 79_000,
    yearly: 79_000,
    unit: "/outlet/bulan",
    summary: "Mulai 2 outlet. Bandingkan bocor antar cabang.",
    features: ["Mulai 2 outlet", "Semua fitur Usaha", "Perbandingan antar outlet", "Akses untuk kepala cabang"],
    cta: { label: "Coba Mode Demo", href: "/demo" },
  },
  {
    id: "mitra",
    name: "Mitra",
    monthly: null,
    yearly: null,
    unit: "",
    summary: "Dashboard pusat untuk franchise kuliner.",
    features: ["Dashboard pusat franchise", "Standar resep dan porsi antar gerai", "Pendampingan awal"],
    cta: { label: "Hubungi kami", href: "contact" },
  },
];

export type CompareRow = { feature: string; values: Record<Plan["id"], string | boolean> };

export const COMPARE: CompareRow[] = [
  { feature: "Peta Kebocoran", values: { audit: "1 bulan", usaha: true, cabang: true, mitra: true } },
  { feature: "Radar Shift", values: { audit: false, usaha: true, cabang: true, mitra: true } },
  { feature: "Untung Riil per Channel", values: { audit: false, usaha: true, cabang: true, mitra: true } },
  { feature: "Cek Promo", values: { audit: false, usaha: true, cabang: true, mitra: true } },
  { feature: "Papan Basi + Saran Produksi", values: { audit: false, usaha: true, cabang: true, mitra: true } },
  { feature: "Laporan Pagi", values: { audit: false, usaha: true, cabang: true, mitra: true } },
  { feature: "Perbandingan antar outlet", values: { audit: false, usaha: false, cabang: true, mitra: true } },
  { feature: "Dashboard pusat franchise", values: { audit: false, usaha: false, cabang: false, mitra: true } },
];

/**
 * Alamat kontak paket Mitra. TODO: isi alamat asli. Selama kosong, tombol
 * "Hubungi kami" tampil nonaktif dengan label "kontak menyusul".
 */
export const CONTACT_EMAIL = "";
