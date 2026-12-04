"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { REACTION_EMOJI } from "@/lib/media";
import { initials } from "@/lib/format";
import type { ReactionSummary } from "@/lib/queries";

/**
 * Emoji reactions. Deliberately no numbers (PRD: "no likes counts") — you see
 * who reacted as tiny initials instead.
 */
export function useReactions(targetType: "item" | "response", targetId: string, initial: ReactionSummary[]) {
  const [list, setList] = useState(initial);
  const toggle = async (emoji: string) => {
    try {
      const res = await api<{ reactions: ReactionSummary[] }>("/api/reactions", { body: { targetType, targetId, emoji } });
      setList(res.reactions);
    } catch {
      /* silent — reactions are low stakes */
    }
  };
  return { list, toggle };
}

export function Reactions({
  list,
  toggle,
  viewerId,
}: {
  list: ReactionSummary[];
  toggle: (emoji: string) => void;
  viewerId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="reactions">
      {list.map((r) => {
        const mine = r.users.some((u) => u.id === viewerId);
        return (
          <button
            key={r.emoji}
            type="button"
            className={`rx ${mine ? "mine" : ""}`}
            onClick={() => toggle(r.emoji)}
            title={r.users.map((u) => u.name || "Someone").join(", ")}
            aria-pressed={mine}
            aria-label={`${r.emoji} from ${r.users.map((u) => u.name).join(", ")}`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="who" aria-hidden="true">
              {r.users.slice(0, 3).map((u) => (
                <span key={u.id}>{initials(u.name)}</span>
              ))}
            </span>
          </button>
        );
      })}
      <span className="rx-picker">
        <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => setOpen((o) => !o)} aria-label="Add reaction" aria-expanded={open}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01" />
          </svg>
        </button>
        {open && (
          <span className="rx-menu" onMouseLeave={() => setOpen(false)}>
            {REACTION_EMOJI.map((e) => (
              <button
                type="button"
                key={e}
                onClick={() => {
                  toggle(e);
                  setOpen(false);
                }}
                aria-label={`React ${e}`}
              >
                {e}
              </button>
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

/** Double-tap / double-click anywhere on a surface to ❤️ it. */
export function useDoubleTapHeart(toggle: (emoji: string) => void, list: ReactionSummary[], viewerId: string) {
  const [pop, setPop] = useState(0);
  const onDoubleClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a,button,input,textarea,audio,iframe")) return;
    const already = list.find((r) => r.emoji === "❤️")?.users.some((u) => u.id === viewerId);
    if (!already) toggle("❤️");
    setPop((p) => p + 1);
  };
  return { onDoubleClick, pop };
}
