import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, requireUser } from "@/lib/access";
import { myNotifications } from "@/lib/queries";

export const GET = handler(async () => {
  const user = await requireUser();
  return NextResponse.json({ notifications: await myNotifications(user.id) });
});

/** Mark all as read. */
export const POST = handler(async () => {
  const user = await requireUser();
  const db = await getDb();
  await db
    .update(schema.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
  return NextResponse.json({ ok: true });
});
