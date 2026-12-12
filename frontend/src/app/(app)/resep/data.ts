import type { SupabaseClient } from "@supabase/supabase-js";
import { getCosts } from "@/lib/data";
import { num } from "@/lib/format";
import { computeCosts, type Menu, type RecipeLine } from "@/lib/hpp";

/** Manajer only; RLS returns nothing for other roles. */
export async function getRecipeData(supabase: SupabaseClient) {
  const [menuRes, lineRes, costs, itemRes] = await Promise.all([
    supabase.from("menu_items").select("id, nama, harga_jual, is_sub_resep, hasil_qty, hasil_satuan").eq("aktif", true).order("nama"),
    supabase.from("recipe_lines").select("id, menu_id, item_id, sub_menu_id, qty, yield_pct"),
    getCosts(supabase, "manajer"),
    supabase.from("items").select("id, nama, satuan_dasar").order("nama"),
  ]);
  if (menuRes.error) throw menuRes.error;
  if (lineRes.error) throw lineRes.error;

  const menus: Menu[] = (menuRes.data ?? []).map((m) => ({
    ...m,
    harga_jual: m.harga_jual === null ? null : num(m.harga_jual),
    hasil_qty: num(m.hasil_qty),
  }));
  const lines: RecipeLine[] = (lineRes.data ?? []).map((l) => ({ ...l, qty: num(l.qty), yield_pct: num(l.yield_pct) }));
  const priceMap = new Map([...costs].map(([id, c]) => [id, c.harga_rata]));
  const items = (itemRes.data ?? []) as { id: string; nama: string; satuan_dasar: string }[];
  return { menus, lines, items, costs: computeCosts(menus, lines, priceMap), priceMap };
}
