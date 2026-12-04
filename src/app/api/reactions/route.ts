import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireItemAccess } from "@/lib/access";
import { newId } from "@/lib/ids";
import { reactionsFor } from "@/lib/queries";

const Body = z.object({
  targetType: z.enum(["item", "response"]),
  targetId: z.string(),
  emoji: z.string().min(1).max(16),
});

/** Toggle an emoji reaction (double-tap = ❤️). Returns the updated summary. */
export const POST = handler(async (req: Request) => {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, "Bad reaction");
  const { targetType, targetId, emoji } = parsed.data;
  const db = await getDb();
  let itemId = targetId;
  if (targetType === "response") {
    const [r] = await db.select().from(schema.responses).where(eq(schema.responses.id, targetId)).limit(1);
    if (!r) throw new HttpError(404, "Not found");
    itemId = r.itemId;
  }
  const { user } = await requireItemAccess(itemId);
  const where = and(
    eq(schema.reactions.targetType, targetType),
    eq(schema.reactions.targetId, targetId),
    eq(schema.reactions.userId, user.id),
    eq(schema.reactions.emoji, emoji),
  );
  const [existing] = await db.select().from(schema.reactions).where(where).limit(1);
  if (existing) await db.delete(schema.reactions).where(where);
  else await db.insert(schema.reactions).values({ id: newId(), targetType, targetId, userId: user.id, emoji });
  const summary = await reactionsFor(targetType, [targetId]);
  return NextResponse.json({ reactions: summary[targetId] ?? [], active: !existing });
});
