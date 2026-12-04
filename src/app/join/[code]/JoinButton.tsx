"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function JoinButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <div className="stack" style={{ alignItems: "center" }}>
      <button
        className="btn primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { groupId } = await api<{ groupId: string }>("/api/join", { body: { code } });
            router.push(`/g/${groupId}`);
          } catch (err) {
            setError((err as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Joining…" : "Join the group"}
      </button>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
