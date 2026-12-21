"use client";
import { useEffect, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import { api } from "@/lib/client";

type Mode = "signin" | "signup" | "link" | "forgot";
type Sent = { kind: "confirm" | "link" | "reset"; email: string } | null;

const MIN_PASSWORD = 8;
const RESEND_COOLDOWN = 60;

function friendly(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match. Try again, or use “Forgot password?”.";
  if (m.includes("email not confirmed")) return "Please confirm your email first — check your inbox for the confirmation link.";
  if (m.includes("already registered") || m.includes("already been registered")) return "There's already an account with that email. Sign in instead.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  if (m.includes("password should be") || m.includes("weak")) return `Please choose a stronger password (at least ${MIN_PASSWORD} characters).`;
  return message;
}

export function LoginForm({ next, initialMode }: { next?: string; initialMode: "signin" | "signup" }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<Sent>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const callback = (dest?: string) => `${origin}/auth/callback${dest ? `?next=${encodeURIComponent(dest)}` : ""}`;

  /** Friendly "not on the beta list" message before we ask Supabase to send anything. */
  const onGuestList = async () => {
    try {
      const { allowed } = await api<{ allowed: boolean }>("/api/auth/check", { body: { email } });
      if (!allowed) setError("Spiral is in private beta and this email isn't on the guest list yet. Ask the friend who invited you to add it.");
      return allowed;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  const sb = () => createSupabaseBrowser(); // created on demand, never during render
  // Remember (for an hour) that this browser asked for a password reset, so the emailed link
  // always lands on "choose a new password" even if Supabase sends it back to the home page.
  const markReset = () => (document.cookie = "spiral_reset=1; Max-Age=3600; Path=/; SameSite=Lax");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(friendly((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const google = () =>
    run(async () => {
      const { error } = await sb().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(next) } });
      if (error) throw error;
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (mode === "signin") {
        const { error } = await sb().auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = `/auth/finish${next ? `?next=${encodeURIComponent(next)}` : ""}`;
      } else if (mode === "signup") {
        if (password.length < MIN_PASSWORD) throw new Error(`Please use at least ${MIN_PASSWORD} characters for your password.`);
        if (!(await onGuestList())) return;
        const { data, error } = await sb().auth.signUp({ email, password, options: { emailRedirectTo: callback(next) } });
        if (error) throw error;
        if (data.session) {
          // email confirmation is turned off in Supabase → signed in already
          window.location.href = `/auth/finish${next ? `?next=${encodeURIComponent(next)}` : ""}`;
        } else {
          setSent({ kind: "confirm", email });
          setCooldown(RESEND_COOLDOWN);
        }
      } else if (mode === "link") {
        if (!(await onGuestList())) return;
        const { error } = await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: callback(next) } });
        if (error) throw error;
        setSent({ kind: "link", email });
        setCooldown(RESEND_COOLDOWN);
      } else {
        markReset();
        const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: callback("/reset-password") });
        if (error) throw error;
        setSent({ kind: "reset", email });
        setCooldown(RESEND_COOLDOWN);
      }
    });
  };

  const resend = () =>
    run(async () => {
      if (!sent) return;
      if (sent.kind === "confirm") {
        const { error } = await sb().auth.resend({ type: "signup", email: sent.email, options: { emailRedirectTo: callback(next) } });
        if (error) throw error;
      } else if (sent.kind === "link") {
        const { error } = await sb().auth.signInWithOtp({ email: sent.email, options: { emailRedirectTo: callback(next) } });
        if (error) throw error;
      } else {
        markReset();
        const { error } = await sb().auth.resetPasswordForEmail(sent.email, { redirectTo: callback("/reset-password") });
        if (error) throw error;
      }
      setCooldown(RESEND_COOLDOWN);
    });

  if (sent) {
    const what = sent.kind === "confirm" ? "a link to confirm your email" : sent.kind === "link" ? "a sign-in link" : "a link to choose a new password";
    return (
      <div className="stack">
        <p>
          ✉️ We sent {what} to <strong>{sent.email}</strong>.
        </p>
        <p className="faint">Open it on this device and in this browser. It can take a minute — check your spam folder too.</p>
        {error && <p className="error">{error}</p>}
        <button className="btn soft" onClick={resend} disabled={busy || cooldown > 0}>
          {cooldown > 0 ? `Resend in ${cooldown}s` : busy ? "Sending…" : "Resend email"}
        </button>
        <button
          className="btn ghost small"
          onClick={() => {
            setSent(null);
            setMode("signin");
            setError(undefined);
          }}
        >
          Back to sign in
        </button>
      </div>
    );
  }

  const title = { signin: "Sign in", signup: "Create your account", link: "Get a sign-in link", forgot: "Reset your password" }[mode];

  return (
    <div className="stack" style={{ gap: 16 }}>
      {(mode === "signin" || mode === "signup") && (
        <>
          <button className="btn" onClick={google} disabled={busy} style={{ gap: 10 }}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Continue with Google
          </button>
          <div className="row" style={{ gap: 10, flexWrap: "nowrap" }} aria-hidden="true">
            <hr style={{ flex: 1, border: 0, borderTop: "1px solid var(--line)" }} />
            <span className="faint">or with email</span>
            <hr style={{ flex: 1, border: 0, borderTop: "1px solid var(--line)" }} />
          </div>
        </>
      )}

      {(mode === "link" || mode === "forgot") && <h2 style={{ fontSize: "1.2rem" }}>{title}</h2>}

      <form onSubmit={submit} className="stack">
        <label className="field">
          Email
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
        </label>
        {(mode === "signin" || mode === "signup") && (
          <label className="field">
            <span className="spread">
              Password
              {mode === "signin" && (
                <button type="button" className="btn ghost small" style={{ padding: "0 4px" }} onClick={() => setMode("forgot")}>
                  Forgot password?
                </button>
              )}
            </span>
            <input
              className="input"
              type="password"
              required
              minLength={mode === "signup" ? MIN_PASSWORD : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? `At least ${MIN_PASSWORD} characters` : ""}
            />
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? "One moment…" : { signin: "Sign in", signup: "Create account", link: "Email me a link", forgot: "Send reset link" }[mode]}
        </button>
      </form>

      <div className="stack" style={{ gap: 4, alignItems: "center" }}>
        {mode === "signin" && (
          <>
            <button className="btn ghost small" onClick={() => setMode("signup")}>
              New here? Create an account
            </button>
            <button className="btn ghost small" onClick={() => setMode("link")}>
              Email me a sign-in link instead
            </button>
          </>
        )}
        {mode !== "signin" && (
          <button className="btn ghost small" onClick={() => setMode("signin")}>
            ← Back to sign in
          </button>
        )}
      </div>
    </div>
  );
}
