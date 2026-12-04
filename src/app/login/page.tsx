import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  if (await getCurrentUser()) redirect(next ?? "/");
  return (
    <main className="shell">
      <div className="narrow" style={{ maxWidth: 460, paddingTop: 48 }}>
        <div className="card paper-edge stack" style={{ padding: 28, gap: 18 }}>
          <h1 style={{ fontSize: "2rem" }}>Come on in ✿</h1>
          <p className="muted">We&apos;ll email you a one-time link. No passwords.</p>
          {error === "expired" && <p className="error">That link expired or was already used — grab a fresh one.</p>}
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
