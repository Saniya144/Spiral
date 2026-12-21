// Old magic-link sign-in (replaced by Supabase Auth). Safe to delete this file and its folder.
import { NextResponse } from "next/server";

export function GET(req: Request) {
  return NextResponse.redirect(new URL("/login", req.url));
}
export const POST = () => NextResponse.json({ error: "Sign-in has moved — please reload the page." }, { status: 410 });
