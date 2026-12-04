import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell">
      <div className="narrow empty stack" style={{ alignItems: "center", marginTop: 60 }}>
        <span style={{ fontSize: "2.6rem" }}>🫧</span>
        <h2>Nothing here</h2>
        <p>This page doesn&apos;t exist, or it lives in a group you&apos;re not part of.</p>
        <Link href="/" className="btn">
          Back home
        </Link>
      </div>
    </main>
  );
}
