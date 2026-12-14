import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/** Per-request client acting as the signed-in user, so Row Level Security applies to every query. */
export async function createClient() {
  // cookies() first: it marks the route as request-time, so builds without env still pass.
  const cookieStore = await cookies();
  const env = supabaseEnv();
  if (!env) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi.");
  return createServerClient(env.url, env.key, {
    // supabase-js default fetch fails on some Node builds; the global one works.
    global: { fetch: (...args) => fetch(...args) },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(toSet) {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot set cookies; proxy.ts refreshes the session instead.
        }
      },
    },
  });
}
