"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast, upload } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import type { RoomResponse } from "@/lib/queries";
import { Avatar } from "@/components/Avatar";
import { RichText } from "@/components/RichText";
import { Reactions, useDoubleTapHeart, useReactions } from "@/components/Reactions";
import { VoicePlayer } from "@/components/VoicePlayer";
import { RecordingPreview, VoiceRecorder, type Recording } from "@/components/VoiceRecorder";

type Viewer = { id: string; name: string; avatarFileId: string | null; accentColor: string };
type Resp = Omit<RoomResponse, "createdAt" | "editedAt"> & { createdAt: string | Date; editedAt: string | Date | null };

/** Discussion room: one stream of text + voice, Slack-style one-level threads. */
export function Room({ itemId, groupId, viewer, initial }: { itemId: string; groupId: string; viewer: Viewer; initial: Resp[]; members: { id: string; name: string }[] }) {
  const router = useRouter();
  const [responses, setResponses] = useState<Resp[]>(initial);
  const [replyTo, setReplyTo] = useState<Resp | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const refresh = useCallback(async () => {
    const r = await api<{ responses: Resp[] }>(`/api/items/${itemId}/responses`);
    setResponses(r.responses);
    router.refresh();
  }, [itemId, router]);

  // Gentle polling so a room feels alive without websockets (good enough for the alpha).
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && api<{ responses: Resp[] }>(`/api/items/${itemId}/responses`).then((r) => setResponses(r.responses)).catch(() => {}), 20_000);
    return () => clearInterval(t);
  }, [itemId]);

  const top = responses.filter((r) => !r.parentResponseId);
  const repliesOf = (id: string) => responses.filter((r) => r.parentResponseId === id);

  const startReply = (r: Resp) => {
    setReplyTo(r.parentResponseId ? (responses.find((x) => x.id === r.parentResponseId) ?? r) : r);
    setTimeout(() => composerRef.current?.focus(), 0);
  };

  return (
    <section className="stack" style={{ gap: 18 }} aria-labelledby="discussion">
      <h2 className="section-title" id="discussion" style={{ color: "var(--g-ink)", marginBottom: 0 }}>
        The conversation {responses.length > 0 && <span style={{ fontSize: "0.9rem", opacity: 0.7 }}>· {responses.length}</span>}
      </h2>
      {top.length === 0 && (
        <div className="empty">
          <p>No responses yet. Start it off — a voice memo is fine, so is a single sentence.</p>
        </div>
      )}
      <div className="responses">
        {top.map((r) => {
          const replies = repliesOf(r.id);
          return (
            <ResponseView key={r.id} r={r} viewer={viewer} onReply={startReply} onChanged={refresh}>
              {replies.length > 0 && (
                <div className="thread" aria-label={`${replies.length} replies`}>
                  {replies.map((c) => (
                    <ResponseView key={c.id} r={c} viewer={viewer} onReply={startReply} onChanged={refresh} small />
                  ))}
                </div>
              )}
            </ResponseView>
          );
        })}
      </div>
      <Composer itemId={itemId} groupId={groupId} viewer={viewer} replyTo={replyTo} clearReply={() => setReplyTo(null)} onPosted={refresh} textRef={composerRef} />
    </section>
  );
}

function ResponseView({ r, viewer, onReply, onChanged, small, children }: { r: Resp; viewer: Viewer; onReply: (r: Resp) => void; onChanged: () => void; small?: boolean; children?: React.ReactNode }) {
  const { list, toggle } = useReactions("response", r.id, r.reactions);
  const { onDoubleClick, pop } = useDoubleTapHeart(toggle, list, viewer.id);
  const [revealed, setRevealed] = useState(r.authorId === viewer.id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(r.body);
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const mine = r.authorId === viewer.id;
  const hidden = r.isSpoiler && !revealed;

  // "Reply by pulling a message" — drag a bubble right to reply (touch or mouse).
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button,a,input,textarea,audio")) return;
    drag.current = { x: e.clientX, y: e.clientY, active: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    if (!d.active && Math.abs(e.clientY - d.y) > 12) return (drag.current = null);
    if (mx > 8) d.active = true;
    if (d.active) setDx(Math.min(Math.max(mx, 0), 90));
  };
  const onPointerUp = () => {
    if (drag.current?.active && dx > 60) onReply(r);
    drag.current = null;
    setDx(0);
  };

  return (
    <div className="response" onDoubleClick={onDoubleClick}>
      <Avatar user={r.author} size={small ? 30 : 40} />
      <div style={{ minWidth: 0, position: "relative" }}>
        <span className="swipe-hint" style={{ opacity: dx / 60 }} aria-hidden="true">
          ↩︎
        </span>
        <div
          className={`bubble ${r.type === "voice" ? "voice" : ""}`}
          style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {pop > 0 && (
            <span key={pop} className="heart-pop" style={{ fontSize: "2.6rem" }} aria-hidden="true">
              ❤️
            </span>
          )}
          <div className="meta">
            <strong>{r.author.name}</strong>
            <span className="faint">
              {timeAgo(r.createdAt)}
              {r.editedAt ? " · edited" : ""}
            </span>
            {r.isSpoiler && <span className="spoiler-label">spoiler</span>}
          </div>
          <div className={hidden ? "spoiler" : ""} onClick={() => hidden && setRevealed(true)} role={hidden ? "button" : undefined} tabIndex={hidden ? 0 : undefined} aria-label={hidden ? "Spoiler hidden — tap to reveal" : undefined} onKeyDown={(e) => hidden && e.key === "Enter" && setRevealed(true)}>
            {r.type === "voice" && r.audioFileId && <VoicePlayer src={`/api/files/${r.audioFileId}`} duration={r.durationSec} onListened={(pct) => api("/api/track", { body: { name: "voice_played", props: { response_id: r.id, pct: Math.round(pct * 100) } } }).catch(() => {})} />}
            {editing ? (
              <div className="stack" style={{ gap: 8, marginTop: 6 }}>
                <textarea className="textarea" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
                <div className="row">
                  <button
                    className="btn small"
                    onClick={async () => {
                      await api(`/api/responses/${r.id}`, { method: "PATCH", body: { body: draft } });
                      setEditing(false);
                      onChanged();
                    }}
                  >
                    Save
                  </button>
                  <button className="btn ghost small" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              r.body && <RichText text={r.body} className={r.type === "voice" ? "faint" : ""} />
            )}
            {r.imageFileId && <img className="attach-img" src={`/api/files/${r.imageFileId}`} alt="Attached image" />}
          </div>
        </div>
        <div className="row" style={{ gap: 2, marginTop: 4 }}>
          <Reactions list={list} toggle={toggle} viewerId={viewer.id} />
          <button className="btn ghost small" onClick={() => onReply(r)}>
            Reply
          </button>
          {mine && r.type === "text" && !editing && (
            <button className="btn ghost small" onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
          {mine && (
            <button
              className="btn ghost small"
              onClick={async () => {
                if (!confirm(r.parentResponseId ? "Delete this reply?" : "Delete this response (and its replies)?")) return;
                await api(`/api/responses/${r.id}`, { method: "DELETE" });
                onChanged();
              }}
            >
              Delete
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

function Composer({
  itemId,
  groupId,
  viewer,
  replyTo,
  clearReply,
  onPosted,
  textRef,
}: {
  itemId: string;
  groupId: string;
  viewer: Viewer;
  replyTo: Resp | null;
  clearReply: () => void;
  onPosted: () => Promise<void>;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const draftKey = `spiral:draft:${itemId}`;
  const [text, setText] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [image, setImage] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  // Drafts survive reloads (Brainstorm: "facilitating message drafts").
  useEffect(() => {
    try {
      setText(localStorage.getItem(draftKey) ?? "");
    } catch {}
  }, [draftKey]);
  useEffect(() => {
    try {
      if (text) localStorage.setItem(draftKey, text);
      else localStorage.removeItem(draftKey);
    } catch {}
  }, [text, draftKey]);

  const wrap = (before: string, after = before) => {
    const el = textRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const next = text.slice(0, s) + before + text.slice(s, e) + after + text.slice(e);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, e + before.length);
    });
  };
  const prefixLines = (p: string) => {
    const el = textRef.current;
    if (!el) return;
    const s = text.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const e = el.selectionEnd;
    const block = text.slice(s, e) || "";
    setText(text.slice(0, s) + (block || " ").split("\n").map((l) => p + l).join("\n") + text.slice(e));
    requestAnimationFrame(() => el.focus());
  };

  const post = async () => {
    setBusy(true);
    setError(undefined);
    try {
      let audioFileId: string | null = null;
      if (recording) {
        const ext = recording.blob.type.includes("mp4") ? "m4a" : recording.blob.type.includes("ogg") ? "ogg" : "webm";
        audioFileId = (await upload(recording.blob, "voice", groupId, `memo.${ext}`)).id;
      }
      await api(`/api/items/${itemId}/responses`, {
        body: {
          type: audioFileId ? "voice" : "text",
          body: text,
          audioFileId,
          durationSec: recording?.seconds || null,
          imageFileId: image?.id ?? null,
          parentResponseId: replyTo?.id ?? null,
          isSpoiler: spoiler,
        },
      });
      setText("");
      setSpoiler(false);
      setRecording(null);
      setVoiceMode(false);
      setImage(null);
      clearReply();
      await onPosted();
      toast(replyTo ? "Reply posted" : "Posted ✿");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const canPost = !busy && (text.trim() || recording || image);

  return (
    <div className="composer stack" style={{ gap: 6 }}>
      {replyTo && (
        <div className="replying">
          <span>
            ↩︎ Replying to <strong>{replyTo.author.name}</strong>
          </span>
          <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={clearReply} aria-label="Cancel reply">
            ✕
          </button>
        </div>
      )}

      {voiceMode && !recording && <VoiceRecorder onDone={setRecording} onCancel={() => setVoiceMode(false)} />}
      {recording && <RecordingPreview rec={recording} onDiscard={() => setRecording(null)} />}

      <label className="sr-only" htmlFor="composer">
        Your response
      </label>
      <textarea
        id="composer"
        ref={textRef}
        className="textarea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={recording ? "Add a caption (optional)" : replyTo ? `Reply to ${replyTo.author.name}…` : "What did you make of it? Take your time."}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canPost) post();
        }}
      />
      {image && (
        <div className="row">
          <img src={image.url} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 10 }} />
          <button className="btn ghost small" onClick={() => setImage(null)}>
            Remove image
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <div className="spread">
        <div className="toolbar" role="toolbar" aria-label="Formatting">
          <button className="icon-btn" title="Bold" aria-label="Bold" onClick={() => wrap("**")}>
            B
          </button>
          <button className="icon-btn" title="Italic" aria-label="Italic" onClick={() => wrap("*")} style={{ fontStyle: "italic" }}>
            I
          </button>
          <button className="icon-btn" title="Quote" aria-label="Quote" onClick={() => prefixLines("> ")}>
            ❝
          </button>
          <button className="icon-btn" title="Bulleted list" aria-label="Bulleted list" onClick={() => prefixLines("- ")}>
            •
          </button>
          <button className="icon-btn" title="Attach a picture" aria-label="Attach a picture" onClick={() => fileRef.current?.click()}>
            🖼️
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const up = await upload(f, "attachment", groupId);
                setImage({ id: up.id, url: up.url });
              } catch (err) {
                setError((err as Error).message);
              }
              e.target.value = "";
            }}
          />
          <label className="check" style={{ marginLeft: 8, fontSize: "0.85rem" }}>
            <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} /> Spoiler
          </label>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {!voiceMode && !recording && (
            <button className="mic" onClick={() => setVoiceMode(true)} aria-label="Record a voice memo" title="Record a voice memo">
              🎙️
            </button>
          )}
          <button className="btn primary" disabled={!canPost} onClick={post}>
            {busy ? "Posting…" : replyTo ? "Reply" : "Post"}
          </button>
        </div>
      </div>
      <span className="faint" style={{ fontSize: "0.75rem", paddingLeft: 6 }}>
        Posting as {viewer.name} · ⌘/Ctrl + Enter to post · drafts save automatically
      </span>
    </div>
  );
}
