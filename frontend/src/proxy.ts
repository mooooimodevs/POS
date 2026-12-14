import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "@/lib/supabase/env";

/*
  Refreshes the Supabase session cookie and sends signed-out visitors to /masuk.
  Optimistic check only: every page and server action checks the role again, and the
  database enforces access with RLS.
*/
export async function proxy(request: NextRequest) {
  const env = supabaseEnv();
  if (!env) return NextResponse.redirect(new URL("/masuk", request.url));

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.url, env.key, {
    global: { fetch: (...args) => fetch(...args) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const url = new URL("/masuk", request.url);
    url.searchParams.set("lanjut", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/dasbor/:path*", "/stok/:path*", "/permintaan/:path*", "/resep/:path*", "/bahan/:path*", "/supplier/:path*", "/pengguna/:path*"],
};
