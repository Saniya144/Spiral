import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getMembership, handler, HttpError, requireUser, touchGroup, track } from "@/lib/access";
import { groupMembers, notify } from "@/lib/queries";

export const POST = handler(async (req: Request) => {
  const user = await requireUser();
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const clean = (code ?? "").trim().toUpperCase().replace(/.*\/JOIN\//, "");
  if (!clean) throw new HttpError(400, "Enter an invite code");
  const db = await getDb();
  const [inv] = await db
    .select()
    .from(schema.invites)
    .where(and(eq(schema.invites.code, clean), isNull(schema.invites.revokedAt)))
    .limit(1);
  if (!inv) throw new HttpError(404, "That invite code doesn't work anymore — ask a friend for a fresh one");
  if (await getMembership(user.id, inv.groupId)) return NextResponse.json({ groupId: inv.groupId, already: true });
  await db.insert(schema.memberships).values({ userId: user.id, groupId: inv.groupId, role: "member" });
  await touchGroup(inv.groupId);
  const members = await groupMembers(inv.groupId);
  await notify(members.map((m) => ({ userId: m.id, actorId: user.id, groupId: inv.groupId, kind: "member_joined" as const })));
  await track("member_joined", user.id, { group_id: inv.groupId, invite_type: inv.email ? "email" : "link" });
  return NextResponse.json({ groupId: inv.groupId });
});
