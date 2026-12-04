import { NextResponse } from "next/server";
import { z } from "zod";
import { createLoginLink, devLoginAllowed, sendLoginEmail } from "@/lib/auth";
import { handler, HttpError } from "@/lib/access";

const Body = z.object({ email: z.string().email(), next: z.string().optional() });

export const POST = handler(async (req: Request) => {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, "Please enter a valid email");
  const link = await createLoginLink(parsed.data.email, parsed.data.next, new URL(req.url).origin);
  const sent = await sendLoginEmail(parsed.data.email, link);
  // No email provider configured → show the link on screen while in development.
  return NextResponse.json({ sent, devLink: !sent && devLoginAllowed() ? link : undefined });
});
