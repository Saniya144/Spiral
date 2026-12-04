"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast, upload } from "@/lib/client";
import { PROFILE_PROMPTS, TOPIC_SUGGESTIONS } from "@/lib/media";
import { ACCENTS } from "@/lib/theme";
import type { ProfilePrompt } from "@/lib/db/schema";
import { Avatar } from "./Avatar";
import { TagInput } from "./TagInput";

type U = {
  id: string;
  name: string;
  bio: string;
  accentColor: string;
  avatarFileId: string | null;
  location: string;
  interests: string[];
  prompts: ProfilePrompt[];
};

export function ProfileEditor({ user, onboarding = false, next }: { user: U; onboarding?: boolean; next?: string }) {
  const router = useRouter();
  const [u, setU] = useState(user);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof U>(k: K, v: U[K]) => setU((p) => ({ ...p, [k]: v }));

  const prompts = u.prompts.length ? u.prompts : [{ prompt: PROFILE_PROMPTS[0], answer: "" }];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(undefined);
    try {
      await api("/api/me", {
        method: "PATCH",
        body: {
          name: u.name,
          bio: u.bio,
          accentColor: u.accentColor,
          avatarFileId: u.avatarFileId,
          location: u.location,
          interests: u.interests,
          prompts: prompts.filter((p) => p.answer.trim()),
        },
      });
      if (onboarding) window.location.href = next ?? "/"; // full reload so the top bar picks up the new name
      else {
        toast("Profile saved ✿");
        router.refresh();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="stack" style={{ gap: 20 }}>
      <div className="row" style={{ gap: 16 }}>
        <Avatar user={u} size={76} />
        <div className="stack" style={{ gap: 6 }}>
          <button type="button" className="btn soft small" onClick={() => fileRef.current?.click()}>
            Upload a photo
          </button>
          {u.avatarFileId && (
            <button type="button" className="btn ghost small" onClick={() => set("avatarFileId", null)}>
              Remove photo
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const up = await upload(f, "avatar");
                set("avatarFileId", up.id);
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
        </div>
      </div>

      <label className="field">
        Your name
        <input className="input" required value={u.name} onChange={(e) => set("name", e.target.value)} placeholder="What your friends call you" autoFocus={onboarding} />
      </label>

      <div className="field" role="group" aria-label="Accent color">
        <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Your color</span>
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button key={c} type="button" className={`swatch ${u.accentColor === c ? "on" : ""}`} style={{ background: c }} onClick={() => set("accentColor", c)} aria-label={`Accent ${c}`} aria-pressed={u.accentColor === c} />
          ))}
        </div>
      </div>

      <label className="field">
        A little intro <span className="hint">What should your groups know about you?</span>
        <textarea className="textarea" value={u.bio} maxLength={400} onChange={(e) => set("bio", e.target.value)} placeholder="Reads slowly, listens on walks, has Thoughts." />
      </label>

      {!onboarding && (
        <>
          <label className="field">
            Location <span className="hint">Optional</span>
            <input className="input" value={u.location} onChange={(e) => set("location", e.target.value)} placeholder="Brooklyn, NY" />
          </label>
          <div className="field">
            <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Interests</span>
            <TagInput label="Interests" value={u.interests} onChange={(v) => set("interests", v)} suggestions={TOPIC_SUGGESTIONS} max={12} />
          </div>
          <div className="stack">
            <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Prompts (pick up to 3)</span>
            {prompts.map((p, i) => (
              <div key={i} className="card stack" style={{ padding: 14, gap: 8 }}>
                <div className="row">
                  <select
                    className="select grow"
                    value={p.prompt}
                    aria-label={`Prompt ${i + 1}`}
                    onChange={(e) => set("prompts", prompts.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)))}
                  >
                    {PROFILE_PROMPTS.filter((q) => q === p.prompt || !prompts.some((x) => x.prompt === q)).map((q) => (
                      <option key={q}>{q}</option>
                    ))}
                  </select>
                  <button type="button" className="btn ghost small" onClick={() => set("prompts", prompts.filter((_, j) => j !== i))} aria-label="Remove prompt">
                    ✕
                  </button>
                </div>
                <textarea
                  className="textarea"
                  style={{ minHeight: 60 }}
                  maxLength={300}
                  value={p.answer}
                  aria-label={`Answer to: ${p.prompt}`}
                  onChange={(e) => set("prompts", prompts.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))}
                />
              </div>
            ))}
            {prompts.length < 3 && (
              <button
                type="button"
                className="btn soft small"
                style={{ alignSelf: "flex-start" }}
                onClick={() => set("prompts", [...prompts, { prompt: PROFILE_PROMPTS.find((q) => !prompts.some((x) => x.prompt === q))!, answer: "" }])}
              >
                + Add a prompt
              </button>
            )}
          </div>
        </>
      )}

      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn primary" disabled={saving}>
          {saving ? "Saving…" : onboarding ? "Let's go →" : "Save profile"}
        </button>
      </div>
    </form>
  );
}
