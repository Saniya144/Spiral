import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireMember, touchGroup, track } from "@/lib/access";
import { newId } from "@/lib/ids";
import { sourceName } from "@/lib/media";
import { ItemBody } from "@/lib/validation";
import { groupMembers, notify } from "@/lib/queries";



/** Share an item — link, upload or manual entry (PRD use case 1). */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id: groupId } = await params;
  const { user } = await requireMember(groupId);
  const parsed = ItemBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
  const d = parsed.data;
  const db = await getDb();

  if (d.imageFileId) {
    const [f] = await db.select().from(schema.files).where(eq(schema.files.id, d.imageFileId)).limit(1);
    if (!f || f.ownerId !== user.id) throw new HttpError(400, "Upload not found");
  }
  // Duplicate check (PRD edge case): same URL already in this group → point at its room.
  if (d.url) {
    const [dupe] = await db
      .select({ id: schema.mediaItems.id })
      .from(schema.mediaItems)
      .where(and(eq(schema.mediaItems.groupId, groupId), eq(schema.mediaItems.url, d.url)))
      .limit(1);
    if (dupe && !(req.headers.get("x-allow-duplicate") === "1")) {
      return NextResponse.json({ error: "Someone already shared this", duplicateOf: dupe.id }, { status: 409 });
    }
  }

  const id = newId();
  const [item] = await db
    .insert(schema.mediaItems)
    .values({
      id,
      groupId,
      sharedBy: user.id,
      url: d.url ?? null,
      title: d.title,
      description: d.description,
      thumbnail: d.thumbnail ?? null,
      imageFileId: d.imageFileId ?? null,
      source: d.source || sourceName(d.url),
      mediaType: d.mediaType,
      note: d.note,
      topics: [...new Set(d.topics)],
      durationMinutes: d.durationMinutes ?? null,
      quickRead: d.quickRead,
      showOnProfile: d.showOnProfile,
    })
    .returning();
  await touchGroup(groupId);
  const members = await groupMembers(groupId);
  await notify(members.map((m) => ({ userId: m.id, actorId: user.id, groupId, itemId: id, kind: "new_item" as const })));
  await track("item_shared", user.id, { group_id: groupId, media_type: d.mediaType, source: item.source, has_note: !!d.note });
  return NextResponse.json(item, { status: 201 });
});
