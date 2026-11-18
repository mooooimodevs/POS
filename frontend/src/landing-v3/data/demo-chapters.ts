export type Chapter = { id: string; title: string; detail: string; start: number };

/*
  Timestamp chapter video loop (detik). Diisi oleh e2e/record-landing-demo.ts
  lewat scripts/encode-demo.mjs. Jangan diubah tangan; rekam ulang saja.
*/
export const DEMO_CHAPTERS: Chapter[] = [
  { id: "ringkasan", title: "Ringkasan", detail: "Peta Kebocoran", start: 0 },
  { id: "radar-shift", title: "Radar Shift", detail: "Selisih kas per shift", start: 5.3 },
  { id: "untung-riil", title: "Untung Riil", detail: "Per channel penjualan", start: 8.5 },
  { id: "cek-promo", title: "Cek Promo", detail: "Promo untung atau rugi", start: 11.7 },
  { id: "papan-basi", title: "Papan Basi", detail: "Stok dan saran masak", start: 14.8 },
];

export const DEMO_VIDEO_DURATION = 18;

/** YouTube ID untuk demo lengkap. Kosong = belum ada, tombol tampil "Segera". */
export const DEMO_VIDEO_ID = "";
