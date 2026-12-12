"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { fail, str, type ActionState } from "@/lib/actions";
import type { PrStatus } from "@/lib/types";

const toNum = (v: FormDataEntryValue | null) => {
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export async function createRequest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("gudang", "manajer");
  const items = fd.getAll("item_id");
  const units = fd.getAll("satuan");
  const qtys = fd.getAll("qty");
  const lines = items
    .map((item, i) => ({ item_id: String(item), satuan: String(units[i] ?? ""), qty: toNum(qtys[i] ?? null) }))
    .filter((l) => l.item_id && l.qty !== null);
  if (lines.length === 0) return { error: "Isi minimal satu bahan dengan jumlahnya." };
  if (new Set(lines.map((l) => l.item_id)).size !== lines.length) return { error: "Ada bahan yang dipilih dua kali. Gabungkan jumlahnya." };

  const { data, error } = await supabase.rpc("create_purchase_request", {
    p_tgl_butuh: str(fd, "tgl_butuh") || null,
    p_catatan: str(fd, "catatan"),
    p_lines: lines,
  });
  if (error) return fail(error);
  revalidatePath("/stok");
  revalidatePath("/permintaan");
  redirect(`/permintaan/${data}`);
}

export async function updateOrder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("purchasing", "manajer");
  const prId = str(fd, "pr_id");
  const lineIds = fd.getAll("line_id").map(String);
  const qtys = fd.getAll("qty");
  const prices = fd.getAll("harga");
  const lines = lineIds.map((id, i) => ({ line_id: id, qty: toNum(qtys[i] ?? null), harga: toNum(prices[i] ?? null) }));
  if (lines.some((l) => l.qty === null || l.qty <= 0)) return { error: "Jumlah setiap baris harus lebih dari 0." };

  const { error } = await supabase.rpc("update_order", {
    p_pr_id: prId,
    p_supplier_id: str(fd, "supplier_id") || null,
    p_lines: lines,
  });
  if (error) return fail(error);
  revalidatePath(`/permintaan/${prId}`);
  revalidatePath("/stok");
  return { ok: "Pesanan disimpan." };
}

export async function setStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("purchasing", "manajer", "gudang");
  const prId = str(fd, "pr_id");
  const status = str(fd, "status") as PrStatus;
  const { error } = await supabase.rpc("set_pr_status", {
    p_pr_id: prId,
    p_status: status,
    p_eta: str(fd, "eta") || null,
    p_no_surat_jalan: str(fd, "no_surat_jalan") || null,
  });
  if (error) return fail(error);
  revalidatePath("/permintaan");
  revalidatePath("/stok");
  // The form that sent this unmounts once the status changes, so confirm on the page instead.
  redirect(`/permintaan/${prId}?ok=${status}`);
}

export async function receive(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("gudang", "manajer");
  const prId = str(fd, "pr_id");
  const lineIds = fd.getAll("line_id").map(String);
  const qtys = fd.getAll("qty");
  const lines = lineIds.map((id, i) => ({ line_id: id, qty: toNum(qtys[i] ?? null) ?? 0 }));
  const { data, error } = await supabase.rpc("receive_goods", {
    p_pr_id: prId,
    p_lines: lines,
    p_tutup: fd.get("tutup") === "1",
    p_catatan: str(fd, "catatan"),
  });
  if (error) return fail(error);
  revalidatePath("/permintaan");
  revalidatePath("/stok");
  redirect(`/permintaan/${prId}?ok=${data === "selesai" ? "diterima" : "sebagian"}`);
}
