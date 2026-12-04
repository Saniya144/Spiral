import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { myNotifications } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { Avatar } from "@/components/Avatar";
import { MarkRead } from "./MarkRead";

export const metadata = { title: "Notifications" };

const TEXT = {
  new_item: "shared something new",
  reply: "replied to you",
  response_on_mine: "responded to your share",
  member_joined: "joined",
} as const;

export default async function Notifications() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/notifications");
  const list = await myNotifications(user.id);
  return (
    <main className="shell">
      <div className="narrow stack" style={{ gap: 16, paddingTop: 12 }}>
        <div className="spread">
          <h1>What&apos;s new</h1>
          <MarkRead hasUnread={list.some((n) => !n.n.readAt)} />
        </div>
        {list.length === 0 && <div className="empty">All quiet. Nothing new yet.</div>}
        <div className="stack" style={{ gap: 8 }}>
          {list.map(({ n, actor, itemTitle, groupName }) => (
            <Link key={n.id} href={n.itemId ? `/i/${n.itemId}` : `/g/${n.groupId}`} className="card row" style={{ textDecoration: "none", padding: 14, opacity: n.readAt ? 0.7 : 1, flexWrap: "nowrap" }}>
              {actor && <Avatar user={actor} size={38} />}
              <div className="grow">
                <p>
                  <strong>{actor?.name ?? "Someone"}</strong> {TEXT[n.kind]}
                  {n.kind === "member_joined" ? ` ${groupName}` : itemTitle ? <> — <em>{itemTitle}</em></> : null}
                </p>
                <span className="faint">
                  {groupName} · {timeAgo(n.createdAt)}
                </span>
              </div>
              {!n.readAt && <span className="new-dot" style={{ ["--g-accent" as string]: "var(--peach)" }} aria-label="unread" />}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
