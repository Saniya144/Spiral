/** Read-side queries used by server components and GET routes. */
import "server-only";
import { and, desc, eq, inArray, lt, sql, ne } from "drizzle-orm";
import { getDb, schema } from "./db";
import { newId } from "./ids";

const { users, groups, memberships, mediaItems, responses, reactions, itemViews, notifications } = schema;

export type PublicUser = Pick<typeof users.$inferSelect, "id" | "name" | "avatarFileId" | "accentColor" | "bio">;
const publicUserCols = {
  id: users.id,
  name: users.name,
  avatarFileId: users.avatarFileId,
  accentColor: users.accentColor,
  bio: users.bio,
};

export async function listMyGroups(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({ group: groups, role: memberships.role, lastSeenAt: memberships.lastSeenAt })
    .from(memberships)
    .innerJoin(groups, eq(groups.id, memberships.groupId))
    .where(eq(memberships.userId, userId))
    .orderBy(desc(groups.lastActivityAt));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.group.id);
  const members = await db
    .select({ groupId: memberships.groupId, ...publicUserCols })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(inArray(memberships.groupId, ids));
  const counts = await db
    .select({ groupId: mediaItems.groupId, n: sql<number>`count(*)::int` })
    .from(mediaItems)
    .where(inArray(mediaItems.groupId, ids))
    .groupBy(mediaItems.groupId);
  return rows.map((r) => ({
    ...r.group,
    role: r.role,
    hasNew: r.group.lastActivityAt > r.lastSeenAt,
    members: members.filter((m) => m.groupId === r.group.id),
    itemCount: counts.find((c) => c.groupId === r.group.id)?.n ?? 0,
  }));
}

export async function getGroup(groupId: string) {
  const db = await getDb();
  const [g] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
  return g ?? null;
}

export async function groupMembers(groupId: string) {
  const db = await getDb();
  return db
    .select({
      ...publicUserCols,
      role: memberships.role,
      joinedAt: memberships.joinedAt,
      prompts: users.prompts,
      interests: users.interests,
      location: users.location,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.groupId, groupId))
    .orderBy(memberships.joinedAt);
}

export type FeedFilters = { type?: string | null; topic?: string | null; quick?: boolean; sharedBy?: string | null; cursor?: string | null };

export async function feed(groupId: string, viewerId: string, f: FeedFilters = {}, limit = 30) {
  const db = await getDb();
  const conds = [eq(mediaItems.groupId, groupId)];
  if (f.type) conds.push(eq(mediaItems.mediaType, f.type));
  if (f.topic) conds.push(sql`${mediaItems.topics} @> ${JSON.stringify([f.topic])}::jsonb`);
  if (f.quick) conds.push(eq(mediaItems.quickRead, true));
  if (f.sharedBy) conds.push(eq(mediaItems.sharedBy, f.sharedBy));
  if (f.cursor) conds.push(lt(mediaItems.createdAt, new Date(f.cursor)));

  const rows = await db
    .select({
      item: mediaItems,
      sharer: publicUserCols,
      textCount: sql<number>`(select count(*)::int from ${responses} r where r.item_id = ${mediaItems.id} and r.type = 'text')`,
      voiceCount: sql<number>`(select count(*)::int from ${responses} r where r.item_id = ${mediaItems.id} and r.type = 'voice')`,
      seenAt: itemViews.lastSeenAt,
    })
    .from(mediaItems)
    .innerJoin(users, eq(users.id, mediaItems.sharedBy))
    .leftJoin(itemViews, and(eq(itemViews.itemId, mediaItems.id), eq(itemViews.userId, viewerId)))
    .where(and(...conds))
    .orderBy(desc(mediaItems.createdAt)) // chronological — never algorithmic (PRD)
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const rx = await reactionsFor("item", page.map((r) => r.item.id));
  return {
    items: page.map((r) => ({
      ...r.item,
      sharer: r.sharer,
      textCount: r.textCount,
      voiceCount: r.voiceCount,
      isNew: r.item.sharedBy !== viewerId && (!r.seenAt || r.item.lastActivityAt > r.seenAt),
      reactions: rx[r.item.id] ?? [],
    })),
    nextCursor: rows.length > limit ? page[page.length - 1].item.createdAt.toISOString() : null,
  };
}
export type FeedItem = Awaited<ReturnType<typeof feed>>["items"][number];

export type ReactionSummary = { emoji: string; users: { id: string; name: string }[] };

export async function reactionsFor(targetType: "item" | "response", ids: string[]) {
  const out: Record<string, ReactionSummary[]> = {};
  if (!ids.length) return out;
  const db = await getDb();
  const rows = await db
    .select({ targetId: reactions.targetId, emoji: reactions.emoji, userId: users.id, name: users.name })
    .from(reactions)
    .innerJoin(users, eq(users.id, reactions.userId))
    .where(and(eq(reactions.targetType, targetType), inArray(reactions.targetId, ids)))
    .orderBy(reactions.createdAt);
  for (const r of rows) {
    const list = (out[r.targetId] ??= []);
    let entry = list.find((e) => e.emoji === r.emoji);
    if (!entry) list.push((entry = { emoji: r.emoji, users: [] }));
    entry.users.push({ id: r.userId, name: r.name });
  }
  return out;
}

export async function roomResponses(itemId: string) {
  const db = await getDb();
  const rows = await db
    .select({ response: responses, author: publicUserCols })
    .from(responses)
    .innerJoin(users, eq(users.id, responses.authorId))
    .where(eq(responses.itemId, itemId))
    .orderBy(responses.createdAt);
  const rx = await reactionsFor("response", rows.map((r) => r.response.id));
  return rows.map((r) => ({ ...r.response, author: r.author, reactions: rx[r.response.id] ?? [] }));
}
export type RoomResponse = Awaited<ReturnType<typeof roomResponses>>[number];

export async function itemWithSharer(itemId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ item: mediaItems, sharer: publicUserCols })
    .from(mediaItems)
    .innerJoin(users, eq(users.id, mediaItems.sharedBy))
    .where(eq(mediaItems.id, itemId))
    .limit(1);
  if (!row) return null;
  const rx = await reactionsFor("item", [itemId]);
  return { ...row.item, sharer: row.sharer, reactions: rx[itemId] ?? [] };
}

/** "Seen by" — so the sharer knows someone opened their item (PRD cold-start mitigation). */
export async function seenBy(itemId: string, excludeUserId: string) {
  const db = await getDb();
  return db
    .select(publicUserCols)
    .from(itemViews)
    .innerJoin(users, eq(users.id, itemViews.userId))
    .where(and(eq(itemViews.itemId, itemId), ne(itemViews.userId, excludeUserId)));
}

export async function markItemSeen(userId: string, itemId: string) {
  const db = await getDb();
  await db
    .insert(itemViews)
    .values({ userId, itemId, lastSeenAt: new Date() })
    .onConflictDoUpdate({ target: [itemViews.userId, itemViews.itemId], set: { lastSeenAt: new Date() } });
}

export async function markGroupSeen(userId: string, groupId: string) {
  const db = await getDb();
  await db
    .update(memberships)
    .set({ lastSeenAt: new Date() })
    .where(and(eq(memberships.userId, userId), eq(memberships.groupId, groupId)));
}

// ── Notifications ───────────────────────────────────────────
type NotifyKind = (typeof notifications.$inferInsert)["kind"];
export async function notify(rows: { userId: string; actorId: string; groupId: string; itemId?: string; responseId?: string; kind: NotifyKind }[]) {
  const targets = rows.filter((r) => r.userId !== r.actorId);
  if (!targets.length) return;
  const db = await getDb();
  // respect per-group preferences
  const prefs = await db
    .select({ userId: memberships.userId, groupId: memberships.groupId, p: memberships.notificationPrefs })
    .from(memberships)
    .where(inArray(memberships.userId, targets.map((t) => t.userId)));
  const allowed = targets.filter((t) => {
    const p = prefs.find((x) => x.userId === t.userId && x.groupId === t.groupId)?.p;
    if (!p) return false;
    if (t.kind === "new_item") return p.newItems;
    if (t.kind === "reply") return p.replies;
    if (t.kind === "response_on_mine") return p.responsesOnMine;
    return true;
  });
  // de-dupe per user (e.g. a reply on your own item → one notification)
  const seen = new Set<string>();
  const unique = allowed.filter((t) => (seen.has(t.userId) ? false : (seen.add(t.userId), true)));
  if (unique.length) await db.insert(notifications).values(unique.map((t) => ({ id: newId(), ...t })));
}

export async function myNotifications(userId: string, limit = 50) {
  const db = await getDb();
  return db
    .select({
      n: notifications,
      actor: publicUserCols,
      itemTitle: mediaItems.title,
      groupName: groups.name,
    })
    .from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .leftJoin(mediaItems, eq(mediaItems.id, notifications.itemId))
    .leftJoin(groups, eq(groups.id, notifications.groupId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function unreadNotificationCount(userId: string) {
  const db = await getDb();
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`));
  return r?.n ?? 0;
}
