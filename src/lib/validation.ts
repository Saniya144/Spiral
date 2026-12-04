import { z } from "zod";
import { MEDIA_TYPE_IDS } from "./media";

export const ItemBody = z.object({
  url: z.string().url().optional().nullable(),
  title: z.string().trim().min(1, "Add a title").max(300),
  description: z.string().max(2000).optional().default(""),
  thumbnail: z.string().url().optional().nullable(),
  imageFileId: z.string().optional().nullable(),
  source: z.string().max(120).optional(),
  mediaType: z.enum(MEDIA_TYPE_IDS as [string, ...string[]]),
  note: z.string().max(5000).optional().default(""),
  topics: z.array(z.string().trim().min(1).max(30)).max(6).optional().default([]),
  durationMinutes: z.number().int().positive().max(100_000).optional().nullable(),
  quickRead: z.boolean().optional().default(false),
  showOnProfile: z.boolean().optional().default(true),
});
