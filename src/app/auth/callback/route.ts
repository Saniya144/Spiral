/**
 * Where Google sign-in and email links (confirm email, magic link, password
 * reset) land. Turns the one-time code into a session, then completeSignIn
 * decides where to go next.
 */
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/supabase/server";
import { completeSignIn, safeNext } from "@/lib/auth";

const RESET_COOKIE = "spiral_reset";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const next = safeNext(sp.get("next"));
  const fail = (code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, req.url));

  if (sp.get("error")) return fail(sp.get("error_code") === "otp_expired" ? "expired" : "auth");

  const supabase = await createSupabaseServer();
  const code = sp.get("code");
  const tokenHash = sp.get("token_hash");
  const type = sp.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // Most common cause: the link was opened in a different browser than the one that asked for it.
    if (error) return fail(error.message.toLowerCase().includes("verifier") ? "other_browser" : "expired");
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail("expired");
  } else {
    return fail("auth");
  }

  // Password reset links: go straight to "choose a new password". We recognise them by the
  // link itself, by a marker the login page leaves when a reset is requested, or by the session.
  const { data } = await supabase.auth.getClaims();
  const amr = (data?.claims?.amr ?? []) as ({ method?: string } | string)[];
  const viaRecovery = amr.some((m) => (typeof m === "string" ? m : m.method) === "recovery");
  if (type === "recovery" || next === "/reset-password" || req.cookies.get(RESET_COOKIE) || viaRecovery) {
    const res = NextResponse.redirect(new URL("/reset-password", req.url));
    res.cookies.delete(RESET_COOKIE);
    return res;
  }
  return NextResponse.redirect(new URL(await completeSignIn(next), req.url));
}
