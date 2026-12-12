"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { fail, numOrNull, str, type ActionState } from "@/lib/actions";

export async function createMenu(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const nama = str(fd, "nama");
  if (!nama) return { error: "Isi nama menu." };
  const sub = fd.get("is_sub_resep") === "1";
  const { data, error } = await supabase.from("menu_items").insert({
    nama,
    is_sub_resep: sub,
    harga_jual: sub ? null : numOrNull(fd, "harga_jual"),
    hasil_qty: sub ? numOrNull(fd, "hasil_qty") ?? 1 : 1,
    hasil_satuan: sub ? str(fd, "hasil_satuan") || "gram" : "porsi",
  }).select("id").single();
  if (error) return fail(error);
  revalidatePath("/resep");
  redirect(`/resep/${data.id}`);
}

export async function updateMenu(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const id = str(fd, "id");
  const nama = str(fd, "nama");
  if (!nama) return { error: "Nama tidak boleh kosong." };
  const sub = fd.get("is_sub_resep") === "1";
  const patch = sub
    ? { nama, hasil_qty: numOrNull(fd, "hasil_qty") ?? 1, hasil_satuan: str(fd, "hasil_satuan") || "gram" }
    : { nama, harga_jual: numOrNull(fd, "harga_jual") };
  const { error } = await supabase.from("menu_items").update(patch).eq("id", id);
  if (error) return fail(error);
  revalidatePath(`/resep/${id}`);
  revalidatePath("/resep");
  return { ok: "Disimpan." };
}

export async function archiveMenu(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const id = str(fd, "id");
  const { count } = await supabase.from("recipe_lines").select("id", { count: "exact", head: true }).eq("sub_menu_id", id);
  if (count) return { error: `Masih dipakai di ${count} resep lain. Hapus dari resep itu dulu.` };
  const { error } = await supabase.from("menu_items").update({ aktif: false }).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/resep");
  redirect("/resep");
}

export async function addLine(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const menuId = str(fd, "menu_id");
  const pick = str(fd, "bahan"); // "item:<id>" or "sub:<id>"
  const qty = numOrNull(fd, "qty");
  const yieldPct = numOrNull(fd, "yield_pct") ?? 100;
  if (!pick) return { error: "Pilih bahan atau sub-resep." };
  if (!qty || qty <= 0) return { error: "Isi jumlah lebih dari 0." };
  if (yieldPct <= 0 || yieldPct > 100) return { error: "Yield harus antara 1 dan 100%." };
  const [kind, refId] = pick.split(":");
  const { error } = await supabase.from("recipe_lines").insert({
    menu_id: menuId,
    item_id: kind === "item" ? refId : null,
    sub_menu_id: kind === "sub" ? refId : null,
    qty,
    yield_pct: yieldPct,
  });
  if (error) return fail(error);
  revalidatePath(`/resep/${menuId}`);
  revalidatePath("/resep");
  return { ok: "Bahan ditambahkan." };
}

export async function deleteLine(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer");
  const menuId = str(fd, "menu_id");
  const { error } = await supabase.from("recipe_lines").delete().eq("id", str(fd, "id")).eq("menu_id", menuId);
  if (error) return fail(error);
  revalidatePath(`/resep/${menuId}`);
  revalidatePath("/resep");
  return null;
}
