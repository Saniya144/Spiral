import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMembership } from "@/lib/access";
import { feed, getGroup, groupMembers, markGroupSeen } from "@/lib/queries";
import { getDb, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import { coverSrc, themeVars } from "@/lib/theme";
import { MEDIA_TYPES } from "@/lib/media";
import { MediaCard } from "@/components/MediaCard";
import { Avatar } from "@/components/Avatar";
import { ShareButton } from "./ShareButton";

type SP = { type?: string; topic?: string; quick?: string; by?: string };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const g = await getGroup((await params).id);
  return { title: g?.name ?? "Group" };
}

const MAP_THRESHOLD = 10;

export default async function GroupHome({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/g/${id}`);
  const membership = await getMembership(user.id, id);
  const group = membership ? await getGroup(id) : null;
  if (!group) notFound();

  const [members, page, allTopics] = await Promise.all([
    groupMembers(id),
    feed(id, user.id, { type: sp.type, topic: sp.topic, quick: sp.quick === "1", sharedBy: sp.by }),
    (async () => {
      const db = await getDb();
      const rows = await db.select({ topics: schema.mediaItems.topics }).from(schema.mediaItems).where(eq(schema.mediaItems.groupId, id));
      const counts = new Map<string, number>();
      rows.flatMap((r) => r.topics).forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
      return { topics: [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t), total: rows.length };
    })(),
  ]);
  await markGroupSeen(user.id, id);

  const filtered = !!(sp.type || sp.topic || sp.quick || sp.by);
  const href = (patch: Partial<SP>) => {
    const next = { ...sp, ...patch };
    const q = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
    return `/g/${id}${q ? `?${q}` : ""}`;
  };
  const byMember = sp.by ? members.find((m) => m.id === sp.by) : null;

  return (
    <div className="space" style={themeVars(group.theme) as React.CSSProperties}>
      <main className="shell">
        <div className="space-cover" style={{ backgroundImage: `url(${coverSrc(group.theme)})` }} />
        <header className="space-head stack" style={{ gap: 10 }}>
          <h1>{group.name}</h1>
          {group.description && <p className="muted">{group.description}</p>}
          <div className="row" style={{ justifyContent: "center", marginTop: 6 }}>
            <ShareButton groupId={id} />
            <Link href={`/g/${id}/customize`} className="btn soft">
              🎨 Decorate
            </Link>
            <Link href={`/g/${id}/settings`} className="btn soft">
              👋 Invite & settings
            </Link>
          </div>
        </header>

        {group.theme.photos.length > 0 && (
          <div className="photo-strip" aria-label="Group photos">
            {group.theme.photos.map((p) => (
              <img key={p} src={`/api/files/${p}`} alt="" />
            ))}
          </div>
        )}

        <div className="space-grid">
          <section aria-labelledby="collection">
            <h2 className="section-title" id="collection">
              {byMember ? `Shared by ${byMember.name}` : "Everything we've shared"}
            </h2>
            <div className="filters">
              <nav className="chips" aria-label="Filter by media type">
                <Link href={href({ type: undefined })} className={`chip ${!sp.type ? "on" : ""}`}>
                  All
                </Link>
                {MEDIA_TYPES.map((t) => (
                  <Link key={t.id} href={href({ type: sp.type === t.id ? undefined : t.id })} className={`chip ${sp.type === t.id ? "on" : ""}`} style={{ ["--tint" as string]: t.tint }}>
                    {t.emoji} {t.label}
                  </Link>
                ))}
              </nav>
              {(
                <nav className="chips" aria-label="Filter by topic">
                  <Link href={href({ quick: sp.quick ? undefined : "1" })} className={`chip ${sp.quick ? "on" : ""}`} style={{ ["--tint" as string]: "var(--mint)" }}>
                    ⚡ Quick reads
                  </Link>
                  {allTopics.topics.map((t) => (
                    <Link key={t} href={href({ topic: sp.topic === t ? undefined : t })} className={`chip ${sp.topic === t ? "on" : ""}`}>
                      #{t}
                    </Link>
                  ))}
                  {filtered && (
                    <Link href={`/g/${id}`} className="chip" style={{ ["--tint" as string]: "transparent" }}>
                      ✕ Clear
                    </Link>
                  )}
                </nav>
              )}
            </div>

            {page.items.length ? (
              <div className="feed">
                {page.items.map((item) => (
                  <MediaCard key={item.id} item={item} viewerId={user.id} />
                ))}
              </div>
            ) : (
              <div className="empty stack" style={{ alignItems: "center" }}>
                <span style={{ fontSize: "2.4rem" }}>🌱</span>
                {filtered ? (
                  <p>Nothing matches those filters yet.</p>
                ) : (
                  <>
                    <p>Nothing here yet. Share the thing you can&apos;t stop thinking about.</p>
                    <ShareButton groupId={id} />
                  </>
                )}
              </div>
            )}
            {page.nextCursor && <p className="faint" style={{ textAlign: "center", marginTop: 16 }}>Showing the 30 most recent. (Paging comes next.)</p>}
          </section>

          <aside className="side">
            <section className="card stack" aria-labelledby="people">
              <h2 className="section-title" id="people" style={{ marginBottom: 0 }}>
                Who&apos;s here
              </h2>
              <div className="stack" style={{ gap: 2 }}>
                {members.map((m) => (
                  <Link key={m.id} href={`/u/${m.id}`} className="member">
                    <Avatar user={m} size={40} />
                    <div className="grow">
                      <div className="row" style={{ gap: 6 }}>
                        <strong>{m.name || "New friend"}</strong>
                        {m.role === "admin" && <span className="tag">admin</span>}
                      </div>
                      {m.bio && <p style={{ fontSize: "0.88rem", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{m.bio}</p>}
                      {m.prompts[0] && <p className="prompt">“{m.prompts[0].answer}”</p>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            <section className="card map-teaser stack" aria-labelledby="map">
              <h2 className="section-title" id="map" style={{ marginBottom: 0 }}>
                🗺️ Media map
              </h2>
              {allTopics.total >= MAP_THRESHOLD ? (
                <p className="muted">Your map is ready to grow — it&apos;s coming in the next build.</p>
              ) : (
                <>
                  <p className="muted" style={{ fontSize: "0.92rem" }}>
                    A soft, bubbly map of everything you&apos;ve explored unlocks at {MAP_THRESHOLD} shares.
                  </p>
                  <div className="progress" aria-label={`${allTopics.total} of ${MAP_THRESHOLD} shares`}>
                    <span style={{ width: `${(allTopics.total / MAP_THRESHOLD) * 100}%` }} />
                  </div>
                  <span className="faint">
                    {allTopics.total} / {MAP_THRESHOLD}
                  </span>
                </>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
