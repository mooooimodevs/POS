import type { SupabaseClient } from "@supabase/supabase-js";
import { num } from "./format";
import { canSeePrices, type ItemCost, type Role, type StockPosition } from "./types";

export async function getPositions(supabase: SupabaseClient, opts: { includeInactive?: boolean } = {}) {
  let q = supabase.from("stock_positions").select("*").order("nama");
  if (!opts.includeInactive) q = q.eq("aktif", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(
    (r): StockPosition => ({
      ...r,
      stok_minimum: num(r.stok_minimum),
      di_gudang: num(r.di_gudang),
      dalam_proses: num(r.dalam_proses),
      dalam_pengiriman: num(r.dalam_pengiriman),
    }),
  );
}

/**
 * Prices per base unit. Not queried at all for roles without access; RLS would
 * return nothing anyway, this keeps intent explicit.
 */
export async function getCosts(supabase: SupabaseClient, role: Role) {
  const map = new Map<string, ItemCost>();
  if (!canSeePrices(role)) return map;
  const { data, error } = await supabase.from("item_costs").select("item_id, harga_rata, harga_terakhir");
  if (error) throw error;
  for (const r of data ?? []) {
    map.set(r.item_id, {
      item_id: r.item_id,
      harga_rata: num(r.harga_rata),
      harga_terakhir: r.harga_terakhir === null ? null : num(r.harga_terakhir),
    });
  }
  return map;
}

type Levels = Pick<StockPosition, "di_gudang" | "dalam_proses" | "dalam_pengiriman" | "stok_minimum">;

export const projected = (p: Levels) => p.di_gudang + p.dalam_proses + p.dalam_pengiriman;

/** Suggested order in base units to bring projected stock back to the minimum. */
export const suggestion = (p: Levels) => Math.max(p.stok_minimum - projected(p), 0);

export type StockFlag = "perlu" | "menunggu" | "aman";
export function stockFlag(p: Levels): StockFlag {
  if (projected(p) < p.stok_minimum) return "perlu";
  if (p.di_gudang < p.stok_minimum) return "menunggu";
  return "aman";
}
