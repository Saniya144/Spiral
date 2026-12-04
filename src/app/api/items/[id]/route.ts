import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireItemAccess } from "@/lib/access";
import { ItemBody } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Edit your own share (fix a wrong media type, note, tags…). */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { user, item } = await requireItemAccess(id);
  if (item.sharedBy !== user.id) throw new HttpError(403, "You can only edit what you shared");
  const parsed = ItemBody.partial().safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
  const db = await getDb();
  const [updated] = await db.update(schema.mediaItems).set(parsed.data).where(eq(schema.mediaItems.id, id)).returning();
  return NextResponse.json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { user, item, membership } = await requireItemAccess(id);
  if (item.sharedBy !== user.id && membership.role !== "admin") throw new HttpError(403, "Not allowed");
  const db = await getDb();
  await db.delete(schema.mediaItems).where(eq(schema.mediaItems.id, id));
  return NextResponse.json({ ok: true });
});
