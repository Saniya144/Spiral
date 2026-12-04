import { NextResponse, type NextRequest } from "next/server";
import { handler, requireMember } from "@/lib/access";
import { feed } from "@/lib/queries";

export const GET = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { user } = await requireMember(id);
  const sp = req.nextUrl.searchParams;
  const data = await feed(id, user.id, {
    type: sp.get("media_type"),
    topic: sp.get("topic"),
    quick: sp.get("quick") === "1",
    sharedBy: sp.get("shared_by"),
    cursor: sp.get("cursor"),
  });
  return NextResponse.json(data);
});
