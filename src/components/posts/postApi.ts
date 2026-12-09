import type { Page } from "@/shared/contracts/common";
import type {
  LikeResult,
  PostCard,
  PostDetail,
  SaveResult,
} from "@/shared/contracts/posts";
import { apiRequest } from "@/components/api/request";

// Feed, post detail, likes, and saves (POST-03 to POST-07). Plain TS so the
// screens stay thin.

export const FEED_PAGE_SIZE = 20;

// GET /api/feed. `hobby` is a slug; leave it out for every hobby.
export function fetchFeed(
  options: { hobby?: string; cursor?: string | null } = {},
) {
  const params = new URLSearchParams({ limit: String(FEED_PAGE_SIZE) });
  if (options.hobby) params.set("hobby", options.hobby);
  if (options.cursor) params.set("cursor", options.cursor);
  return apiRequest<Page<PostCard>>(`/api/feed?${params}`);
}

export function fetchPost(id: string) {
  return apiRequest<PostDetail>(`/api/posts/${encodeURIComponent(id)}`);
}

// POST likes, DELETE unlikes. Safe to repeat.
export function setLiked(postId: string, liked: boolean) {
  return apiRequest<LikeResult>(
    `/api/posts/${encodeURIComponent(postId)}/like`,
    { method: liked ? "POST" : "DELETE" },
  );
}

export function setSaved(postId: string, saved: boolean) {
  return apiRequest<SaveResult>(
    `/api/posts/${encodeURIComponent(postId)}/save`,
    { method: saved ? "POST" : "DELETE" },
  );
}

// Where to send a logged-out person who tried to like or save: the login
// page, then back to where they were.
export function loginHref(path: string) {
  return `/login?next=${encodeURIComponent(path)}`;
}
