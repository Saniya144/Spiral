import { redirect } from "next/navigation";
import { getAuthIdentity } from "@/lib/auth";
import { PasswordForm } from "@/components/PasswordForm";

export const metadata = { title: "Choose a new password" };

export default async function ResetPassword() {
  // The reset link signs you in for this one purpose; without it there's nothing to reset.
  if (!(await getAuthIdentity())) redirect("/login?error=expired");
  return (
    <main className="shell">
      <div className="narrow" style={{ maxWidth: 460, paddingTop: 40 }}>
        <div className="card paper-edge stack" style={{ padding: 28, gap: 18 }}>
          <h1 style={{ fontSize: "2rem" }}>Choose a new password</h1>
          <PasswordForm after="/auth/finish" />
        </div>
      </div>
    </main>
  );
}
