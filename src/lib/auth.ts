/**
 * Authentication via Supabase Auth (Google, email + password, email links).
 *
 * Supabase owns sign-in and sessions (cookies). Spiral keeps its own `users`
 * table for profiles; `users.auth_id` links a profile to its Supabase account.
 * The first time someone signs in we create (or link, by email) their profile —
 * but only if they're allowed in during the beta (see isEmailAllowed).
 */
import "server-only";
import { cache } from "react";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { newId } from "./ids";
import { createSupabaseServer } from "./supabase/server";
import { supabaseConfigured } from "./supabase/config";

export type SessionUser = typeof schema.users.$inferSelect;

type AuthIdentity = { authId: string; email: string };

/** The verified Supabase identity behind this request, if any. */
export const getAuthIdentity = cache(async (): Promise<AuthIdentity | null> => {
  if (!supabaseConfigured) return null;
  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub || typeof claims.email !== "string" || !claims.email) return null;
  return { authId: claims.sub, email: claims.email.toLowerCase() };
});

/**
 * Private-beta guest list. With BETA_EMAILS empty/unset, anyone can join.
 * Otherwise allowed: emails on the list, people who already have a profile,
 * and anyone who was sent an email invite to a group.
 */
export async function isEmailAllowed(email: string) {
  const list = (process.env.BETA_EMAILS ?? "")
    .split(/[,;\s]+/) // commas, semicolons, spaces or new lines all work
    .map((e) => e.trim().replace(/^["'<]+|["'>]+$/g, "").toLowerCase())
    .filter(Boolean);
  if (!list.length) return true;
  const e = email.trim().toLowerCase();
  if (list.includes(e)) return true;
  const db = await getDb();
  const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, e)).limit(1);
  if (existing) return true;
  const [invited] = await db
    .select({ id: schema.invites.id })
    .from(schema.invites)
    .where(and(sql`lower(${schema.invites.email}) = ${e}`, isNull(schema.invites.revokedAt)))
    .limit(1);
  return !!invited;
}

/** Find (or create/link) the Spiral profile for a Supabase identity. */
async function ensureProfile(id: AuthIdentity): Promise<{ user: SessionUser | null; denied: boolean }> {
  const db = await getDb();
  const [byAuth] = await db.select().from(schema.users).where(eq(schema.users.authId, id.authId)).limit(1);
  if (byAuth) return { user: byAuth, denied: false };

  // Profile created before Supabase Auth (or by the demo) with the same email → link it.
  const [byEmail] = await db.select().from(schema.users).where(eq(schema.users.email, id.email)).limit(1);
  if (byEmail) {
    if (byEmail.authId && byEmail.authId !== id.authId) return { user: null, denied: true };
    const [linked] = await db.update(schema.users).set({ authId: id.authId }).where(eq(schema.users.id, byEmail.id)).returning();
    return { user: linked, denied: false };
  }

  if (!(await isEmailAllowed(id.email))) return { user: null, denied: true };
  const [created] = await db
    .insert(schema.users)
    .values({ id: newId(), authId: id.authId, email: id.email })
    .onConflictDoNothing()
    .returning();
  if (created) return { user: created, denied: false };
  // lost a race with a parallel request — read it back
  const [again] = await db.select().from(schema.users).where(eq(schema.users.authId, id.authId)).limit(1);
  return { user: again ?? null, denied: !again };
}

/** The signed-in Spiral user for this request (null if signed out or not on the beta list). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const id = await getAuthIdentity();
  if (!id) return null;
  return (await ensureProfile(id)).user;
});

/**
 * Called right after any sign-in (Google, password, email link). Decides where
 * to send the person: onboarding, where they were going, or back to login if
 * they're not on the beta list (in which case we sign them out again).
 */
export async function completeSignIn(next: string | null): Promise<string> {
  const id = await getAuthIdentity();
  if (!id) return "/login?error=auth";
  const { user, denied } = await ensureProfile(id);
  if (!user || denied) {
    const supabase = await createSupabaseServer();
    await supabase.auth.signOut();
    return "/login?error=not_invited";
  }
  const dest = safeNext(next) ?? "/";
  return user.name ? dest : `/welcome?next=${encodeURIComponent(dest)}`;
}

/** Only allow same-site relative redirects. */
export function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
}

export async function signOut() {
  if (!supabaseConfigured) return;
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
}

/** Demo-group button and other dev conveniences: on locally, off in production unless explicitly enabled. */
export function devToolsAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_DEV_TOOLS === "true";
}
