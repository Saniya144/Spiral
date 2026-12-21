import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireUser } from "@/lib/access";
import { isHex } from "@/lib/theme";
import { signOut } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

const Body = z.object({
  name: z.string().trim().min(1, "Add your name").max(60).optional(),
  bio: z.string().trim().max(400).optional(),
  accentColor: z.string().refine(isHex).optional(),
  avatarFileId: z.string().nullable().optional(),
  location: z.string().trim().max(80).optional(),
  interests: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  prompts: z.array(z.object({ prompt: z.string().max(120), answer: z.string().trim().max(300) })).max(3).optional(),
});

export const GET = handler(async () => NextResponse.json(await requireUser()));

export const PATCH = handler(async (req: Request) => {
  const user = await requireUser();
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
  const db = await getDb();
  if (parsed.data.avatarFileId) {
    const [f] = await db.select().from(schema.files).where(eq(schema.files.id, parsed.data.avatarFileId)).limit(1);
    if (!f || f.ownerId !== user.id) throw new HttpError(400, "Upload not found");
  }
  const [u] = await db.update(schema.users).set(parsed.data).where(eq(schema.users.id, user.id)).returning();
  return NextResponse.json(u);
});

/** Delete account and all content (PRD security requirement). */
export const DELETE = handler(async () => {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  // Remove the sign-in account too, so the email can't sign back in to an empty profile.
  if (user.authId) await createSupabaseAdmin()?.auth.admin.deleteUser(user.authId);
  await signOut();
  return NextResponse.json({ ok: true });
});
