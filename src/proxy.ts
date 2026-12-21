/**
 * Runs before every page/API request: refreshes the Supabase session cookie so
 * people stay signed in. (Next.js 16 calls this file "proxy"; it used to be "middleware".)
 */
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  // If Supabase sent someone back to a page other than /auth/callback (it falls back to the
  // Site URL when an address isn't on its Redirect URLs list), forward the sign-in to the callback.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== "/auth/callback" && (searchParams.has("code") || searchParams.has("token_hash") || searchParams.has("error_description"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    if (!url.searchParams.has("next") && pathname !== "/" && pathname !== "/login") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  if (!supabaseConfigured) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Validates the token and refreshes it if it's about to expire.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // everything except static files and images
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|covers/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
