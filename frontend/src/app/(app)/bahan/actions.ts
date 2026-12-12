"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { fail, numOrNull, str, type ActionState } from "@/lib/actions";

const CATS = ["bahan_baku", "bumbu", "kemasan", "lainnya"];

export async function createItem(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const nama = str(fd, "nama");
  const satuan = str(fd, "satuan_dasar");
  if (!nama || !satuan) return { error: "Isi nama dan satuan dasar." };
  const kategori = CATS.includes(str(fd, "kategori")) ? str(fd, "kategori") : "bahan_baku";
  const { data, error } = await supabase.from("items").insert({
    nama, satuan_dasar: satuan, kategori, sku: str(fd, "sku") || null, stok_minimum: numOrNull(fd, "stok_minimum") ?? 0,
  }).select("id").single();
  if (error) return fail(error, "Gagal menyimpan. SKU mungkin sudah dipakai.");
  const harga = numOrNull(fd, "harga");
  if (harga !== null && harga >= 0) {
    await supabase.from("item_costs").insert({ item_id: data.id, harga_rata: harga, harga_terakhir: harga });
  }
  revalidatePath("/bahan");
  revalidatePath("/stok");
  return { ok: `${nama} ditambahkan.` };
}

export async function updateItem(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const id = str(fd, "item_id");
  if (!id) return { error: "Pilih bahan." };
  const patch: Record<string, unknown> = {};
  const min = numOrNull(fd, "stok_minimum");
  if (min !== null) patch.stok_minimum = min;
  const aktif = str(fd, "aktif");
  if (aktif) patch.aktif = aktif === "1";
  if (Object.keys(patch).length) {
    const { error } = await supabase.from("items").update(patch).eq("id", id);
    if (error) return fail(error);
  }
  const harga = numOrNull(fd, "harga");
  if (harga !== null) {
    if (harga < 0) return { error: "Harga tidak boleh negatif." };
    const { error } = await supabase.from("item_costs").upsert({ item_id: id, harga_rata: harga, updated_at: new Date().toISOString() });
    if (error) return fail(error);
  }
  revalidatePath("/bahan");
  revalidatePath("/stok");
  return { ok: "Bahan diperbarui." };
}

export async function addConversion(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const satuan = str(fd, "satuan");
  const faktor = numOrNull(fd, "faktor");
  if (!satuan || !faktor || faktor <= 0) return { error: "Isi nama satuan dan isinya (lebih dari 0)." };
  const { error } = await supabase.from("unit_conversions").insert({ item_id: str(fd, "item_id"), satuan, faktor });
  if (error) return fail(error, "Gagal menyimpan. Satuan ini mungkin sudah ada.");
  revalidatePath("/bahan");
  return { ok: "Satuan ditambahkan." };
}
