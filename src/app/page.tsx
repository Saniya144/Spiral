import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { devLoginAllowed } from "@/lib/auth";
import { listMyGroups } from "@/lib/queries";
import { coverSrc, themeVars } from "@/lib/theme";
import { timeAgo } from "@/lib/format";
import { AvatarStack } from "@/components/Avatar";
import { HomeActions } from "./HomeActions";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) return <Landing />;
  const groups = await listMyGroups(user.id);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <main className="shell">
      <section className="hero spread">
        <div className="stack" style={{ gap: 6 }}>
          <h1>
            {hello}, {user.name || "friend"} ✿
          </h1>
          <p className="muted">{groups.length ? "Your groups, most recently active first." : "Start a group, or join one with an invite code."}</p>
        </div>
      </section>

      <div className="group-grid">
        {groups.map((g) => (
          <Link key={g.id} href={`/g/${g.id}`} className="card group-card" style={themeVars(g.theme) as React.CSSProperties}>
            <div className="cover" style={{ backgroundImage: `url(${coverSrc(g.theme)})` }} />
            <div className="body">
              <div className="spread">
                <h3>{g.name}</h3>
                {g.hasNew && <span className="new-pill">new</span>}
              </div>
              {g.description && <p style={{ fontSize: "0.92rem", opacity: 0.85 }}>{g.description}</p>}
              <div className="spread" style={{ marginTop: "auto" }}>
                <AvatarStack users={g.members} size={26} />
                <span style={{ fontSize: "0.8rem", opacity: 0.75 }}>
                  {g.itemCount} {g.itemCount === 1 ? "share" : "shares"} · {timeAgo(g.lastActivityAt)}
                </span>
              </div>
            </div>
          </Link>
        ))}
        <HomeActions showDemo={devLoginAllowed()} />
      </div>
    </main>
  );
}

function Landing() {
  return (
    <main className="shell">
      <section className="narrow stack" style={{ gap: 22, textAlign: "center", padding: "70px 0 40px" }}>
        <h1 style={{ fontSize: "clamp(2.4rem, 6vw, 3.6rem)" }}>
          Share anything you&apos;re into.
          <br />
          <em style={{ color: "#c2507a" }}>Actually talk about it.</em>
        </h1>
        <p className="muted" style={{ fontSize: "1.15rem" }}>
          A cozy, private space for you and your friends. Drop in an essay, a podcast, a song or a painting — every share gets its own room for
          long, unhurried conversation, in text or voice.
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link href="/login" className="btn primary">
            Start a group
          </Link>
          <Link href="/login" className="btn soft">
            I have an invite
          </Link>
        </div>
      </section>
      <section className="group-grid" style={{ maxWidth: 900, margin: "0 auto" }}>
        {[
          ["📚🎧🎨", "Any media, one place", "Articles, videos, podcasts, books, art — shared the same way."],
          ["🚪", "Every share gets a room", "Conversation stays attached to the thing, not buried in a chat."],
          ["🎙️", "Text or voice", "Record your take on a walk. Write an essay. Both are first-class."],
          ["🌷", "Make it yours", "Colors, fonts, cover art and photos — decorated together."],
        ].map(([e, t, d]) => (
          <div key={t} className="card stack" style={{ gap: 8 }}>
            <span style={{ fontSize: "1.8rem" }}>{e}</span>
            <h3>{t}</h3>
            <p className="muted">{d}</p>
          </div>
        ))}
      </section>
      <p className="faint" style={{ textAlign: "center", marginTop: 36 }}>
        No feed. No followers. No noise.
      </p>
    </main>
  );
}
