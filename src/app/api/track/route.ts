import { NextResponse } from "next/server";
import { handler, HttpError, requireUser, track } from "@/lib/access";

const CLIENT_EVENTS = new Set(["voice_played", "map_opened", "suggestion_clicked"]);

/** Client-side analytics events from the PRD §7 tracking plan. */
export const POST = handler(async (req: Request) => {
  const user = await requireUser();
  const { name, props } = (await req.json().catch(() => ({}))) as { name?: string; props?: Record<string, unknown> };
  if (!name || !CLIENT_EVENTS.has(name)) throw new HttpError(400, "Unknown event");
  await track(name, user.id, props ?? {});
  return NextResponse.json({ ok: true });
});
