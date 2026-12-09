import { ITEM_CONDITION_LABELS, type Item } from "@/shared/contracts/items";
import type { ToolItem } from "@/components/posts/samplePostDetails";

// An item from the API as a ToolRow. "Trade" shows only while it can still
// be traded: up for trade and not reserved or traded already.
export function toolFromItem(item: Item): ToolItem {
  return {
    id: item.id,
    name: item.name,
    condition: ITEM_CONDITION_LABELS[item.condition],
    category: item.category.name,
    upForTrade: item.upForTrade && item.status === "available",
    lookingFor: item.lookingFor ?? undefined,
    thumbUrl: item.photos[0]?.thumbUrl ?? null,
  };
}
