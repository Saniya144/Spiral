import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireItemAccess, touchGroup, track } from "@/lib/access";
import { newId } from "@/lib/ids";
import { VOICE_MAX_SECONDS } from "@/lib/media";
import { notify, roomResponses } from "@/lib/queries";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  await requireItemAccess(id);
  return NextResponse.json({ responses: await roomResponses(id) });
});

const Body = z
  .object({
    type: z.enum(["text", "voice"]),
    body: z.string().max(20_000).optional().default(""),
    audioFileId: z.string().optional().nullable(),
    durationSec: z.number().int().min(0).max(VOICE_MAX_SECONDS + 5).optional().nullable(),
    imageFileId: z.string().optional().nullable(),
    parentResponseId: z.string().optional().nullable(),
    isSpoiler: z.boolean().optional().default(false),
  })
  .refine((b) => (b.type === "text" ? b.body.trim().length > 0 || !!b.imageFileId : !!b.audioFileId), "Say something first");

/** Post a text response or voice memo, optionally as a reply (one level deep). */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const { id: itemId } = await params;
  const { user, item } = await requireItemAccess(itemId);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
  const d = parsed.data;
  const db = await getDb();

  for (const fid of [d.audioFileId, d.imageFileId].filter(Boolean) as string[]) {
    const [f] = await db.select().from(schema.files).where(eq(schema.files.id, fid)).limit(1);
    if (!f || f.ownerId !== user.id || f.groupId !== item.groupId) throw new HttpError(400, "Upload not found");
  }

  let parent: typeof schema.responses.$inferSelect | undefined;
  if (d.parentResponseId) {
    [parent] = await db.select().from(schema.responses).where(eq(schema.responses.id, d.parentResponseId)).limit(1);
    if (!parent || parent.itemId !== itemId) throw new HttpError(400, "Can't reply to that");
    // one level of threading: replies to replies attach to the top-level response
    if (parent.parentResponseId) {
      [parent] = await db.select().from(schema.responses).where(eq(schema.responses.id, parent.parentResponseId)).limit(1);
    }
  }

  const [resp] = await db
    .insert(schema.responses)
    .values({
      id: newId(),
      itemId,
      authorId: user.id,
      parentResponseId: parent?.id ?? null,
      type: d.type,
      body: d.body.trim(),
      audioFileId: d.audioFileId ?? null,
      durationSec: d.durationSec ?? null,
      imageFileId: d.imageFileId ?? null,
      isSpoiler: d.isSpoiler,
    })
    .returning();

  await db.update(schema.mediaItems).set({ lastActivityAt: new Date() }).where(eq(schema.mediaItems.id, itemId));
  await touchGroup(item.groupId);
  await notify([
    ...(parent ? [{ userId: parent.authorId, actorId: user.id, groupId: item.groupId, itemId, responseId: resp.id, kind: "reply" as const }] : []),
    { userId: item.sharedBy, actorId: user.id, groupId: item.groupId, itemId, responseId: resp.id, kind: "response_on_mine" as const },
  ]);
  const words = d.body.trim() ? d.body.trim().split(/\s+/).length : 0;
  await track("response_posted", user.id, { item_id: itemId, type: d.type, length: d.type === "voice" ? d.durationSec : words, is_reply: !!parent });
  return NextResponse.json(resp, { status: 201 });
});
