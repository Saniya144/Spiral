import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { shareAGroup } from "@/lib/access";
import { getDb, schema } from "@/lib/db";
import { Avatar } from "@/components/Avatar";
import { MediaThumb, TypeChip } from "@/components/MediaThumb";

export const metadata = { title: "Profile" };

const { users, memberships, mediaItems, responses, reactions } = schema;

async function interactedItemIds(userId: string, groupIds: string[]) {
  const db = await getDb();
  if (!groupIds.length) return new Set<string>();
  const shared = await db.select({ id: mediaItems.id }).from(mediaItems).where(and(eq(mediaItems.sharedBy, userId), inArray(mediaItems.groupId, groupIds)));
  const responded = await db
    .selectDistinct({ id: responses.itemId })
    .from(responses)
    .innerJoin(mediaItems, eq(mediaItems.id, responses.itemId))
    .where(and(eq(responses.authorId, userId), inArray(mediaItems.groupId, groupIds)));
  const reacted = await db
    .selectDistinct({ id: reactions.targetId })
    .from(reactions)
    .innerJoin(mediaItems, eq(mediaItems.id, reactions.targetId))
    .where(and(eq(reactions.userId, userId), eq(reactions.targetType, "item"), inArray(mediaItems.groupId, groupIds)));
  return new Set([...shared, ...responded, ...reacted].map((r) => r.id));
}

export default async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=/u/${id}`);
  // Profiles are only visible to people in a shared group (PRD §5.6).
  if (!(await shareAGroup(viewer.id, id))) notFound();
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) notFound();
  const isMe = viewer.id === id;

  // groups both people are in — only content from these is shown
  const mine = await db.select({ g: memberships.groupId }).from(memberships).where(eq(memberships.userId, viewer.id));
  const theirs = await db.select({ g: memberships.groupId }).from(memberships).where(eq(memberships.userId, id));
  const shared = mine.map((m) => m.g).filter((g) => theirs.some((t) => t.g === g));

  const sharedItems = shared.length
    ? await db
        .select()
        .from(mediaItems)
        .where(and(eq(mediaItems.sharedBy, id), inArray(mediaItems.groupId, shared), ...(isMe ? [] : [eq(mediaItems.showOnProfile, true)])))
        .orderBy(desc(mediaItems.createdAt))
        .limit(12)
    : [];

  let commonItems: (typeof mediaItems.$inferSelect)[] = [];
  if (!isMe && shared.length) {
    const [a, b] = await Promise.all([interactedItemIds(viewer.id, shared), interactedItemIds(id, shared)]);
    const both = [...a].filter((x) => b.has(x));
    if (both.length) commonItems = await db.select().from(mediaItems).where(inArray(mediaItems.id, both)).orderBy(desc(mediaItems.createdAt)).limit(8);
  }
  const commonInterests = isMe ? [] : user.interests.filter((i) => viewer.interests.some((v) => v.toLowerCase() === i.toLowerCase()));

  // Gentle activity line instead of a score (the metric is still TBD in the brainstorm)
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [activity] = await db
    .select({
      shares: sql<number>`(select count(*)::int from ${mediaItems} where shared_by = ${id} and created_at >= ${since})`,
      written: sql<number>`(select count(*)::int from ${responses} where author_id = ${id} and type = 'text' and created_at >= ${since})`,
      voice: sql<number>`(select count(*)::int from ${responses} where author_id = ${id} and type = 'voice' and created_at >= ${since})`,
    })
    .from(users)
    .where(eq(users.id, id));

  const tints = ["#FBF1C7", "#E9E1FA", "#DDF1E4"];

  return (
    <main className="shell">
      <div className="narrow stack" style={{ gap: 22, paddingTop: 12 }}>
        <section className="card profile-head" style={{ borderTop: `8px solid ${user.accentColor}` }}>
          <Avatar user={user} size={104} />
          <div className="stack" style={{ gap: 8 }}>
            <div className="spread">
              <h1>{user.name || "New friend"}</h1>
              {isMe && (
                <Link href="/me" className="btn soft small">
                  Edit profile
                </Link>
              )}
            </div>
            {user.location && <span className="faint">📍 {user.location}</span>}
            {user.bio && <p>{user.bio}</p>}
            {user.interests.length > 0 && (
              <div className="chips">
                {user.interests.map((i) => (
                  <span key={i} className={`chip static ${commonInterests.includes(i) ? "on" : ""}`}>
                    #{i}
                  </span>
                ))}
              </div>
            )}
            <span className="faint">
              Last 30 days: {activity.shares} shared · {activity.written} written responses · {activity.voice} voice memos
            </span>
          </div>
        </section>

        {(commonInterests.length > 0 || commonItems.length > 0) && (
          <section className="common stack">
            <h2 style={{ fontSize: "1.2rem" }}>🤝 Common ground</h2>
            {commonInterests.length > 0 && (
              <p>
                Both of you are into <strong>{commonInterests.join(", ").replace(/, ([^,]*)$/, " and $1")}</strong>.
              </p>
            )}
            {commonItems.length > 0 && (
              <div className="stack" style={{ gap: 8 }}>
                <span className="muted">You&apos;ve both been in these rooms:</span>
                <div className="chips">
                  {commonItems.map((i) => (
                    <Link key={i.id} href={`/i/${i.id}`} className="chip" style={{ background: "var(--card)" }}>
                      {i.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {user.prompts.length > 0 && (
          <section className="stack">
            {user.prompts.map((p, i) => (
              <div key={p.prompt} className="prompt-card" style={{ ["--tint" as string]: tints[i % 3] }}>
                <div className="q">{p.prompt}</div>
                <div className="a">{p.answer}</div>
              </div>
            ))}
          </section>
        )}

        <section className="stack">
          <h2>Shared media</h2>
          {sharedItems.length ? (
            <div className="group-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 14 }}>
              {sharedItems.map((i) => (
                <Link key={i.id} href={`/i/${i.id}`} className="card stack" style={{ textDecoration: "none", padding: 12, gap: 8 }}>
                  <MediaThumb item={i} style={{ aspectRatio: "16 / 10" }} />
                  <TypeChip id={i.mediaType} />
                  <strong style={{ fontFamily: "var(--font-display)" }}>{i.title}</strong>
                </Link>
              ))}
            </div>
          ) : (
            <p className="muted">Nothing shared {isMe ? "yet" : "in your groups yet"}.</p>
          )}
        </section>
      </div>
    </main>
  );
}
