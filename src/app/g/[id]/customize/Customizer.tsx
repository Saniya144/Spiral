"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, toast, upload } from "@/lib/client";
import type { Theme } from "@/lib/db/schema";
import { ACCENTS, COVER_PRESETS, FONTS, PALETTE, coverSrc, inkFor, themeVars } from "@/lib/theme";

type G = { id: string; name: string; description: string; theme: Theme };

/** Customize panel with live preview + contrast guardrail (PRD §5.5, use case 3). */
export function Customizer({ group }: { group: G }) {
  const router = useRouter();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [theme, setTheme] = useState<Theme>(group.theme);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const coverInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Theme>) => setTheme((t) => ({ ...t, ...patch }));
  const contrast = inkFor(theme.background);

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await api(`/api/groups/${group.id}/theme`, {
        method: "PATCH",
        body: {
          name,
          description,
          background: theme.background,
          accent: theme.accent,
          font: theme.font,
          ...(theme.coverFileId ? { coverFileId: theme.coverFileId } : { coverPreset: theme.coverPreset }),
          photos: theme.photos,
        },
      });
      toast("Saved — everyone in the group sees the new look ✿");
      router.push(`/g/${group.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 18, paddingTop: 8 }}>
      <div className="spread">
        <h1>Decorate your space</h1>
        <div className="row">
          <Link href={`/g/${group.id}`} className="btn ghost">
            Cancel
          </Link>
          <button className="btn primary" onClick={save} disabled={saving || !contrast.passes} style={themeVars(theme) as React.CSSProperties}>
            {saving ? "Saving…" : "Save for everyone"}
          </button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="custom-grid">
        <div className="card stack" style={{ gap: 22 }}>
          <label className="field">
            Group name
            <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            Description
            <textarea className="textarea" style={{ minHeight: 70 }} value={description} maxLength={280} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <div className="field">
            <span>Background</span>
            <div className="swatches">
              {PALETTE.map((p) => (
                <button key={p.hex} title={p.name} aria-label={p.name} aria-pressed={theme.background === p.hex} className={`swatch ${theme.background === p.hex ? "on" : ""}`} style={{ background: p.hex }} onClick={() => set({ background: p.hex })} />
              ))}
              <label className="swatch" style={{ background: "conic-gradient(#f48fb1,#f5cf5b,#7fd1ae,#7db7f0,#b39df2,#f48fb1)", position: "relative" }} title="Custom color">
                <input type="color" value={theme.background} onChange={(e) => set({ background: e.target.value.toUpperCase() })} style={{ opacity: 0, position: "absolute", inset: 0, cursor: "pointer" }} aria-label="Custom background color" />
              </label>
            </div>
            {!contrast.passes && <div className="warn">⚠️ Text would be hard to read on this color (contrast {contrast.ratio.toFixed(1)}:1, needs 4.5). Try a lighter or darker shade.</div>}
          </div>

          <div className="field">
            <span>Accent</span>
            <div className="swatches">
              {ACCENTS.map((c) => (
                <button key={c} aria-label={`Accent ${c}`} aria-pressed={theme.accent === c} className={`swatch ${theme.accent === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ accent: c })} />
              ))}
            </div>
          </div>

          <div className="field">
            <span>Font</span>
            <div className="fonts">
              {FONTS.map((f) => (
                <button key={f.id} aria-pressed={theme.font === f.id} className={`font-opt ${theme.font === f.id ? "on" : ""}`} style={{ fontFamily: f.family }} onClick={() => set({ font: f.id })}>
                  <span style={{ fontSize: "1.1rem" }}>{f.label}</span>
                  <br />
                  <span className="faint" style={{ fontFamily: "var(--font-body)" }}>
                    {f.vibe}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>Cover</span>
            <div className="covers">
              {COVER_PRESETS.map((c) => (
                <button key={c.id} title={`${c.label} — ${c.artist}`} aria-label={c.label} aria-pressed={!theme.coverFileId && theme.coverPreset === c.id} className={`cover-opt ${!theme.coverFileId && theme.coverPreset === c.id ? "on" : ""}`} style={{ backgroundImage: `url(${c.src})` }} onClick={() => set({ coverPreset: c.id, coverFileId: null })} />
              ))}
            </div>
            <button className="btn soft small" style={{ alignSelf: "flex-start" }} onClick={() => coverInput.current?.click()}>
              Upload your own cover
            </button>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const up = await upload(f, "cover", group.id);
                  set({ coverFileId: up.id, coverPreset: null });
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            />
            <span className="faint">Artist-made covers are coming soon.</span>
          </div>

          <div className="field">
            <span>Photo strip ({theme.photos.length}/8)</span>
            <div className="row">
              {theme.photos.map((p) => (
                <span key={p} style={{ position: "relative" }}>
                  <img src={`/api/files/${p}`} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 10 }} />
                  <button className="icon-btn" style={{ position: "absolute", top: -10, right: -10, width: 24, height: 24, background: "var(--card)" }} aria-label="Remove photo" onClick={() => set({ photos: theme.photos.filter((x) => x !== p) })}>
                    ✕
                  </button>
                </span>
              ))}
              {theme.photos.length < 8 && (
                <button className="btn soft small" onClick={() => photoInput.current?.click()}>
                  + Add photos
                </button>
              )}
            </div>
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []).slice(0, 8 - theme.photos.length);
                try {
                  const ups = await Promise.all(files.map((f) => upload(f, "photo", group.id)));
                  setTheme((t) => ({ ...t, photos: [...t.photos, ...ups.map((u) => u.id)].slice(0, 8) }));
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            />
          </div>
        </div>

        <div className="preview-frame" aria-label="Live preview">
          <div className="space" style={{ ...(themeVars(theme) as React.CSSProperties), minHeight: 0, padding: "0 20px 28px" }}>
            <div className="space-cover" style={{ backgroundImage: `url(${theme.coverFileId ? `/api/files/${theme.coverFileId}` : coverSrc(theme)})`, height: 170 }} />
            <div className="space-head stack" style={{ gap: 8, marginTop: -50 }}>
              <h1 style={{ fontSize: "2rem" }}>{name || "Your group"}</h1>
              {description && <p className="muted">{description}</p>}
              <div className="row" style={{ justifyContent: "center" }}>
                <span className="btn primary small">＋ Share something</span>
              </div>
            </div>
            {theme.photos.length > 0 && (
              <div className="photo-strip">
                {theme.photos.map((p) => (
                  <img key={p} src={`/api/files/${p}`} alt="" style={{ width: 100, height: 100 }} />
                ))}
              </div>
            )}
            <h2 className="section-title" style={{ marginTop: 22 }}>
              Everything we&apos;ve shared
            </h2>
            <div className="card" style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: 12 }}>
              <div className="thumb" style={{ ["--tint" as string]: "#DCD3F7" }}>
                🎧
              </div>
              <div className="stack" style={{ gap: 6 }}>
                <strong style={{ fontFamily: "var(--font-display)" }}>A podcast someone loved</strong>
                <div className="note" style={{ fontSize: "0.85rem" }}>
                  This is how a share will look in your space.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
