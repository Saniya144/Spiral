"use client";
import { api } from "@/lib/client";

export function AccountActions({ email }: { email: string }) {
  return (
    <div className="card spread">
      <span className="faint">Signed in as {email}</span>
      <div className="row">
        <button
          className="btn soft small"
          onClick={async () => {
            await api("/api/auth/logout", { method: "POST" });
            window.location.href = "/";
          }}
        >
          Sign out
        </button>
        <button
          className="btn ghost small danger"
          onClick={async () => {
            if (!confirm("Delete your account and everything you've posted? This can't be undone.")) return;
            await api("/api/me", { method: "DELETE" });
            window.location.href = "/";
          }}
        >
          Delete account
        </button>
      </div>
    </div>
  );
}
