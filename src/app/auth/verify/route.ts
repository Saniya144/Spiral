import { NextResponse, type NextRequest } from "next/server";
import { consumeLoginToken, setSessionCookie } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const result = token ? await consumeLoginToken(token) : null;
  if (!result) return NextResponse.redirect(new URL("/login?error=expired", req.url));
  await setSessionCookie(result.sessionToken);
  const dest = !result.user.name ? `/welcome${result.next ? `?next=${encodeURIComponent(result.next)}` : ""}` : (result.next ?? "/");
  return NextResponse.redirect(new URL(dest, req.url));
}
