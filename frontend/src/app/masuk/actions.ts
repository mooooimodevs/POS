"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HOME } from "@/lib/auth";
import { str, type ActionState } from "@/lib/actions";
import type { Role } from "@/lib/types";
import { demoEmail, demoEnabled } from "@/lib/demo";

const APP_PATHS = ["/dasbor", "/stok", "/permintaan", "/resep", "/bahan", "/supplier", "/pengguna"];

export async function signIn(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email");
  const password = str(fd, "password");
  if (!email || !password) return { error: "Isi email dan kata sandi." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  // 4xx is a rejected login; anything else (status 0, 5xx) means Supabase was not reached.
  if (error && !(error.status && error.status >= 400 && error.status < 500)) {
    return { error: "Tidak bisa menghubungi server. Periksa koneksi, lalu coba lagi." };
  }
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

const DEMO_ROLES: Role[] = ["gudang", "purchasing", "manajer"];

/** Signs in as a shared demo account. The password stays on the server. */
export async function signInDemo(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const role = str(fd, "role") as Role;
  if (!demoEnabled() || !DEMO_ROLES.includes(role)) return { error: "Akun demo tidak tersedia." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: demoEmail(role), password: process.env.DEMO_PASSWORD! });
  if (error) {
    return { error: error.status && error.status < 500 ? "Akun demo belum dibuat. Jalankan seed:users." : "Tidak bisa menghubungi server. Periksa koneksi, lalu coba lagi." };
  }
  redirect(HOME[role]);
}
