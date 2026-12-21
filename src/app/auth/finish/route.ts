/** After an email + password sign-in in the browser: set up the profile and route onward. */
import { NextResponse, type NextRequest } from "next/server";
import { completeSignIn } from "@/lib/auth";

export async function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(await completeSignIn(req.nextUrl.searchParams.get("next")), req.url));
}
