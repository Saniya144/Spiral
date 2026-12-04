/** Authorization helpers shared by pages and API routes. Groups are private: members only. */
import "server-only";
import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "./db";
import { getCurrentUser, type SessionUser } from "./auth";
import { newId } from "./ids";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Please sign in");
  return user;
}

export async function getMembership(userId: string, groupId: string) {
  const db = await getDb();
  const [m] = await db
    .select()
    .from(schema.memberships)
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.groupId, groupId)))
    .limit(1);
  return m ?? null;
}

export async function requireMember(groupId: string) {
  const user = await requireUser();
  const membership = await getMembership(user.id, groupId);
  if (!membership) throw new HttpError(404, "Group not found");
  return { user, membership };
}

export async function requireItemAccess(itemId: string) {
  const db = await getDb();
  const [item] = await db.select().from(schema.mediaItems).where(eq(schema.mediaItems.id, itemId)).limit(1);
  if (!item) throw new HttpError(404, "Not found");
  const { user, membership } = await requireMember(item.groupId);
  return { user, membership, item };
}

/** Do two users share at least one group? (profiles are only visible within shared groups) */
export async function shareAGroup(a: string, b: string) {
  if (a === b) return true;
  const db = await getDb();
  const mine = await db
    .select({ g: schema.memberships.groupId })
    .from(schema.memberships)
    .where(eq(schema.memberships.userId, a));
  if (!mine.length) return false;
  const [hit] = await db
    .select({ g: schema.memberships.groupId })
    .from(schema.memberships)
    .where(and(eq(schema.memberships.userId, b), inArray(schema.memberships.groupId, mine.map((m) => m.g))))
    .limit(1);
  return !!hit;
}

/** Wrap a route handler: JSON errors, consistent shape. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
      console.error(err);
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

export async function track(name: string, userId: string | null, props: Record<string, unknown> = {}) {
  try {
    const db = await getDb();
    await db.insert(schema.events).values({ id: newId(), name, userId, props });
  } catch (e) {
    console.warn("track failed", e);
  }
}

export async function touchGroup(groupId: string) {
  const db = await getDb();
  await db.update(schema.groups).set({ lastActivityAt: new Date() }).where(eq(schema.groups.id, groupId));
}
