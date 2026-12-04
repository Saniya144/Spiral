import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ProfileEditor } from "@/components/ProfileEditor";

export const metadata = { title: "Welcome" };

export default async function Welcome({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { next } = await searchParams;
  return (
    <main className="shell">
      <div className="narrow" style={{ maxWidth: 520, paddingTop: 32 }}>
        <div className="card paper-edge stack" style={{ padding: 28, gap: 18 }}>
          <h1 style={{ fontSize: "2rem" }}>Hi there! 👋</h1>
          <p className="muted">Tell your friends who you are. You can add prompts and interests later.</p>
          <ProfileEditor user={user} onboarding next={next && next.startsWith("/") ? next : "/"} />
        </div>
      </div>
    </main>
  );
}
