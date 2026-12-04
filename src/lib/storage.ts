/**
 * File storage for images and voice memos.
 *
 * Local disk (./.data/uploads) for the alpha. Files are never public: they're
 * served through /api/files/[id], which checks group membership (PRD §5
 * "no public URLs"). To move to S3/R2, implement put/get against the bucket and
 * have /api/files redirect to a short-lived signed URL.
 */
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { getDb, schema } from "./db";
import { newId } from "./ids";
import { HttpError } from "./access";

const ROOT = path.join(process.cwd(), ".data", "uploads");

export const LIMITS = {
  image: 12 * 1024 * 1024,
  audio: 40 * 1024 * 1024,
};

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];
const AUDIO_PREFIX = "audio/";

export type FileKind = (typeof schema.files.$inferInsert)["kind"];

export async function saveUpload(opts: { file: File; ownerId: string; groupId: string | null; kind: FileKind }) {
  const { file, ownerId, groupId, kind } = opts;
  const mime = (file.type || "application/octet-stream").split(";")[0];
  const isAudio = kind === "voice";
  if (isAudio ? !mime.startsWith(AUDIO_PREFIX) && mime !== "video/webm" && mime !== "video/mp4" : !IMAGE_TYPES.includes(mime)) {
    throw new HttpError(415, isAudio ? "That doesn't look like an audio file" : "Please upload a PNG, JPG, WebP, GIF or AVIF image");
  }
  const max = isAudio ? LIMITS.audio : LIMITS.image;
  if (file.size > max) throw new HttpError(413, `File is too large (max ${Math.round(max / 1024 / 1024)} MB)`);

  const id = newId();
  const key = `${id.slice(0, 2)}/${id}`;
  await fs.mkdir(path.join(ROOT, id.slice(0, 2)), { recursive: true });
  await fs.writeFile(path.join(ROOT, key), Buffer.from(await file.arrayBuffer()));

  const db = await getDb();
  const [row] = await db
    .insert(schema.files)
    .values({ id, ownerId, groupId, kind, mime: isAudio && mime.startsWith("video/") ? mime.replace("video", "audio") : mime, size: file.size, storageKey: key })
    .returning();
  return row;
}

export async function readStored(storageKey: string) {
  return fs.readFile(path.join(ROOT, storageKey));
}
