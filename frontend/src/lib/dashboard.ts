import type { SupabaseClient } from "@supabase/supabase-js";
import { num, isoDay } from "./format";
import type { Pr } from "./purchase-requests";
import type { ItemCategory, ItemCost, MovementType, StockPosition } from "./types";

export type Movement = { item_id: string; qty: number; tipe: MovementType; pr_id: string | null; created_at: string };

/** Calendar day in Asia/Jakarta for a timestamp. */
export const dayOf = (ts: string) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

/** Oldest first: the last `n` days including today, as YYYY-MM-DD. */
export const lastDays = (n: number) => Array.from({ length: n }, (_, i) => isoDay(i - n + 1));

export const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });

export async function getMovements(supabase: SupabaseClient, sinceDays: number) {
  const since = new Date(`${isoDay(-sinceDays + 1)}T00:00:00+07:00`).toISOString();
  const { data, error } = await supabase
    .from("stock_movements")
    .select("item_id, qty, tipe, pr_id, created_at")
    .gte("created_at", since)
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map((m): Movement => ({ ...m, qty: num(m.qty) }));
}

/** Rupiah received per movement: the order line's price per base unit times the quantity. */
export function receiptValue(m: Movement, prs: Map<string, Pr>) {
  if (m.tipe !== "terima" || !m.pr_id) return 0;
  const line = prs.get(m.pr_id)?.lines.find((l) => l.item_id === m.item_id);
  if (!line?.harga) return 0;
  return (line.harga / line.faktor) * m.qty;
}

const USED: MovementType[] = ["keluar", "pakai_resep", "rusak"];
export const isUsage = (m: Movement) => USED.includes(m.tipe);

export function sumByDay(days: string[], movements: Movement[], value: (m: Movement) => number) {
  const totals = new Map(days.map((d) => [d, 0]));
  for (const m of movements) {
    const d = dayOf(m.created_at);
    if (totals.has(d)) totals.set(d, totals.get(d)! + value(m));
  }
  return days.map((d) => ({ day: d, value: totals.get(d)! }));
}

export function stockValueByCategory(positions: StockPosition[], costs: Map<string, ItemCost>) {
  const out = new Map<ItemCategory, number>();
  for (const p of positions) {
    const v = p.di_gudang * (costs.get(p.item_id)?.harga_rata ?? 0);
    out.set(p.kategori, (out.get(p.kategori) ?? 0) + v);
  }
  return [...out].sort((a, b) => b[1] - a[1]);
}

/** Items whose last purchase price is more than 2% above the running average. */
export function priceRises(positions: StockPosition[], costs: Map<string, ItemCost>) {
  return positions
    .map((p) => {
      const c = costs.get(p.item_id);
      const rise = c?.harga_terakhir && c.harga_rata ? c.harga_terakhir / c.harga_rata - 1 : 0;
      return { item: p, cost: c, rise };
    })
    .filter((r) => r.rise > 0.02)
    .sort((a, b) => b.rise - a.rise);
}
