"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [devLink, setDevLink] = useState<string>();
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setError(undefined);
    try {
      const res = await api<{ sent: boolean; devLink?: string }>("/api/auth/request-link", { body: { email, next } });
      setDevLink(res.devLink);
      setState("sent");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  };

  if (state === "sent")
    return (
      <div className="stack">
        <p>
          ✉️ Check <strong>{email}</strong> for your sign-in link.
        </p>
        {devLink && (
          <div className="warn stack" style={{ gap: 8 }}>
            <span>
              <strong>Dev mode:</strong> no email provider is set up, so here&apos;s your link directly.
            </span>
            <a className="btn primary" href={devLink}>
              Sign in as {email}
            </a>
          </div>
        )}
        <button className="btn ghost" onClick={() => setState("idle")}>
          Use a different email
        </button>
      </div>
    );

  return (
    <form onSubmit={submit} className="stack">
      <label className="field">
        Email
        <input className="input" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Email me a link"}
      </button>
    </form>
  );
}
