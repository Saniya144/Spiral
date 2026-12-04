"use client";
import type { ReactionSummary } from "@/lib/queries";
import { Reactions, useReactions } from "@/components/Reactions";

export function ItemReactions({ itemId, initial, viewerId }: { itemId: string; initial: ReactionSummary[]; viewerId: string }) {
  const { list, toggle } = useReactions("item", itemId, initial);
  return <Reactions list={list} toggle={toggle} viewerId={viewerId} />;
}
