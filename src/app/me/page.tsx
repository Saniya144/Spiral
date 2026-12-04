import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { ProfileEditor } from "@/components/ProfileEditor";
import { AccountActions } from "./AccountActions";

export const metadata = { title: "Your profile" };

export default async function Me() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/me");
  return (
    <main className="shell">
      <div className="narrow stack" style={{ gap: 18, paddingTop: 12 }}>
        <div className="spread">
          <h1>Your profile</h1>
          <Link className="btn soft small" href={`/u/${user.id}`}>
            See how friends see it
          </Link>
        </div>
        <div className="card" style={{ padding: 24 }}>
          <ProfileEditor user={user} />
        </div>
        <AccountActions email={user.email} />
      </div>
    </main>
  );
}
