import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMembership, track } from "@/lib/access";
import { getGroup, groupMembers, itemWithSharer, markItemSeen, roomResponses, seenBy } from "@/lib/queries";
import { themeVars } from "@/lib/theme";
import { embedFor } from "@/lib/media";
import { timeAgo } from "@/lib/format";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { MediaThumb, TypeChip } from "@/components/MediaThumb";
import { RichText } from "@/components/RichText";
import { ItemReactions } from "./ItemReactions";
import { Room } from "./Room";
import { ItemMenu } from "./ItemMenu";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const item = await itemWithSharer((await params).id);
  return { title: item?.title ?? "Room" };
}

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/i/${id}`);
  const item = await itemWithSharer(id);
  if (!item) notFound();
  const membership = await getMembership(user.id, item.groupId);
  if (!membership) notFound();

  const [group, responses, seen, members] = await Promise.all([getGroup(item.groupId), roomResponses(id), seenBy(id, item.sharedBy), groupMembers(item.groupId)]);
  await markItemSeen(user.id, id);
  if (item.sharedBy !== user.id) await track("item_opened", user.id, { item_id: id });

  const embed = embedFor(item.url);

  return (
    <div className="space" style={themeVars(group!.theme) as React.CSSProperties}>
      <main className="shell">
        <div className="narrow stack" style={{ gap: 20, paddingTop: 12 }}>
          <Link href={`/g/${item.groupId}`} className="btn ghost small" style={{ alignSelf: "flex-start", color: "var(--g-ink)" }}>
            ← {group!.name}
          </Link>

          <article className="card stack" style={{ gap: 16 }}>
            {embed ? (
              <iframe
                className="embed"
                src={embed.src}
                title={item.title}
                style={embed.aspect ? { aspectRatio: embed.aspect } : { height: embed.height }}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
              />
            ) : item.imageFileId ? (
              <img className="room-image" src={`/api/files/${item.imageFileId}`} alt={item.title} />
            ) : null}

            <div className={embed || item.imageFileId ? "stack" : "room-media"} style={{ gap: 14 }}>
              {!embed && !item.imageFileId && <MediaThumb item={item} />}
              <div className="stack" style={{ gap: 10 }}>
                <div className="row" style={{ gap: 8 }}>
                  <TypeChip id={item.mediaType} />
                  {item.quickRead && <span className="tag quick">Quick read</span>}
                  {item.durationMinutes ? <span className="tag">{item.durationMinutes} min</span> : null}
                  {item.topics.map((t) => (
                    <Link key={t} href={`/g/${item.groupId}?topic=${encodeURIComponent(t)}`} className="tag" style={{ textDecoration: "none" }}>
                      #{t}
                    </Link>
                  ))}
                </div>
                <div className="spread" style={{ alignItems: "flex-start" }}>
                  <h1 style={{ fontSize: "1.8rem" }} className="grow">
                    {item.title}
                  </h1>
                  {(item.sharedBy === user.id || membership.role === "admin") && <ItemMenu itemId={id} groupId={item.groupId} />}
                </div>
                {item.url && (
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="faint" style={{ wordBreak: "break-all" }}>
                    {item.source || item.url} ↗
                  </a>
                )}
                {item.description && !item.note && <p className="muted" style={{ fontSize: "0.95rem" }}>{item.description}</p>}
              </div>
            </div>

            <div className="note">
              <div className="row" style={{ gap: 8, marginBottom: 6 }}>
                <Avatar user={item.sharer} size={26} />
                <strong>{item.sharer.name}</strong>
                <span className="faint">shared this {timeAgo(item.createdAt)}</span>
              </div>
              {item.note ? <RichText text={item.note} /> : <p className="muted">No note — what did you make of it?</p>}
            </div>

            <div className="spread">
              <ItemReactions itemId={id} initial={item.reactions} viewerId={user.id} />
              {seen.length > 0 && (
                <span className="row faint" style={{ gap: 6 }}>
                  Seen by <AvatarStack users={seen} size={22} />
                </span>
              )}
            </div>
          </article>

          <Room itemId={id} groupId={item.groupId} viewer={user} initial={responses} members={members.map((m) => ({ id: m.id, name: m.name }))} />
        </div>
      </main>
    </div>
  );
}
