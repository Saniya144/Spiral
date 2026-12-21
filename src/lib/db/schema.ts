/**
 * Data model — follows PRD §7 "Data model", plus the extra fields from the
 * Brainstorm tab (topic tags, quick-read, duration, profile prompts, interests…).
 */
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type Theme = {
  background: string; // hex
  accent: string; // hex
  font: string; // key from FONTS
  coverPreset?: string | null; // id from cover_art
  coverFileId?: string | null; // uploaded cover
  photos: string[]; // file ids (photo strip)
};

export type ProfilePrompt = { prompt: string; answer: string };

export type NotificationPrefs = {
  newItems: boolean;
  replies: boolean;
  responsesOnMine: boolean;
  digest: "off" | "daily" | "weekly";
};

const now = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: text().primaryKey(),
  /** Supabase Auth user id (auth.users.id) this profile belongs to. */
  authId: text().unique(),
  email: text().notNull().unique(),
  name: text().notNull().default(""),
  avatarFileId: text(),
  bio: text().notNull().default(""),
  accentColor: text().notNull().default("#F4A7B9"),
  location: text().notNull().default(""),
  interests: jsonb().$type<string[]>().notNull().default([]),
  prompts: jsonb().$type<ProfilePrompt[]>().notNull().default([]),
  createdAt: now(),
});

/** Legacy (pre-Supabase Auth) magic-link sessions — no longer used; kept so no data is dropped. */
export const sessions = pgTable("sessions", {
  id: text().primaryKey(), // sha256 of the cookie token
  userId: text()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: now(),
});

export const loginTokens = pgTable("login_tokens", {
  id: text().primaryKey(), // sha256 of the emailed token
  email: text().notNull(),
  next: text(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  usedAt: timestamp({ withTimezone: true }),
  createdAt: now(),
});

export const groups = pgTable("groups", {
  id: text().primaryKey(),
  name: text().notNull(),
  description: text().notNull().default(""),
  createdBy: text().references(() => users.id, { onDelete: "set null" }),
  theme: jsonb().$type<Theme>().notNull(),
  lastActivityAt: now(),
  createdAt: now(),
});

export const memberships = pgTable(
  "memberships",
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: text()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    role: text({ enum: ["admin", "member"] }).notNull().default("member"),
    notificationPrefs: jsonb()
      .$type<NotificationPrefs>()
      .notNull()
      .default({ newItems: true, replies: true, responsesOnMine: true, digest: "off" }),
    lastSeenAt: now(),
    joinedAt: now(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.groupId] })],
);

export const invites = pgTable("invites", {
  id: text().primaryKey(),
  groupId: text()
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  code: text().notNull().unique(),
  email: text(),
  createdBy: text()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  revokedAt: timestamp({ withTimezone: true }),
  createdAt: now(),
});

export const files = pgTable("files", {
  id: text().primaryKey(),
  ownerId: text()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  groupId: text().references(() => groups.id, { onDelete: "cascade" }),
  kind: text({ enum: ["avatar", "cover", "photo", "media", "voice", "attachment"] }).notNull(),
  mime: text().notNull(),
  size: integer().notNull(),
  storageKey: text().notNull(),
  createdAt: now(),
});

export const mediaItems = pgTable(
  "media_items",
  {
    id: text().primaryKey(),
    groupId: text()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    sharedBy: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    url: text(),
    mediaType: text().notNull(),
    title: text().notNull(),
    description: text().notNull().default(""),
    thumbnail: text(), // remote OG image URL
    imageFileId: text(), // uploaded image (art, screenshots…)
    source: text().notNull().default(""),
    note: text().notNull().default(""), // the sharer's "personal reflection blurb"
    topics: jsonb().$type<string[]>().notNull().default([]),
    durationMinutes: integer(),
    quickRead: boolean().notNull().default(false),
    showOnProfile: boolean().notNull().default(true),
    // embedding vector(…) for the media map lands in P1 (pgvector)
    lastActivityAt: now(),
    createdAt: now(),
  },
  (t) => [index("media_items_group_idx").on(t.groupId, t.createdAt)],
);

export const responses = pgTable(
  "responses",
  {
    id: text().primaryKey(),
    itemId: text()
      .notNull()
      .references(() => mediaItems.id, { onDelete: "cascade" }),
    authorId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentResponseId: text(),
    type: text({ enum: ["text", "voice"] }).notNull(),
    body: text().notNull().default(""),
    audioFileId: text(),
    durationSec: integer(),
    imageFileId: text(),
    transcript: text(),
    isSpoiler: boolean().notNull().default(false),
    editedAt: timestamp({ withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("responses_item_idx").on(t.itemId, t.createdAt)],
);

export const reactions = pgTable(
  "reactions",
  {
    id: text().primaryKey(),
    targetType: text({ enum: ["item", "response"] }).notNull(),
    targetId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emoji: text().notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("reactions_unique").on(t.targetType, t.targetId, t.userId, t.emoji)],
);

export const itemViews = pgTable(
  "item_views",
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemId: text()
      .notNull()
      .references(() => mediaItems.id, { onDelete: "cascade" }),
    lastSeenAt: now(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);

export const notifications = pgTable(
  "notifications",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorId: text().references(() => users.id, { onDelete: "cascade" }),
    groupId: text().references(() => groups.id, { onDelete: "cascade" }),
    itemId: text().references(() => mediaItems.id, { onDelete: "cascade" }),
    responseId: text(),
    kind: text({ enum: ["new_item", "reply", "response_on_mine", "member_joined"] }).notNull(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

export const coverArt = pgTable("cover_art", {
  id: text().primaryKey(),
  artistName: text().notNull(),
  artistLink: text(),
  imageUrl: text().notNull(),
  license: text().notNull().default("in-house"),
});

/** Lightweight analytics sink for the PRD §7 tracking plan. */
export const events = pgTable("events", {
  id: text().primaryKey(),
  name: text().notNull(),
  userId: text(),
  props: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  createdAt: now(),
});
