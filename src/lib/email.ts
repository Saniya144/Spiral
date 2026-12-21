/**
 * App emails (group invites) via Resend. Sign-in emails (confirm, reset
 * password, email links) are sent by Supabase Auth — point Supabase's SMTP
 * settings at Resend so they come from your domain too.
 */
import "server-only";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendInviteEmail(opts: { to: string; groupName: string; inviterName: string; link: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n✉️  Invite for ${opts.to} to "${opts.groupName}": ${opts.link}\n`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Spiral <onboarding@resend.dev>",
      to: opts.to,
      subject: `${opts.inviterName || "A friend"} invited you to ${opts.groupName} on Spiral`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px;background:#FBF7F0;border-radius:16px;color:#2B2433">
  <h2 style="margin:0 0 12px">You're invited ✿</h2>
  <p>${esc(opts.inviterName || "A friend")} invited you to <strong>${esc(opts.groupName)}</strong> — a cozy space to share things you're into and actually talk about them.</p>
  <p style="margin:24px 0"><a href="${opts.link}" style="background:#F48FB1;color:#2B2433;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700;border:1.5px solid #2B2433">Join ${esc(opts.groupName)}</a></p>
  <p style="color:#8D8496;font-size:13px">Or paste this link into your browser: ${opts.link}</p>
</div>`,
    }),
  });
  if (!res.ok) console.error("Resend error", await res.text());
  return res.ok;
}
