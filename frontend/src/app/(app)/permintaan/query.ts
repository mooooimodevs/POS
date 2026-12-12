import type { SupabaseClient } from "@supabase/supabase-js";
import { num } from "@/lib/format";
import { canSeePrices, type PrStatus, type Role } from "@/lib/types";

export type PrLine = {
  id: string;
  item_id: string;
  nama: string;
  satuan_dasar: string;
  satuan: string;
  faktor: number;
  qty: number;
  qty_diterima_dasar: number;
  harga: number | null;
};

export type Pr = {
  id: string;
  nomor: string;
  status: PrStatus;
  tgl_butuh: string | null;
  eta: string | null;
  no_surat_jalan: string | null;
  catatan: string | null;
  created_at: string;
  updated_at: string;
  dibuat_oleh: string | null;
  pembuat: string | null;
  supplier_id: string | null;
  supplier: string | null;
  lines: PrLine[];
};

type Row = Record<string, unknown>;
const one = <T,>(v: unknown): T | null => (Array.isArray(v) ? ((v[0] as T) ?? null) : ((v as T) ?? null));

/**
 * Price and supplier columns are only requested for roles allowed to see them (prd.md §4).
 * RLS hides them regardless; leaving them out of the select keeps the payload honest.
 */
export function prSelect(role: Role) {
  const prices = canSeePrices(role);
  const line = `id, item_id, satuan, faktor, qty, qty_diterima_dasar, items(nama, satuan_dasar)${prices ? ", purchase_prices(harga_per_satuan)" : ""}`;
  return `id, nomor, status, tgl_butuh, eta, no_surat_jalan, catatan, created_at, updated_at, dibuat_oleh, supplier_id, profiles(nama)${prices ? ", suppliers(nama)" : ""}, purchase_request_lines(${line})`;
}

export function mapPr(r: Row): Pr {
  const lines = ((r.purchase_request_lines as Row[]) ?? []).map((l): PrLine => {
    const item = one<{ nama: string; satuan_dasar: string }>(l.items);
    const price = one<{ harga_per_satuan: unknown }>(l.purchase_prices);
    return {
      id: l.id as string,
      item_id: l.item_id as string,
      nama: item?.nama ?? "?",
      satuan_dasar: item?.satuan_dasar ?? "",
      satuan: l.satuan as string,
      faktor: num(l.faktor),
      qty: num(l.qty),
      qty_diterima_dasar: num(l.qty_diterima_dasar),
      harga: price ? num(price.harga_per_satuan) : null,
    };
  });
  lines.sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  return {
    id: r.id as string,
    nomor: r.nomor as string,
    status: r.status as PrStatus,
    tgl_butuh: (r.tgl_butuh as string) ?? null,
    eta: (r.eta as string) ?? null,
    no_surat_jalan: (r.no_surat_jalan as string) ?? null,
    catatan: (r.catatan as string) ?? null,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    dibuat_oleh: (r.dibuat_oleh as string) ?? null,
    pembuat: one<{ nama: string }>(r.profiles)?.nama ?? null,
    supplier_id: (r.supplier_id as string) ?? null,
    supplier: one<{ nama: string }>(r.suppliers)?.nama ?? null,
    lines,
  };
}

export async function listPrs(supabase: SupabaseClient, role: Role, statuses?: PrStatus[]) {
  let q = supabase.from("purchase_requests").select(prSelect(role)).order("created_at", { ascending: false }).limit(200);
  if (statuses) q = q.in("status", statuses);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown as Row[]).map(mapPr);
}

export const prTotal = (pr: Pr) => pr.lines.reduce((s, l) => s + (l.harga ?? 0) * l.qty, 0);
export const OPEN: PrStatus[] = ["diajukan", "diproses", "dipesan", "dikirim", "sebagian"];
