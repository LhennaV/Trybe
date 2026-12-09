"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Hobby } from "@/shared/contracts/hobbies";
import type { PostCard } from "@/shared/contracts/posts";
import { apiRequest } from "@/components/api/request";
import { fetchFeed } from "@/components/posts/postApi";
import { useMe } from "@/components/profile/useMe";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import FeedEmpty from "./FeedEmpty";
import FeedGrid from "./FeedGrid";
import FeedGridSkeleton from "./FeedGridSkeleton";

// The first chip shows everything. It's "For you" when logged in with
// hobbies (the chips are your hobbies) and "All" otherwise (every hobby).
const ALL = "all";

type FeedState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; posts: PostCard[]; nextCursor: string | null; loadingMore: boolean; moreError: string };

// Hobby chips plus the grid they filter (POST-03, POST-05), from GET /api/feed.
// Changing the chip starts over from the newest post; scrolling near the end
// loads the next page (the button does the same, for keyboards and as a fallback).
export default function HobbyFilter({ children }: { children?: React.ReactNode }) {
  const meState = useMe();
  const myHobbies = meState.status === "ready" ? meState.me.hobbies : [];
  const [allHobbies, setAllHobbies] = useState<Hobby[]>([]);
  const [selected, setSelected] = useState(ALL);
  const [feed, setFeed] = useState<FeedState>({ status: "loading" });
  // Ignores answers for a chip that's no longer selected.
  const requestId = useRef(0);

  const forYou = myHobbies.length > 0;
  const chips: Hobby[] = forYou ? myHobbies : allHobbies;
  const selectedHobby = chips.find((hobby) => hobby.slug === selected);

  useEffect(() => {
    if (forYou || meState.status === "loading") return;
    let active = true;
    void apiRequest<Hobby[]>("/api/hobbies").then((result) => {
      if (active && result.ok) setAllHobbies(result.data);
    });
    return () => {
      active = false;
    };
  }, [forYou, meState.status]);

  const loadFirstPage = useCallback(async (hobby: string) => {
    const id = ++requestId.current;
    setFeed({ status: "loading" });
    const result = await fetchFeed({ hobby: hobby === ALL ? undefined : hobby });
    if (id !== requestId.current) return;
    setFeed(
      result.ok
        ? { status: "ready", posts: result.data.items, nextCursor: result.data.nextCursor, loadingMore: false, moreError: "" }
        : { status: "error", message: result.message },
    );
  }, []);

  useEffect(() => {
    // Fetching on mount and on chip change is what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadFirstPage(selected);
  }, [selected, loadFirstPage]);

  const loadMore = useCallback(async () => {
    if (feed.status !== "ready" || !feed.nextCursor || feed.loadingMore) return;
    const id = requestId.current;
    setFeed({ ...feed, loadingMore: true, moreError: "" });
    const result = await fetchFeed({ hobby: selected === ALL ? undefined : selected, cursor: feed.nextCursor });
    if (id !== requestId.current) return;
    setFeed((current) => {
      if (current.status !== "ready") return current;
      if (!result.ok) return { ...current, loadingMore: false, moreError: result.message };
      // A post can't show twice, even if two pages overlap.
      const seen = new Set(current.posts.map((post) => post.id));
      return {
        ...current,
        posts: [...current.posts, ...result.data.items.filter((post) => !seen.has(post.id))],
        nextCursor: result.data.nextCursor,
        loadingMore: false,
      };
    });
  }, [feed, selected]);

  // Load the next page when the end of the grid scrolls into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadMore();
    }, { rootMargin: "600px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore]);

  return (
    <>
      <div
        role="group"
        aria-label="Filter by hobby"
        // The vertical padding keeps the chips' enlarged tap targets from being clipped
        // by the scroll container. The negative margin cancels it out visually.
        className="-mx-4 -my-1.5 flex gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none]"
      >
        <Chip selected={selected === ALL} onClick={() => setSelected(ALL)} className="shrink-0 whitespace-nowrap">
          {forYou ? "For you" : "All"}
        </Chip>
        {chips.map((hobby) => (
          <Chip
            key={hobby.id}
            selected={selected === hobby.slug}
            onClick={() => setSelected(hobby.slug)}
            className="shrink-0 whitespace-nowrap"
          >
            {hobby.name}
          </Chip>
        ))}
      </div>

      {children}

      {feed.status === "loading" && <FeedGridSkeleton />}

      {feed.status === "error" && (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-body-m text-ink-600">{feed.message}</p>
          <Button variant="ghost" onClick={() => void loadFirstPage(selected)}>
            Try again
          </Button>
        </div>
      )}

      {feed.status === "ready" &&
        (feed.posts.length > 0 ? (
          <>
            <FeedGrid posts={feed.posts} />
            <div ref={sentinel} className="flex flex-col items-center gap-2 pb-4">
              {feed.moreError && (
                <p role="alert" className="text-body-s text-ink-600">
                  {feed.moreError}
                </p>
              )}
              {feed.nextCursor && (
                <Button variant="ghost" onClick={() => void loadMore()} disabled={feed.loadingMore}>
                  {feed.loadingMore ? "Loading…" : "Show more"}
                </Button>
              )}
            </div>
          </>
        ) : (
          <FeedEmpty hobby={selectedHobby?.name} />
        ))}
    </>
  );
}
