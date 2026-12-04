import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMembership } from "@/lib/access";
import { getGroup, groupMembers } from "@/lib/queries";
import { Settings } from "./Settings";

export const metadata = { title: "Invite & settings" };

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/g/${id}/settings`);
  const membership = await getMembership(user.id, id);
  if (!membership) notFound();
  const [group, members] = await Promise.all([getGroup(id), groupMembers(id)]);
  return (
    <main className="shell">
      <div className="narrow stack" style={{ gap: 18, paddingTop: 8 }}>
        <Link href={`/g/${id}`} className="btn ghost small" style={{ alignSelf: "flex-start" }}>
          ← {group!.name}
        </Link>
        <h1>Invite & settings</h1>
        <Settings
          groupId={id}
          viewerId={user.id}
          isAdmin={membership.role === "admin"}
          prefs={membership.notificationPrefs}
          members={members.map((m) => ({ id: m.id, name: m.name, avatarFileId: m.avatarFileId, accentColor: m.accentColor, role: m.role }))}
        />
      </div>
    </main>
  );
}
