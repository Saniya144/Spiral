import { NextResponse } from "next/server";
import { z } from "zod";
import { isEmailAllowed } from "@/lib/auth";

const Body = z.object({ email: z.string().email() });

/** Friendly pre-check before sign-up / email link: is this email on the beta list? */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Please enter a valid email" }, { status: 400 });
  return NextResponse.json({ allowed: await isEmailAllowed(parsed.data.email) });
}
