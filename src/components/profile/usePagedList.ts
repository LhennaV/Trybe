"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Page } from "@/shared/contracts/common";
import { apiRequest } from "@/components/api/request";

export type PagedList<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: T[]; nextCursor: string | null; loadingMore: boolean; moreError: string };

// One of our paged GET endpoints ({ items, nextCursor }), for profile tabs.
// `path` has no cursor; loadMore adds it. A new path starts over.
export function usePagedList<T extends { id: string }>(path: string, limit = 20) {
  const [list, setList] = useState<PagedList<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const pathRef = useRef(path);

  const url = useCallback(
    (cursor?: string | null) => {
      const params = new URLSearchParams({ limit: String(limit) });
      if (cursor) params.set("cursor", cursor);
      return `${path}${path.includes("?") ? "&" : "?"}${params}`;
    },
    [path, limit],
  );

  useEffect(() => {
    let active = true;
    pathRef.current = path;
    void apiRequest<Page<T>>(url()).then((result) => {
      if (!active) return;
      setList(
        result.ok
          ? { status: "ready", items: result.data.items, nextCursor: result.data.nextCursor, loadingMore: false, moreError: "" }
          : { status: "error", message: result.message },
      );
    });
    return () => {
      active = false;
    };
  }, [path, url, attempt]);

  const retry = useCallback(() => {
    setList({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const loadMore = useCallback(async () => {
    if (list.status !== "ready" || !list.nextCursor || list.loadingMore) return;
    const forPath = path;
    setList({ ...list, loadingMore: true, moreError: "" });
    const result = await apiRequest<Page<T>>(url(list.nextCursor));
    if (pathRef.current !== forPath) return;
    setList((current) => {
      if (current.status !== "ready") return current;
      if (!result.ok) return { ...current, loadingMore: false, moreError: result.message };
      const seen = new Set(current.items.map((item) => item.id));
      return {
        ...current,
        items: [...current.items, ...result.data.items.filter((item) => !seen.has(item.id))],
        nextCursor: result.data.nextCursor,
        loadingMore: false,
      };
    });
  }, [list, path, url]);

  return { list, retry, loadMore };
}
