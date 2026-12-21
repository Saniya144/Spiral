"use client";
import { useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import { toast } from "@/lib/client";

const MIN = 8;

/** Choose a new password (after a reset link) or set/change one from your profile. */
export function PasswordForm({ after }: { after?: string }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(undefined);
        if (pw.length < MIN) return setError(`Please use at least ${MIN} characters.`);
        if (pw !== pw2) return setError("Those passwords don't match.");
        setBusy(true);
        const { error } = await createSupabaseBrowser().auth.updateUser({ password: pw });
        setBusy(false);
        if (error) return setError(error.message);
        setPw("");
        setPw2("");
        toast("Password saved ✿");
        if (after) window.location.href = after;
      }}
    >
      <label className="field">
        New password
        <input className="input" type="password" autoComplete="new-password" required minLength={MIN} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={`At least ${MIN} characters`} />
      </label>
      <label className="field">
        Type it again
        <input className="input" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={busy} style={{ alignSelf: "flex-start" }}>
        {busy ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
