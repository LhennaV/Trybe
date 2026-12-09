"use client";

import type { ReactNode } from "react";
import type { PostCard } from "@/shared/contracts/posts";
import FeedGrid from "@/components/feed/FeedGrid";
import PagedListState from "./PagedListState";
import { usePagedList } from "./usePagedList";

// A profile's posts tab (PROF-02, PROF-03): GET /api/users/:handle/posts,
// the same cards as the feed.
export default function UserPostsTab({ handle, empty }: { handle: string; empty: ReactNode }) {
  const { list, retry, loadMore } = usePagedList<PostCard>(`/api/users/${encodeURIComponent(handle)}/posts`);
  return (
    <PagedListState list={list} retry={retry} loadMore={() => void loadMore()} empty={empty}>
      {(posts) => <FeedGrid posts={posts} />}
    </PagedListState>
  );
}
