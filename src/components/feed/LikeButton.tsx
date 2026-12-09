"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Heart } from "@phosphor-icons/react";
import { loginHref, setLiked } from "@/components/posts/postApi";

type LikeButtonProps = {
  postId: string;
  postTitle: string;
  liked: boolean;
  likeCount: number;
  // Post detail shows the count next to the heart. Feed cards hide it.
  showCount?: boolean;
  size?: number;
};

// Like a post (POST-06). Flips right away, then settles on what the server
// says; goes back if the request fails. Logged out: off to log in.
// The ::before keeps the tap target at least 44px even for the 16px heart.
export default function LikeButton({ postId, postTitle, liked: initialLiked, likeCount, showCount, size = 16 }: LikeButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState({ liked: initialLiked, count: likeCount });
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    const previous = state;
    const liked = !previous.liked;
    setState({ liked, count: Math.max(0, previous.count + (liked ? 1 : -1)) });
    setBusy(true);
    const result = await setLiked(postId, liked);
    setBusy(false);
    if (result.ok) {
      setState({ liked: result.data.likedByMe, count: result.data.likeCount });
      return;
    }
    setState(previous);
    if (result.code === "UNAUTHENTICATED") router.push(loginHref(pathname));
  }

  return (
    <button
      type="button"
      aria-pressed={state.liked}
      aria-label={`Like ${postTitle}`}
      onClick={toggle}
      className="relative flex items-center gap-1.5 text-body-s font-bold text-ink-600 before:absolute before:-inset-3.5"
    >
      <Heart
        size={size}
        weight={state.liked ? "fill" : "bold"}
        className={state.liked || showCount ? "text-status-danger" : "text-ink-400"}
        aria-hidden
      />
      {showCount && <span aria-live="polite">{state.count}</span>}
    </button>
  );
}
