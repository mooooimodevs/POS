"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HOME } from "@/lib/auth";
import { str, type ActionState } from "@/lib/actions";
import type { Role } from "@/lib/types";

const APP_PATHS = ["/dasbor", "/stok", "/permintaan", "/resep", "/bahan", "/supplier", "/pengguna"];

export async function signIn(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email");
  const password = str(fd, "password");
  if (!email || !password) return { error: "Isi email dan kata sandi." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "Email atau kata sandi salah." };

  const { data: profile } = await supabase.from("profiles").select("role, aktif").eq("id", data.user.id).maybeSingle();
  if (!profile || !profile.aktif) {
    await supabase.auth.signOut();
    return { error: "Akun ini belum diberi akses. Hubungi manajer." };
  }

  // Only return to known app paths, never to an arbitrary URL.
  const next = str(fd, "lanjut");
  const safe = APP_PATHS.some((p) => next === p || next.startsWith(p + "/")) ? next : HOME[profile.role as Role];
  redirect(safe);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/masuk");
}
