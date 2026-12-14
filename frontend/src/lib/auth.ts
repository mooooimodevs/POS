import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { supabaseEnv } from "./supabase/env";
import type { Profile, Role } from "./types";

export const HOME: Record<Role, string> = {
  manajer: "/dasbor",
  purchasing: "/dasbor",
  gudang: "/dasbor",
};

/** Signed-in user + active profile, memoised per request. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("id, nama, role, aktif").eq("id", user.id).maybeSingle();
  const profile = data && data.aktif ? (data as Profile) : null;
  return { supabase, user, profile };
});

/**
 * Gate for pages and server actions. The database enforces the same rules via RLS;
 * this only keeps people off pages that would render empty.
 */
export async function requireRole(...roles: Role[]) {
  if (!supabaseEnv()) redirect("/masuk");
  const s = await getSession();
  if (!s) redirect("/masuk");
  if (!s.profile) redirect("/masuk?e=akses");
  if (roles.length && !roles.includes(s.profile.role)) redirect(HOME[s.profile.role]);
  return { supabase: s.supabase, user: s.user, profile: s.profile };
}
