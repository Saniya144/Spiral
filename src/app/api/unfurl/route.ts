import { NextResponse } from "next/server";
import { handler, HttpError, requireUser } from "@/lib/access";
import { unfurl } from "@/lib/unfurl";
import { detectMediaType, sourceName } from "@/lib/media";

export const POST = handler(async (req: Request) => {
  await requireUser();
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  let parsed: URL;
  try {
    parsed = new URL((url ?? "").trim());
  } catch {
    throw new HttpError(400, "That doesn't look like a link");
  }
  try {
    return NextResponse.json(await unfurl(parsed.toString()));
  } catch {
    // Graceful fallback: still suggest a type and source so manual entry is quick.
    return NextResponse.json({
      url: parsed.toString(),
      title: "",
      description: "",
      thumbnail: null,
      source: sourceName(parsed.toString()),
      mediaType: detectMediaType(parsed.toString()),
      durationMinutes: null,
      failed: true,
    });
  }
});
