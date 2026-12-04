"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";
import type { NotificationPrefs } from "@/lib/db/schema";
import { Avatar } from "@/components/Avatar";

type M = { id: string; name: string; avatarFileId: string | null; accentColor: string; role: "admin" | "member" };

export function Settings({ groupId, viewerId, isAdmin, prefs: initialPrefs, members }: { groupId: string; viewerId: string; isAdmin: boolean; prefs: NotificationPrefs; members: M[] }) {
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [prefs, setPrefs] = useState(initialPrefs);
  const link = code ? `${typeof window !== "undefined" ? window.location.origin : ""}/join/${code}` : "";

  useEffect(() => {
    api<{ code: string | null }>(`/api/groups/${groupId}/invites`).then(async (r) => {
      setCode(r.code ?? (await api<{ code: string }>(`/api/groups/${groupId}/invites`, { body: {} })).code);
    });
  }, [groupId]);

  const savePrefs = async (next: NotificationPrefs) => {
    setPrefs(next);
    await api(`/api/groups/${groupId}/prefs`, { method: "PATCH", body: next });
    toast("Notification settings saved");
  };

  return (
    <>
      <section className="card stack">
        <h2>Invite friends</h2>
        <p className="muted">Anyone with this link or code can join. Spaces are small by design — invite the people you actually want to talk to.</p>
        <div className="row">
          <code className="chip static" style={{ fontSize: "1.1rem", letterSpacing: "0.15em", fontWeight: 700 }}>
            {code ?? "…"}
          </code>
          <button
            className="btn small"
            disabled={!code}
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              toast("Invite link copied");
            }}
          >
            Copy invite link
          </button>
          {isAdmin && (
            <button
              className="btn ghost small"
              onClick={async () => {
                if (!confirm("Reset the invite link? The old link and code will stop working.")) return;
                setCode((await api<{ code: string }>(`/api/groups/${groupId}/invites`, { body: { regenerate: true } })).code);
                toast("New invite link created");
              }}
            >
              Reset link
            </button>
          )}
        </div>
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            await api(`/api/groups/${groupId}/invites`, { body: { email } });
            toast(`Invite sent to ${email}`);
            setEmail("");
          }}
        >
          <input className="input grow" type="email" required placeholder="friend@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Invite by email" />
          <button className="btn small">Email invite</button>
        </form>
      </section>

      <section className="card stack">
        <h2>Members ({members.length})</h2>
        {members.map((m) => (
          <div key={m.id} className="spread">
            <div className="row">
              <Avatar user={m} size={36} />
              <strong>{m.name || "New friend"}</strong>
              {m.role === "admin" && <span className="tag">admin</span>}
              {m.id === viewerId && <span className="faint">(you)</span>}
            </div>
            <div className="row" style={{ gap: 4 }}>
              {isAdmin && m.id !== viewerId && (
                <>
                  <button
                    className="btn ghost small"
                    onClick={async () => {
                      await api(`/api/groups/${groupId}/members/${m.id}`, { method: "PATCH", body: { role: m.role === "admin" ? "member" : "admin" } });
                      router.refresh();
                    }}
                  >
                    {m.role === "admin" ? "Make member" : "Make admin"}
                  </button>
                  <button
                    className="btn ghost small danger"
                    onClick={async () => {
                      if (!confirm(`Remove ${m.name} from the group?`)) return;
                      await api(`/api/groups/${groupId}/members/${m.id}`, { method: "DELETE" });
                      router.refresh();
                    }}
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>

      <section className="card stack">
        <h2>Your notifications for this group</h2>
        {(
          [
            ["newItems", "When someone shares something new"],
            ["replies", "When someone replies to you"],
            ["responsesOnMine", "When someone responds to something you shared"],
          ] as [keyof NotificationPrefs, string][]
        ).map(([k, label]) => (
          <label key={k} className="check">
            <input type="checkbox" checked={prefs[k] as boolean} onChange={(e) => savePrefs({ ...prefs, [k]: e.target.checked })} /> {label}
          </label>
        ))}
        <label className="field" style={{ maxWidth: 260 }}>
          Email digest <span className="hint">(email delivery is coming next)</span>
          <select className="select" value={prefs.digest} onChange={(e) => savePrefs({ ...prefs, digest: e.target.value as NotificationPrefs["digest"] })}>
            <option value="off">Off</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </label>
      </section>

      <section className="card spread">
        <span className="muted">Need a break from this group?</span>
        <button
          className="btn ghost small danger"
          onClick={async () => {
            if (!confirm("Leave this group? You can rejoin with an invite.")) return;
            await api(`/api/groups/${groupId}/members/${viewerId}`, { method: "DELETE" });
            router.push("/");
          }}
        >
          Leave group
        </button>
      </section>
    </>
  );
}
