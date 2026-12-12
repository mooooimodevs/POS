"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { fail, numOrNull, str, type ActionState } from "@/lib/actions";

export async function recordOut(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("gudang", "manajer");
  const itemId = str(fd, "item_id");
  const qty = numOrNull(fd, "qty");
  if (!qty || qty <= 0) return { error: "Isi jumlah lebih dari 0." };
  const tipe = str(fd, "tipe") === "rusak" ? "rusak" : "keluar";
  const { error } = await supabase.rpc("record_stock_out", {
    p_item_id: itemId, p_qty: qty, p_satuan: str(fd, "satuan"), p_tipe: tipe, p_catatan: str(fd, "catatan"),
  });
  if (error) return fail(error);
  revalidatePath(`/stok/${itemId}`);
  revalidatePath("/stok");
  return { ok: tipe === "rusak" ? "Barang rusak/basi dicatat." : "Barang keluar dicatat." };
}

export async function opname(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("gudang", "manajer");
  const itemId = str(fd, "item_id");
  const qty = numOrNull(fd, "qty");
  if (qty === null || qty < 0) return { error: "Isi jumlah fisik (0 atau lebih)." };
  const factor = numOrNull(fd, "faktor") ?? 1;
  const { data, error } = await supabase.rpc("stock_opname", {
    p_item_id: itemId, p_qty_fisik: qty * factor, p_catatan: str(fd, "catatan"),
  });
  if (error) return fail(error);
  revalidatePath(`/stok/${itemId}`);
  revalidatePath("/stok");
  const d = Number(data);
  return { ok: d === 0 ? "Cocok, tidak ada selisih." : `Selisih ${d > 0 ? "+" : ""}${d.toLocaleString("id-ID")} dicatat.` };
}
