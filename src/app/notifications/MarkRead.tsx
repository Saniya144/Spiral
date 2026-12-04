"use client";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function MarkRead({ hasUnread }: { hasUnread: boolean }) {
  const router = useRouter();
  if (!hasUnread) return null;
  return (
    <button
      className="btn soft small"
      onClick={async () => {
        await api("/api/notifications", { method: "POST" });
        router.refresh();
      }}
    >
      Mark all as read
    </button>
  );
}
