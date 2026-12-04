"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";
import { COVER_PRESETS, FONTS, PALETTE, fontFamily } from "@/lib/theme";

export function HomeActions({ showDemo }: { showDemo: boolean }) {
  const [open, setOpen] = useState<"create" | "join" | null>(null);
  const router = useRouter();
  return (
    <>
      <button className="add-card" onClick={() => setOpen("create")}>
        <span style={{ fontSize: "2rem" }}>＋</span>
        Start a new group
      </button>
      <div className="add-card" style={{ cursor: "default" }}>
        <JoinInline />
        {showDemo && (
          <button
            className="btn ghost small"
            onClick={async () => {
              const { groupId } = await api<{ groupId: string }>("/api/dev/demo", { method: "POST" });
              toast("Demo group created");
              router.push(`/g/${groupId}`);
            }}
          >
            🧪 Load a demo group (dev only)
          </button>
        )}
      </div>
      {open === "create" && <CreateGroup onClose={() => setOpen(null)} />}
    </>
  );
}

function JoinInline() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const router = useRouter();
  return (
    <form
      className="stack"
      style={{ width: "80%", gap: 8 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setError(undefined);
        try {
          const { groupId } = await api<{ groupId: string }>("/api/join", { body: { code } });
          router.push(`/g/${groupId}`);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <label className="field" style={{ textAlign: "center" }}>
        Have an invite code?
        <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. K7QP4MZA" style={{ textAlign: "center", letterSpacing: "0.12em", textTransform: "uppercase" }} />
      </label>
      {error && <p className="error" style={{ textAlign: "center" }}>{error}</p>}
      <button className="btn small" disabled={!code.trim()}>
        Join
      </button>
    </form>
  );
}

function CreateGroup({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [background, setBackground] = useState(PALETTE[0].hex);
  const [font, setFont] = useState<string>(FONTS[0].id);
  const [coverPreset, setCover] = useState(COVER_PRESETS[0].id);
  const [created, setCreated] = useState<{ id: string; inviteCode: string }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const link = created ? `${window.location.origin}/join/${created.inviteCode}` : "";

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet stack" role="dialog" aria-modal="true" aria-labelledby="cg-title" style={{ gap: 18 }}>
        {!created ? (
          <form
            className="stack"
            style={{ gap: 16 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError(undefined);
              try {
                setCreated(await api("/api/groups", { body: { name, description, background, font, coverPreset } }));
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="spread">
              <h2 id="cg-title">New group</h2>
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                ✕
              </button>
            </div>
            <div
              className="card"
              style={{ padding: 0, overflow: "hidden", background, transition: "background .2s" }}
              aria-hidden="true"
            >
              <div style={{ height: 70, backgroundImage: `url(${COVER_PRESETS.find((c) => c.id === coverPreset)!.src})`, backgroundSize: "cover" }} />
              <div style={{ padding: "10px 14px", fontFamily: fontFamily(font), fontSize: "1.4rem" }}>{name || "Your group"}</div>
            </div>
            <label className="field">
              Name
              <input className="input" autoFocus required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Sunday Salon" />
            </label>
            <label className="field">
              Description <span className="hint">What&apos;s this group about?</span>
              <textarea className="textarea" style={{ minHeight: 70 }} maxLength={280} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Essays, albums, rabbit holes." />
            </label>
            <div className="field">
              <span>Wallpaper</span>
              <div className="swatches">
                {PALETTE.map((p) => (
                  <button key={p.hex} type="button" title={p.name} aria-label={p.name} aria-pressed={background === p.hex} className={`swatch ${background === p.hex ? "on" : ""}`} style={{ background: p.hex }} onClick={() => setBackground(p.hex)} />
                ))}
              </div>
            </div>
            <div className="field">
              <span>Cover</span>
              <div className="covers">
                {COVER_PRESETS.map((c) => (
                  <button key={c.id} type="button" aria-label={c.label} aria-pressed={coverPreset === c.id} className={`cover-opt ${coverPreset === c.id ? "on" : ""}`} style={{ backgroundImage: `url(${c.src})` }} onClick={() => setCover(c.id)} />
                ))}
              </div>
            </div>
            <div className="field">
              <span>Font</span>
              <div className="fonts">
                {FONTS.map((f) => (
                  <button key={f.id} type="button" aria-pressed={font === f.id} className={`font-opt ${font === f.id ? "on" : ""}`} style={{ fontFamily: f.family }} onClick={() => setFont(f.id)}>
                    <span style={{ fontSize: "1.1rem" }}>{f.label}</span>
                    <br />
                    <span className="faint" style={{ fontFamily: "var(--font-body)" }}>
                      {f.vibe}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {error && <p className="error">{error}</p>}
            <button className="btn primary" disabled={busy}>
              {busy ? "Creating…" : "Create group"}
            </button>
          </form>
        ) : (
          <div className="stack" style={{ gap: 16, textAlign: "center" }}>
            <h2 id="cg-title">🎉 {name} is ready</h2>
            <p className="muted">Send this to your friends. Anyone with the link or code can join.</p>
            <div className="card stack" style={{ gap: 6 }}>
              <span className="faint">Invite code</span>
              <strong style={{ fontSize: "1.8rem", letterSpacing: "0.18em" }}>{created.inviteCode}</strong>
              <span className="faint" style={{ wordBreak: "break-all" }}>
                {link}
              </span>
            </div>
            <div className="row" style={{ justifyContent: "center" }}>
              <button
                className="btn soft"
                onClick={async () => {
                  await navigator.clipboard.writeText(link);
                  toast("Invite link copied");
                }}
              >
                Copy link
              </button>
              <button className="btn primary" onClick={() => router.push(`/g/${created.id}`)}>
                Go to the group →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
