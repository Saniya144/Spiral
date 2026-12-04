import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { getMembership } from "@/lib/access";
import { coverSrc, themeVars } from "@/lib/theme";
import { JoinButton } from "./JoinButton";

export const metadata = { title: "Join a group" };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
  const db = await getDb();
  const [row] = await db
    .select({ group: schema.groups })
    .from(schema.invites)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.invites.groupId))
    .where(and(eq(schema.invites.code, code.toUpperCase()), isNull(schema.invites.revokedAt)))
    .limit(1);
  if (row && (await getMembership(user.id, row.group.id))) redirect(`/g/${row.group.id}`);

  return (
    <main className="shell">
      <div className="narrow" style={{ maxWidth: 480, paddingTop: 40 }}>
        {row ? (
          <div className="card group-card" style={{ ...(themeVars(row.group.theme) as React.CSSProperties), cursor: "default" }}>
            <div className="cover" style={{ backgroundImage: `url(${coverSrc(row.group.theme)})`, height: 140 }} />
            <div className="body" style={{ textAlign: "center", gap: 14, padding: 24 }}>
              <p style={{ opacity: 0.8 }}>You&apos;ve been invited to</p>
              <h1 style={{ fontFamily: "var(--g-font)" }}>{row.group.name}</h1>
              {row.group.description && <p>{row.group.description}</p>}
              <JoinButton code={code} />
            </div>
          </div>
        ) : (
          <div className="card stack" style={{ textAlign: "center", padding: 28 }}>
            <h2>This invite doesn&apos;t work anymore</h2>
            <p className="muted">It may have been reset. Ask a friend in the group for a fresh link.</p>
          </div>
        )}
      </div>
    </main>
  );
}
