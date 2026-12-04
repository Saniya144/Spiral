import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getMembership, handler, HttpError, requireUser, shareAGroup } from "@/lib/access";
import { readStored } from "@/lib/storage";

/** Access-controlled file serving — no public URLs (PRD security). Supports Range for audio scrubbing. */
export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const user = await requireUser();
  const db = await getDb();
  const [f] = await db.select().from(schema.files).where(eq(schema.files.id, id)).limit(1);
  if (!f) throw new HttpError(404, "Not found");
  const allowed = f.groupId ? !!(await getMembership(user.id, f.groupId)) : await shareAGroup(user.id, f.ownerId);
  if (!allowed) throw new HttpError(404, "Not found");

  const buf = await readStored(f.storageKey);
  const headers: Record<string, string> = {
    "Content-Type": f.mime,
    "Cache-Control": "private, max-age=86400",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  };
  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), buf.length - 1) : buf.length - 1;
    return new Response(new Uint8Array(buf.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${buf.length}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(buf), { headers: { ...headers, "Content-Length": String(buf.length) } });
});
