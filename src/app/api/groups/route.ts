import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireUser, track } from "@/lib/access";
import { newId, newInviteCode } from "@/lib/ids";
import { listMyGroups } from "@/lib/queries";
import { DEFAULT_THEME, FONTS, isHex, COVER_PRESETS } from "@/lib/theme";

export const GET = handler(async () => {
  const user = await requireUser();
  return NextResponse.json({ groups: await listMyGroups(user.id) });
});

const Body = z.object({
  name: z.string().trim().min(1, "Give your group a name").max(60),
  description: z.string().trim().max(280).optional().default(""),
  background: z.string().optional(),
  font: z.string().optional(),
  coverPreset: z.string().optional(),
});

export const POST = handler(async (req: Request) => {
  const user = await requireUser();
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
  const { name, description, background, font, coverPreset } = parsed.data;
  const db = await getDb();
  const id = newId();
  const theme = {
    ...DEFAULT_THEME,
    background: isHex(background) ? background : DEFAULT_THEME.background,
    font: FONTS.some((f) => f.id === font) ? font! : DEFAULT_THEME.font,
    coverPreset: COVER_PRESETS.some((c) => c.id === coverPreset) ? coverPreset! : DEFAULT_THEME.coverPreset,
  };
  const code = newInviteCode();
  await db.transaction(async (tx) => {
    await tx.insert(schema.groups).values({ id, name, description, createdBy: user.id, theme });
    await tx.insert(schema.memberships).values({ userId: user.id, groupId: id, role: "admin" });
    await tx.insert(schema.invites).values({ id: newId(), groupId: id, code, createdBy: user.id });
  });
  await track("group_created", user.id, { group_id: id });
  return NextResponse.json({ id, inviteCode: code }, { status: 201 });
});
