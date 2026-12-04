import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { unreadNotificationCount } from "@/lib/queries";
import { APP_NAME } from "@/lib/media";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";

export async function TopBar() {
  const user = await getCurrentUser();
  const unread = user ? await unreadNotificationCount(user.id) : 0;
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <Logo />
        {APP_NAME}
      </Link>
      {user ? (
        <nav className="nav" aria-label="Main">
          <Link href="/" className="navlink">
            Groups
          </Link>
          <Link href="/notifications" className="icon-btn bell" aria-label={unread ? "Notifications (new activity)" : "Notifications"}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unread > 0 && <span className="dot" />}
          </Link>
          <Link href="/me" aria-label="Your profile" style={{ display: "inline-flex" }}>
            <Avatar user={user} size={34} />
          </Link>
        </nav>
      ) : (
        <Link href="/login" className="btn small">
          Sign in
        </Link>
      )}
    </header>
  );
}
