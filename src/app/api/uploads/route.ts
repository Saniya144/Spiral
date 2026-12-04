import { NextResponse } from "next/server";
import { handler, HttpError, requireMember, requireUser } from "@/lib/access";
import { saveUpload, type FileKind } from "@/lib/storage";

const KINDS: FileKind[] = ["avatar", "cover", "photo", "media", "voice", "attachment"];

/** multipart/form-data: file, kind, groupId (required for everything except avatars) */
export const POST = handler(async (req: Request) => {
  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "") as FileKind;
  const groupId = form.get("groupId") ? String(form.get("groupId")) : null;
  if (!(file instanceof File)) throw new HttpError(400, "No file");
  if (!KINDS.includes(kind)) throw new HttpError(400, "Bad kind");
  const user = kind === "avatar" ? await requireUser() : (await requireMember(groupId ?? "")).user;
  const row = await saveUpload({ file, ownerId: user.id, groupId: kind === "avatar" ? null : groupId, kind });
  return NextResponse.json({ id: row.id, url: `/api/files/${row.id}`, mime: row.mime }, { status: 201 });
});
