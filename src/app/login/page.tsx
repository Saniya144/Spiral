import { redirect } from "next/navigation";
import { getAuthIdentity, getCurrentUser, safeNext } from "@/lib/auth";
import { supabaseConfigured } from "@/lib/supabase/config";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  expired: "That link expired or was already used — request a fresh one below.",
  other_browser: "That link was opened in a different browser than the one you signed in from. Sign in again here, or open the link in the original browser.",
  not_invited: "Spiral is in private beta, and that email isn't on the guest list yet. Ask the friend who invited you to add it.",
  auth: "Something went wrong signing you in. Please try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }) {
  const { next, error, mode } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next) ?? "/");
  // signed in to Supabase but no profile yet (e.g. came back mid-sign-in) → finish setting up
  if (!error && (await getAuthIdentity())) redirect(`/auth/finish${next ? `?next=${encodeURIComponent(next)}` : ""}`);

  return (
    <main className="shell">
      <div className="narrow" style={{ maxWidth: 460, paddingTop: 40 }}>
        <div className="card paper-edge stack" style={{ padding: 28, gap: 18 }}>
          <h1 style={{ fontSize: "2rem" }}>Come on in ✿</h1>
          {error && <p className="error">{ERRORS[error] ?? ERRORS.auth}</p>}
          {supabaseConfigured ? (
            <LoginForm next={safeNext(next) ?? undefined} initialMode={mode === "signup" ? "signup" : "signin"} />
          ) : (
            <p className="warn">
              Sign-in isn&apos;t set up yet: add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to your environment
              variables (see the README).
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
