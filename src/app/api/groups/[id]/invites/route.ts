import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireMember } from "@/lib/access";
import { newId, newInviteCode } from "@/lib/ids";
import { sendInviteEmail } from "@/lib/email";
import { getGroup } from "@/lib/queries";

type Ctx = { params: Promise<{ id: string }> };

/** Current active invite link for the group. */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  await requireMember(id);
  const db = await getDb();
  const [inv] = await db
    .select()
    .from(schema.invites)
    .where(and(eq(schema.invites.groupId, id), isNull(schema.invites.revokedAt), isNull(schema.invites.email)))
    .orderBy(desc(schema.invites.createdAt))
    .limit(1);
  return NextResponse.json({ code: inv?.code ?? null });
});

const Body = z.object({ email: z.string().email().optional(), regenerate: z.boolean().optional() });

/**
 * POST {}                → create (or return) the shareable invite link
 * POST {regenerate:true} → revoke old link(s) and mint a new one (admins)
 * POST {email}           → email-specific invite
 */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { user, membership } = await requireMember(id);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new HttpError(400, "Invalid email");
  const db = await getDb();
  if (parsed.data.regenerate) {
    if (membership.role !== "admin") throw new HttpError(403, "Only admins can reset the invite link");
    await db
      .update(schema.invites)
      .set({ revokedAt: new Date() })
      .where(and(eq(schema.invites.groupId, id), isNull(schema.invites.revokedAt), isNull(schema.invites.email)));
  }
  const code = newInviteCode();
  await db.insert(schema.invites).values({ id: newId(), groupId: id, code, createdBy: user.id, email: parsed.data.email ?? null });
  const base = process.env.APP_URL ?? new URL(req.url).origin;
  const link = `${base}/join/${code}`;
  if (parsed.data.email) {
    // Email invites also put this address on the beta guest list (see isEmailAllowed).
    const group = await getGroup(id);
    await sendInviteEmail({ to: parsed.data.email, groupName: group?.name ?? "a group", inviterName: user.name, link });
  }
  return NextResponse.json({ code, link });
});
