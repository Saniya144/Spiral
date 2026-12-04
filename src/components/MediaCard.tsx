"use client";
import Link from "next/link";
import type { FeedItem } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { Avatar } from "./Avatar";
import { MediaThumb, TypeChip } from "./MediaThumb";
import { Reactions, useDoubleTapHeart, useReactions } from "./Reactions";

type Props = { item: Omit<FeedItem, "createdAt" | "lastActivityAt"> & { createdAt: string | Date }; viewerId: string };

export function MediaCard({ item, viewerId }: Props) {
  const { list, toggle } = useReactions("item", item.id, item.reactions);
  const { onDoubleClick, pop } = useDoubleTapHeart(toggle, list, viewerId);
  const responses = item.textCount + item.voiceCount;
  return (
    <article className="card media-card" onDoubleClick={onDoubleClick} aria-labelledby={`t-${item.id}`}>
      {pop > 0 && (
        <span key={pop} className="heart-pop" aria-hidden="true">
          ❤️
        </span>
      )}
      <Link href={`/i/${item.id}`} tabIndex={-1} aria-hidden="true">
        <MediaThumb item={item} />
      </Link>
      <div className="stack" style={{ gap: 10, minWidth: 0 }}>
        <div className="row" style={{ gap: 8 }}>
          <TypeChip id={item.mediaType} />
          {item.quickRead && <span className="tag quick">Quick read</span>}
          {item.durationMinutes ? <span className="tag">{item.durationMinutes} min</span> : null}
          {item.topics.map((t) => (
            <span key={t} className="tag">
              #{t}
            </span>
          ))}
          {item.isNew && <span className="new-dot" title="New activity" aria-label="New activity" />}
        </div>
        <Link href={`/i/${item.id}`} className="title" id={`t-${item.id}`}>
          {item.title}
        </Link>
        {item.source && <span className="faint">{item.source}</span>}
        {item.note && (
          <div className="note">
            <div className="row" style={{ gap: 8, marginBottom: 4 }}>
              <Avatar user={item.sharer} size={22} />
              <strong style={{ fontSize: "0.85rem" }}>{item.sharer.name}</strong>
              <span className="faint">{timeAgo(item.createdAt)}</span>
            </div>
            <p style={{ display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.note}</p>
          </div>
        )}
        {!item.note && (
          <div className="row faint" style={{ gap: 6 }}>
            <Avatar user={item.sharer} size={20} /> shared by {item.sharer.name} · {timeAgo(item.createdAt)}
          </div>
        )}
        <div className="spread">
          <Link href={`/i/${item.id}`} className="counts" style={{ textDecoration: "none" }}>
            {responses === 0 ? (
              <span>Be the first to respond →</span>
            ) : (
              <>
                {item.textCount > 0 && <span>💬 {item.textCount} written</span>}
                {item.voiceCount > 0 && <span>🎙️ {item.voiceCount} voice</span>}
                <span>Open room →</span>
              </>
            )}
          </Link>
          <Reactions list={list} toggle={toggle} viewerId={viewerId} />
        </div>
      </div>
    </article>
  );
}
