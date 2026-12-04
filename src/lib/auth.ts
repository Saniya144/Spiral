/**
 * Passwordless email (magic-link) auth with database sessions.
 *
 * PRD §7 suggests a managed auth provider (magic link + Google/Apple). This is a
 * small self-contained version so the alpha works with zero accounts to set up;
 * swap for Auth.js / Clerk / Supabase Auth later — only this file and
 * /api/auth/* touch sessions.
 */
import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "./db";
import { newId } from "./ids";

const COOKIE = "spiral_session";
const SESSION_DAYS = 60;
const LINK_MINUTES = 20;

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export type SessionUser = typeof schema.users.$inferSelect;

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sha(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

export async function createLoginLink(email: string, next?: string | null, origin?: string) {
  const db = await getDb();
  const token = crypto.randomBytes(32).toString("base64url");
  await db.insert(schema.loginTokens).values({
    id: sha(token),
    email: email.toLowerCase().trim(),
    next: next && next.startsWith("/") && !next.startsWith("//") ? next : null,
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000),
  });
  const base = process.env.APP_URL ?? origin ?? "http://localhost:3000";
  return `${base}/auth/verify?token=${token}`;
}

/** Consumes a magic-link token, creating the user on first sign-in. */
export async function consumeLoginToken(token: string) {
  const db = await getDb();
  const [row] = await db
    .update(schema.loginTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.loginTokens.id, sha(token)),
        isNull(schema.loginTokens.usedAt),
        gt(schema.loginTokens.expiresAt, new Date()),
      ),
    )
    .returning();
  if (!row) return null;

  let [user] = await db.select().from(schema.users).where(eq(schema.users.email, row.email)).limit(1);
  let isNew = false;
  if (!user) {
    [user] = await db.insert(schema.users).values({ id: newId(), email: row.email }).returning();
    isNew = true;
  }
  const sessionToken = crypto.randomBytes(32).toString("base64url");
  await db.insert(schema.sessions).values({
    id: sha(sessionToken),
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
  });
  return { user, isNew, next: row.next, sessionToken };
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, sha(token)));
  }
  jar.delete(COOKIE);
}

export function devLoginAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_DEV_LOGIN === "true";
}

export async function sendLoginEmail(email: string, link: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n✉️  Sign-in link for ${email}:\n   ${link}\n`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Spiral <onboarding@resend.dev>",
      to: email,
      subject: "Your Spiral sign-in link",
      html: `<p>Hi! Tap below to sign in to Spiral. The link works once and expires in ${LINK_MINUTES} minutes.</p><p><a href="${link}">Sign in to Spiral</a></p>`,
    }),
  });
  if (!res.ok) console.error("Resend error", await res.text());
  return res.ok;
}
