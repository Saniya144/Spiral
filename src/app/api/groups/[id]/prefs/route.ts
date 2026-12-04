import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireMember } from "@/lib/access";

const Body = z.object({
  newItems: z.boolean(),
  replies: z.boolean(),
  responsesOnMine: z.boolean(),
  digest: z.enum(["off", "daily", "weekly"]),
});

export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { user } = await requireMember(id);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, "Invalid settings");
  const db = await getDb();
  await db
    .update(schema.memberships)
    .set({ notificationPrefs: parsed.data })
    .where(and(eq(schema.memberships.groupId, id), eq(schema.memberships.userId, user.id)));
  return NextResponse.json({ ok: true });
});
