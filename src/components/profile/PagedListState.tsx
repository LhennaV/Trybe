"use client";

import type { ReactNode } from "react";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import { EmptyTab } from "./ProfileTabs";
import type { PagedList } from "./usePagedList";

type PagedListStateProps<T> = {
  list: PagedList<T>;
  retry: () => void;
  loadMore: () => void;
  empty: ReactNode;
  // Renders the loaded items.
  children: (items: T[]) => ReactNode;
};

// Loading, error, empty, and "Show more" for a profile tab, so each tab only
// says how to draw its items.
export default function PagedListState<T>({ list, retry, loadMore, empty, children }: PagedListStateProps<T>) {
  if (list.status === "loading") {
    return (
      <div className="flex flex-col gap-2.5" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-20 w-full rounded-card" />
        <Skeleton className="h-20 w-full rounded-card" />
      </div>
    );
  }

  if (list.status === "error") {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
        <p className="text-body-s text-ink-600">{list.message}</p>
        <Button variant="ghost" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  if (list.items.length === 0) return <EmptyTab>{empty}</EmptyTab>;

  return (
    <>
      {children(list.items)}
      {list.moreError && (
        <p role="alert" className="text-center text-body-s text-ink-600">
          {list.moreError}
        </p>
      )}
      {list.nextCursor && (
        <Button variant="ghost" fullWidth onClick={loadMore} disabled={list.loadingMore}>
          {list.loadingMore ? "Loading…" : "Show more"}
        </Button>
      )}
    </>
  );
}
