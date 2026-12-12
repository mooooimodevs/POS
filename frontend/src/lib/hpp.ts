/*
  HPP per menu from recipe lines and weighted-average ingredient cost.
  cost(line) = qty / (yield% / 100) * price per base unit
  Sub-recipes (e.g. "Bumbu bakar", yields 1000 gram) cost per unit of their output.
*/

export type RecipeLine = {
  id: string;
  menu_id: string;
  item_id: string | null;
  sub_menu_id: string | null;
  qty: number;
  yield_pct: number;
};

export type Menu = {
  id: string;
  nama: string;
  harga_jual: number | null;
  is_sub_resep: boolean;
  hasil_qty: number;
  hasil_satuan: string;
};

export type LineCost = RecipeLine & { grossQty: number; unitCost: number | null; cost: number };

export type MenuCost = {
  total: number;
  /** Cost of one unit of output (per porsi, or per gram for a sub-recipe). */
  perUnit: number;
  lines: LineCost[];
  /** Ingredients with no price yet; HPP is understated while this is non-empty. */
  missing: string[];
};

export function computeCosts(
  menus: Menu[],
  lines: RecipeLine[],
  itemCost: Map<string, number>,
): Map<string, MenuCost> {
  const byMenu = new Map<string, RecipeLine[]>();
  for (const l of lines) byMenu.set(l.menu_id, [...(byMenu.get(l.menu_id) ?? []), l]);
  const menuById = new Map(menus.map((m) => [m.id, m]));
  const memo = new Map<string, MenuCost>();

  function cost(menuId: string, stack: Set<string>): MenuCost {
    const hit = memo.get(menuId);
    if (hit) return hit;
    const menu = menuById.get(menuId);
    if (!menu || stack.has(menuId)) return { total: 0, perUnit: 0, lines: [], missing: ["(resep berputar)"] };
    stack.add(menuId);

    const missing: string[] = [];
    const out: LineCost[] = (byMenu.get(menuId) ?? []).map((l) => {
      const grossQty = l.qty / (l.yield_pct / 100);
      let unitCost: number | null = null;
      if (l.item_id) {
        unitCost = itemCost.get(l.item_id) ?? null;
        if (unitCost === null) missing.push(l.item_id);
      } else if (l.sub_menu_id) {
        const sub = cost(l.sub_menu_id, stack);
        unitCost = sub.perUnit;
        missing.push(...sub.missing);
      }
      return { ...l, grossQty, unitCost, cost: grossQty * (unitCost ?? 0) };
    });

    stack.delete(menuId);
    const total = out.reduce((s, l) => s + l.cost, 0);
    const result = { total, perUnit: total / menu.hasil_qty, lines: out, missing };
    memo.set(menuId, result);
    return result;
  }

  for (const m of menus) cost(m.id, new Set());
  return memo;
}
