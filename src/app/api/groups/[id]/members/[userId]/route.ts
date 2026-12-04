import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireMember } from "@/lib/access";

type Ctx = { params: Promise<{ id: string; userId: string }> };

/** Leave (yourself) or remove (admin) a member. */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const { id, userId } = await params;
  const { user, membership } = await requireMember(id);
  if (userId !== user.id && membership.role !== "admin") throw new HttpError(403, "Only admins can remove members");
  const db = await getDb();
  if (userId === user.id && membership.role === "admin") {
    const admins = await db
      .select()
      .from(schema.memberships)
      .where(and(eq(schema.memberships.groupId, id), eq(schema.memberships.role, "admin")));
    const others = await db.select().from(schema.memberships).where(eq(schema.memberships.groupId, id));
    if (admins.length === 1 && others.length > 1) {
      // hand admin to the longest-standing member so the group isn't orphaned
      const heir = others.filter((m) => m.userId !== user.id).sort((a, b) => +a.joinedAt - +b.joinedAt)[0];
      await db
        .update(schema.memberships)
        .set({ role: "admin" })
        .where(and(eq(schema.memberships.groupId, id), eq(schema.memberships.userId, heir.userId)));
    }
  }
  await db.delete(schema.memberships).where(and(eq(schema.memberships.groupId, id), eq(schema.memberships.userId, userId)));
  return NextResponse.json({ ok: true });
});

/** Promote/demote (admin only). */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const { id, userId } = await params;
  const { membership } = await requireMember(id);
  if (membership.role !== "admin") throw new HttpError(403, "Admins only");
  const { role } = (await req.json()) as { role?: string };
  if (role !== "admin" && role !== "member") throw new HttpError(400, "Bad role");
  const db = await getDb();
  await db.update(schema.memberships).set({ role }).where(and(eq(schema.memberships.groupId, id), eq(schema.memberships.userId, userId)));
  return NextResponse.json({ ok: true });
});
