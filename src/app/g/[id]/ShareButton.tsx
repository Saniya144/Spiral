"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast, upload } from "@/lib/client";
import { MEDIA_TYPES, TOPIC_SUGGESTIONS, type MediaTypeId } from "@/lib/media";
import { MediaThumb } from "@/components/MediaThumb";
import { TagInput } from "@/components/TagInput";

export function ShareButton({ groupId }: { groupId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn primary" onClick={() => setOpen(true)}>
        ＋ Share something
      </button>
      {open && <ShareSheet groupId={groupId} onClose={() => setOpen(false)} />}
    </>
  );
}

type Mode = "link" | "upload" | "manual";
type Preview = { url: string; title: string; description: string; thumbnail: string | null; source: string; mediaType: MediaTypeId; durationMinutes: number | null; failed?: boolean };

/**
 * The share sheet (PRD use case 1 + Brainstorm "Share Media"):
 * link / upload / manual → preview → reflection blurb, category, topic tags,
 * optional duration + quick-read tag.
 */
function ShareSheet({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("link");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MediaTypeId>("article");
  const [note, setNote] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [duration, setDuration] = useState("");
  const [quickRead, setQuickRead] = useState(false);
  const [showOnProfile, setShowOnProfile] = useState(true);
  const [imageFileId, setImageFileId] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [dupe, setDupe] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const lastFetched = useRef("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Unfurl links as soon as they're pasted/typed.
  useEffect(() => {
    if (mode === "upload") return;
    const u = url.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(u) || u === lastFetched.current) return;
    const t = setTimeout(async () => {
      lastFetched.current = u;
      setLoading(true);
      try {
        const p = await api<Preview>("/api/unfurl", { body: { url: u } });
        setPreview(p);
        setTitle((prev) => prev || p.title);
        setMediaType(p.mediaType);
        if (p.durationMinutes) setDuration(String(p.durationMinutes));
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [url, mode]);

  useEffect(() => {
    const d = Number(duration);
    if (d) setQuickRead(d <= 10);
  }, [duration]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(undefined);
    setImagePreview(URL.createObjectURL(f));
    try {
      const up = await upload(f, "media", groupId);
      setImageFileId(up.id);
      setMediaType((m) => (m === "article" ? "art" : m));
      setTitle((t) => t || f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]/g, " "));
    } catch (err) {
      setError((err as Error).message);
      setImagePreview(null);
    }
  };

  const submit = async (allowDuplicate = false) => {
    setPosting(true);
    setError(undefined);
    try {
      const item = await api<{ id: string }>(`/api/groups/${groupId}/items`, {
        body: {
          url: mode === "upload" ? null : url.trim() || null,
          title: title.trim(),
          description: preview?.description?.slice(0, 2000) ?? "",
          thumbnail: mode === "link" ? (preview?.thumbnail ?? null) : null,
          imageFileId: mode === "upload" ? imageFileId : null,
          source: preview?.source,
          mediaType,
          note,
          topics,
          durationMinutes: Number(duration) || null,
          quickRead,
          showOnProfile,
        },
        headers: allowDuplicate ? { "x-allow-duplicate": "1" } : undefined,
      });
      toast("Shared ✿ — it has its own room now");
      onClose();
      router.push(`/i/${item.id}`);
    } catch (err) {
      const e = err as Error & { status?: number; data?: { duplicateOf?: string } };
      if (e.status === 409 && e.data?.duplicateOf) setDupe(e.data.duplicateOf);
      else setError(e.message);
    } finally {
      setPosting(false);
    }
  };

  const ready = title.trim() && (mode !== "upload" || imageFileId) && (mode !== "link" || url.trim());

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet stack" role="dialog" aria-modal="true" aria-labelledby="share-title" style={{ gap: 18 }}>
        <div className="spread">
          <h2 id="share-title">Share something</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="tabs" role="tablist">
          {(
            [
              ["link", "🔗 Paste a link"],
              ["upload", "🖼️ Upload image"],
              ["manual", "✍️ Write it in"],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
              {label}
            </button>
          ))}
        </div>

        {mode === "link" && (
          <label className="field">
            Link
            <input className="input" type="url" autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (article, YouTube, Spotify, anything)" />
          </label>
        )}

        {mode === "upload" && (
          <label className="field">
            Image <span className="hint">A painting, a photo, a screenshot of a page you loved</span>
            <input className="input" type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        )}

        {mode === "manual" && (
          <p className="faint">For things without a good link — a book on your shelf, a film you saw, a conversation you overheard. Link optional.</p>
        )}

        {(loading || preview || imagePreview) && (
          <div className="card preview" aria-live="polite">
            {imagePreview ? (
              <div className="thumb" style={{ backgroundImage: `url(${imagePreview})` }} />
            ) : (
              <MediaThumb item={{ mediaType, thumbnail: preview?.thumbnail, title }} />
            )}
            <div className="stack" style={{ gap: 4, minWidth: 0 }}>
              {loading ? (
                <span className="muted">Fetching a preview…</span>
              ) : (
                <>
                  <strong style={{ fontFamily: "var(--font-display)" }}>{title || "Untitled"}</strong>
                  {preview?.source && <span className="faint">{preview.source}</span>}
                  {preview?.failed && <span className="faint">Couldn&apos;t read that page — fill in the details below.</span>}
                </>
              )}
            </div>
          </div>
        )}

        <label className="field">
          Title
          <input className="input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} placeholder="What is it?" required />
        </label>

        {mode === "manual" && (
          <label className="field">
            Link <span className="hint">Optional</span>
            <input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
          </label>
        )}

        <div className="field">
          <span>What kind of thing is it?</span>
          <div className="chips" role="radiogroup" aria-label="Media type">
            {MEDIA_TYPES.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={mediaType === t.id} className={`chip ${mediaType === t.id ? "on" : ""}`} style={{ ["--tint" as string]: t.tint }} onClick={() => setMediaType(t.id)}>
                {t.emoji} {t.label}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          Why are you sharing it? <span className="hint">Your reflection kicks off the conversation — what grabbed you, what you&apos;re unsure about.</span>
          <textarea className="textarea" value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} placeholder="The bit about … has been rattling around my head all week." />
        </label>

        <div className="field">
          <span>Topics</span>
          <TagInput label="Topics" value={topics} onChange={setTopics} suggestions={TOPIC_SUGGESTIONS} />
        </div>

        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Optional: length & visibility</summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <div className="row">
              <label className="field" style={{ width: 160 }}>
                Duration (min)
                <input className="input" type="number" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="e.g. 12" />
              </label>
              <label className="check" style={{ marginTop: 22 }}>
                <input type="checkbox" checked={quickRead} onChange={(e) => setQuickRead(e.target.checked)} /> ⚡ Quick read
              </label>
            </div>
            <label className="check">
              <input type="checkbox" checked={showOnProfile} onChange={(e) => setShowOnProfile(e.target.checked)} /> Show on my profile
            </label>
          </div>
        </details>

        {dupe && (
          <div className="warn stack" style={{ gap: 8 }}>
            <span>Someone in the group already shared this.</span>
            <div className="row">
              <button className="btn small" onClick={() => router.push(`/i/${dupe}`)}>
                Join that room
              </button>
              <button className="btn ghost small" onClick={() => submit(true)}>
                Share anyway
              </button>
            </div>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={!ready || posting} onClick={() => submit()}>
          {posting ? "Sharing…" : "Share with the group"}
        </button>
      </div>
    </div>
  );
}
