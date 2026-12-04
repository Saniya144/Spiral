import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireItemAccess } from "@/lib/access";

type Ctx = { params: Promise<{ id: string }> };

async function own(id: string) {
  const db = await getDb();
  const [r] = await db.select().from(schema.responses).where(eq(schema.responses.id, id)).limit(1);
  if (!r) throw new HttpError(404, "Not found");
  const { user, membership } = await requireItemAccess(r.itemId);
  return { db, r, user, membership };
}

const Body = z.object({ body: z.string().max(20_000).optional(), isSpoiler: z.boolean().optional() });

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { db, r, user } = await own(id);
  if (r.authorId !== user.id) throw new HttpError(403, "You can only edit your own responses");
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, "Invalid edit");
  const [updated] = await db
    .update(schema.responses)
    .set({ ...parsed.data, ...(parsed.data.body !== undefined ? { editedAt: new Date() } : {}) })
    .where(eq(schema.responses.id, id))
    .returning();
  return NextResponse.json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { db, r, user, membership } = await own(id);
  if (r.authorId !== user.id && membership.role !== "admin") throw new HttpError(403, "Not allowed");
  await db.delete(schema.responses).where(eq(schema.responses.parentResponseId, id));
  await db.delete(schema.responses).where(eq(schema.responses.id, id));
  return NextResponse.json({ ok: true });
});
