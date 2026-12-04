import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireMember, track } from "@/lib/access";
import { COVER_PRESETS, FONTS, inkFor, isHex } from "@/lib/theme";

const Body = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(280).optional(),
  background: z.string().refine(isHex).optional(),
  accent: z.string().refine(isHex).optional(),
  font: z.string().refine((f) => FONTS.some((x) => x.id === f)).optional(),
  coverPreset: z.string().refine((c) => COVER_PRESETS.some((x) => x.id === c)).nullable().optional(),
  coverFileId: z.string().nullable().optional(),
  photos: z.array(z.string()).max(8).optional(),
});

/**
 * Update the group home style. Any member can decorate (PRD open question —
 * flip ADMIN_ONLY to true to restrict).
 */
const ADMIN_ONLY = false;

export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { user, membership } = await requireMember(id);
  if (ADMIN_ONLY && membership.role !== "admin") throw new HttpError(403, "Only admins can restyle this space");
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, "Invalid style settings");
  const { name, description, ...style } = parsed.data;
  if (style.background && !inkFor(style.background).passes) {
    throw new HttpError(422, "That background makes text hard to read — try a lighter or darker shade");
  }
  const db = await getDb();
  const [g] = await db.select().from(schema.groups).where(eq(schema.groups.id, id)).limit(1);
  // uploaded files must belong to this group
  const fileIds = [style.coverFileId, ...(style.photos ?? [])].filter(Boolean) as string[];
  for (const fid of fileIds) {
    const [f] = await db.select().from(schema.files).where(eq(schema.files.id, fid)).limit(1);
    if (!f || f.groupId !== id) throw new HttpError(400, "Image not found");
  }
  const theme = { ...g.theme, ...style };
  if (style.coverFileId) theme.coverPreset = null;
  if (style.coverPreset) theme.coverFileId = null;
  const [updated] = await db
    .update(schema.groups)
    .set({ theme, ...(name ? { name } : {}), ...(description !== undefined ? { description } : {}) })
    .where(eq(schema.groups.id, id))
    .returning();
  await track("theme_updated", user.id, { group_id: id, fields_changed: Object.keys(parsed.data) });
  return NextResponse.json(updated);
});
