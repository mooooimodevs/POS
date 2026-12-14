"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { fail, str, type ActionState } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types";
import { isDemoUser } from "@/lib/demo";

const ROLES: Role[] = ["manajer", "gudang", "purchasing"];

const DEMO_LOCKED = { error: "Akun demo tidak bisa mengubah daftar pengguna." };

export async function createUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: me } = await requireRole("manajer");
  if (isDemoUser(me.email)) return DEMO_LOCKED;
  const email = str(fd, "email").toLowerCase();
  const nama = str(fd, "nama");
  const password = str(fd, "password");
  const role = str(fd, "role") as Role;
  if (!email || !nama) return { error: "Isi nama dan email." };
  if (!ROLES.includes(role)) return { error: "Pilih role." };
  if (password.length < 8) return { error: "Kata sandi minimal 8 karakter." };

  let admin;
  try {
    admin = createAdminClient();
  } catch (e) {
    return { error: (e as Error).message };
  }
  // Role goes in app_metadata, which only the service role can write; the DB trigger reads it.
  const { error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { role }, user_metadata: { nama },
  });
  if (error) return fail(error, "Gagal membuat akun.");
  revalidatePath("/pengguna");
  return { ok: `Akun ${email} dibuat. Berikan kata sandinya secara langsung, lalu minta diganti.` };
}

export async function updateUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireRole("manajer");
  if (isDemoUser(user.email)) return DEMO_LOCKED;
  const id = str(fd, "id");
  const role = str(fd, "role") as Role;
  const aktif = str(fd, "aktif") === "1";
  if (id === user.id) return { error: "Tidak bisa mengubah role atau menonaktifkan akun sendiri." };
  if (!ROLES.includes(role)) return { error: "Role tidak valid." };

  const { error } = await supabase.from("profiles").update({ role, aktif }).eq("id", id);
  if (error) return fail(error);
  try {
    const admin = createAdminClient();
    await admin.auth.admin.updateUserById(id, { app_metadata: { role }, ban_duration: aktif ? "none" : "876000h" });
  } catch {
    // Profile change alone already removes access via RLS; the auth ban is extra.
  }
  revalidatePath("/pengguna");
  return { ok: "Disimpan." };
}
