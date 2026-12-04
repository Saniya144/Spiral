"use client";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";

export function ItemMenu({ itemId, groupId }: { itemId: string; groupId: string }) {
  const router = useRouter();
  return (
    <button
      className="btn ghost small"
      onClick={async () => {
        if (!confirm("Remove this share and its whole conversation?")) return;
        await api(`/api/items/${itemId}`, { method: "DELETE" });
        toast("Removed");
        router.push(`/g/${groupId}`);
      }}
    >
      🗑 Remove
    </button>
  );
}
