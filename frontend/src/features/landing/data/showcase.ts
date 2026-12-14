/*
  Figures for the product screens on the landing. One kitchen, kept internally
  consistent: the same items, requests and menus appear across all five screens.
*/

export const OUTLET = { name: "Dapur pusat", period: "Senin, 14 Desember" };

export type ShowItem = { nama: string; satuan: string; gudang: number; proses: number; kirim: number; min: number; diajukan: boolean };

/** Quantities in kg, L or pcs as displayed. */
export const ITEMS: ShowItem[] = [
  { nama: "Ayam potong", satuan: "kg", gudang: 8.5, proses: 15, kirim: 0, min: 20, diajukan: true },
  { nama: "Beras", satuan: "kg", gudang: 62, proses: 0, kirim: 20, min: 50, diajukan: true },
  { nama: "Cabai merah keriting", satuan: "kg", gudang: 0.9, proses: 3, kirim: 0, min: 3, diajukan: true },
  { nama: "Tahu putih", satuan: "pcs", gudang: 60, proses: 0, kirim: 0, min: 100, diajukan: false },
  { nama: "Teh tubruk", satuan: "kg", gudang: 0.3, proses: 0, kirim: 0, min: 0.5, diajukan: false },
  { nama: "Minyak goreng", satuan: "L", gudang: 42, proses: 0, kirim: 0, min: 18, diajukan: false },
];

export type ShowPr = { nomor: string; bahan: string; dari: string; butuh: string; status: "Diajukan" | "Diproses" | "Dipesan" | "Dikirim"; late?: boolean };

export const PRS: ShowPr[] = [
  { nomor: "PR-00007", bahan: "Telur ayam 90 pcs", dari: "Rina (gudang)", butuh: "Kemarin", status: "Diajukan", late: true },
  { nomor: "PR-00008", bahan: "Cabai merah keriting 3 kg", dari: "Rina (gudang)", butuh: "17 Des", status: "Diajukan" },
  { nomor: "PR-00006", bahan: "Gula merah 2 kg", dari: "Budi (gudang)", butuh: "16 Des", status: "Diproses" },
  { nomor: "PR-00004", bahan: "Ayam potong 15 kg", dari: "Rina (gudang)", butuh: "16 Des", status: "Dipesan" },
  { nomor: "PR-00005", bahan: "Bawang merah 2 kg", dari: "Budi (gudang)", butuh: "16 Des", status: "Dipesan" },
  { nomor: "PR-00002", bahan: "Beras 50 kg, minyak 18 L", dari: "Budi (gudang)", butuh: "15 Des", status: "Dikirim" },
];

/** Rupiah per kg / L / pcs. */
export const PRICES = [
  { nama: "Cabai merah keriting", satuan: "kg", supplier: "Kios bumbu Pasar Induk", rata: 55_000, terakhir: 62_000 },
  { nama: "Ayam potong", satuan: "kg", supplier: "Pemasok unggas", rata: 38_000, terakhir: 41_000 },
  { nama: "Telur ayam", satuan: "pcs", supplier: "Pemasok unggas", rata: 2_300, terakhir: 2_400 },
  { nama: "Beras", satuan: "kg", supplier: "Toko sembako", rata: 14_000, terakhir: 14_000 },
  { nama: "Minyak goreng", satuan: "L", supplier: "Toko sembako", rata: 19_000, terakhir: 18_900 },
];

export const RECEIPTS = [
  { nomor: "PR-00002", bahan: "Beras", satuan: "kg", dipesan: 50, diterima: 30, supplier: "Toko sembako" },
  { nomor: "PR-00002", bahan: "Minyak goreng", satuan: "L", dipesan: 18, diterima: 18, supplier: "Toko sembako" },
  { nomor: "PR-00003", bahan: "Bawang putih", satuan: "kg", dipesan: 2, diterima: 2, supplier: "Kios bumbu Pasar Induk" },
  { nomor: "PR-00001", bahan: "Kotak nasi", satuan: "pcs", dipesan: 300, diterima: 300, supplier: "Toko kemasan" },
];

/** Food cost above this share of the selling price is flagged. */
export const FOOD_COST_LIMIT = 0.4;

export const MENUS = [
  { nama: "Nasi ayam bakar", hpp: 13_925, jual: 28_000 },
  { nama: "Tahu isi (3 pcs)", hpp: 4_300, jual: 12_000 },
  { nama: "Nasi telur balado", hpp: 6_150, jual: 18_000 },
  { nama: "Es teh manis", hpp: 1_150, jual: 6_000 },
];
