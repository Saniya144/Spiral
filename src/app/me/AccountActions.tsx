"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import { PasswordForm } from "@/components/PasswordForm";

export function AccountActions({ email }: { email: string }) {
  const [showPw, setShowPw] = useState(false);
  const signOut = async () => {
    await createSupabaseBrowser().auth.signOut().catch(() => {});
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/";
  };
  return (
    <div className="card stack">
      <div className="spread">
        <span className="faint">Signed in as {email}</span>
        <div className="row">
          <button className="btn soft small" onClick={() => setShowPw((s) => !s)}>
            {showPw ? "Cancel" : "Set or change password"}
          </button>
          <button className="btn soft small" onClick={signOut}>
            Sign out
          </button>
          <button
            className="btn ghost small danger"
            onClick={async () => {
              if (!confirm("Delete your account and everything you've posted? This can't be undone.")) return;
              await api("/api/me", { method: "DELETE" });
              await createSupabaseBrowser().auth.signOut().catch(() => {});
              window.location.href = "/";
            }}
          >
            Delete account
          </button>
        </div>
      </div>
      {showPw && (
        <div style={{ maxWidth: 380 }}>
          <p className="faint" style={{ marginBottom: 10 }}>
            Signed up with Google or an email link? Set a password here to sign in with email + password too.
          </p>
          <PasswordForm />
        </div>
      )}
    </div>
  );
}
