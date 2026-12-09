"use client";

import type { ReactNode } from "react";
import type { Item } from "@/shared/contracts/items";
import { toolFromItem } from "@/components/posts/toolItem";
import ToolRow from "@/components/ui/ToolRow";
import PagedListState from "./PagedListState";
import { usePagedList } from "./usePagedList";

// A profile's "For trade" tab (PROF-03): GET /api/users/:handle/items, gear
// that's up for trade and still available.
export default function UserGearTab({ handle, empty }: { handle: string; empty: ReactNode }) {
  const { list, retry, loadMore } = usePagedList<Item>(`/api/users/${encodeURIComponent(handle)}/items`);
  return (
    <PagedListState list={list} retry={retry} loadMore={() => void loadMore()} empty={empty}>
      {(items) => items.map((item) => <ToolRow key={item.id} tool={toolFromItem(item)} />)}
    </PagedListState>
  );
}
