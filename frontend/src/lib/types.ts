export type Role = "manajer" | "gudang" | "purchasing";
export type PrStatus = "diajukan" | "diproses" | "dipesan" | "dikirim" | "sebagian" | "selesai" | "dibatalkan";
export type MovementType = "saldo_awal" | "terima" | "keluar" | "rusak" | "opname" | "pakai_resep";
export type ItemCategory = "bahan_baku" | "bumbu" | "kemasan" | "lainnya";

export type Profile = { id: string; nama: string; role: Role; aktif: boolean };

export type StockPosition = {
  item_id: string;
  sku: string | null;
  nama: string;
  kategori: ItemCategory;
  satuan_dasar: string;
  stok_minimum: number;
  aktif: boolean;
  di_gudang: number;
  dalam_proses: number;
  dalam_pengiriman: number;
};

export type ItemCost = { item_id: string; harga_rata: number; harga_terakhir: number | null };

export const ROLE_LABEL: Record<Role, string> = {
  manajer: "Manajer",
  gudang: "Gudang",
  purchasing: "Purchasing",
};

export const STATUS_LABEL: Record<PrStatus, string> = {
  diajukan: "Diajukan",
  diproses: "Diproses",
  dipesan: "Dipesan",
  dikirim: "Dikirim",
  sebagian: "Diterima sebagian",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

export const CATEGORY_LABEL: Record<ItemCategory, string> = {
  bahan_baku: "Bahan baku",
  bumbu: "Bumbu",
  kemasan: "Kemasan",
  lainnya: "Lainnya",
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  saldo_awal: "Saldo awal",
  terima: "Diterima",
  keluar: "Keluar",
  rusak: "Rusak/basi",
  opname: "Opname",
  pakai_resep: "Pemakaian resep",
};

/** Who may see purchase prices and stock value (prd.md §4). */
export const canSeePrices = (r: Role) => r === "manajer" || r === "purchasing";
