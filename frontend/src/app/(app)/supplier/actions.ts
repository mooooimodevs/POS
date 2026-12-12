"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { fail, str, type ActionState } from "@/lib/actions";

export async function createSupplier(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("manajer", "purchasing");
  const nama = str(fd, "nama");
  if (!nama) return { error: "Isi nama supplier." };
  const { error } = await supabase.from("suppliers").insert({ nama, kontak: str(fd, "kontak") || null });
  if (error) return fail(error);
  revalidatePath("/supplier");
  return { ok: `${nama} ditambahkan.` };
}
