"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CaretLeft, MapPin, Tag } from "@phosphor-icons/react";
import type { PostDetail } from "@/shared/contracts/posts";
import LikeButton from "@/components/feed/LikeButton";
import PostDetailSkeleton from "@/components/posts/PostDetailSkeleton";
import PostMoreMenu from "@/components/posts/PostMoreMenu";
import PostPhotos from "@/components/posts/PostPhotos";
import SaveButton from "@/components/posts/SaveButton";
import { fetchPost } from "@/components/posts/postApi";
import { toolFromItem } from "@/components/posts/toolItem";
import { useMe } from "@/components/profile/useMe";
import Avatar from "@/components/ui/Avatar";
import Button, { buttonClassName } from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import ToolRow from "@/components/ui/ToolRow";

type LoadState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "error"; message: string }
  | { status: "ready"; post: PostDetail };

// A post (POST-04), from GET /api/posts/:id. Loaded in the browser so likes,
// saves, and blocks match the person looking at it.
export default function PostDetailView({ id }: { id: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchPost(id).then((result) => {
      if (!active) return;
      if (result.ok) setState({ status: "ready", post: result.data });
      else if (result.code === "NOT_FOUND") setState({ status: "not-found" });
      else setState({ status: "error", message: result.message });
    });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  if (state.status === "loading") return <PostDetailSkeleton />;

  if (state.status !== "ready") {
    const notFound = state.status === "not-found";
    return (
      <div role="alert" className="mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 py-16 text-center">
        <h1 className="font-display text-display-m text-ink-900">
          {notFound ? "This post is gone" : "Something went wrong"}
        </h1>
        <p className="text-body-m text-ink-600">
          {notFound ? "It may have been deleted, or it isn't available to you." : state.message}
        </p>
        {notFound ? (
          <Link href="/feed" className={buttonClassName()}>
            Back to feed
          </Link>
        ) : (
          <Button
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        )}
      </div>
    );
  }

  return <PostDetailContent post={state.post} />;
}

function PostDetailContent({ post }: { post: PostDetail }) {
  const meState = useMe();
  const isMine = meState.status === "ready" && meState.me.id === post.author.id;
  const tools = post.items.map(toolFromItem);
  const tradeableCount = tools.filter((tool) => tool.upForTrade).length;
  const { author } = post;
  // City, rating, and the new trader badge (trust signals, not guarantees).
  const details = [
    author.city,
    author.tradeCount > 0 && author.rating !== null
      ? `★ ${author.rating.toFixed(1)} (${author.tradeCount} ${author.tradeCount === 1 ? "trade" : "trades"})`
      : null,
    author.isNewTrader ? "New trader" : null,
  ].filter((part): part is string => Boolean(part));

  return (
    <div className="mx-auto flex w-full max-w-md md:max-w-2xl flex-1 flex-col lg:grid lg:max-w-[1144px] lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8 lg:px-10 lg:pt-7 lg:pb-10">
      <div className="flex flex-col lg:gap-3">
        <Link href="/feed" className="hidden min-h-11 items-center gap-3 text-body-s text-ink-600 lg:flex">
          <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-line bg-surface-white text-ink-900">
            <CaretLeft size={20} weight="bold" aria-hidden />
          </span>
          Back to feed
        </Link>

        <PostPhotos
          photos={post.photos}
          title={post.title}
          overlay={
            <div className="absolute inset-x-4 top-[max(8px,env(safe-area-inset-top))] flex gap-2 lg:hidden">
              <IconButton href="/feed" label="Back to feed">
                <CaretLeft size={20} weight="bold" aria-hidden />
              </IconButton>
              <SaveButton postId={post.id} postTitle={post.title} saved={post.savedByMe} />
              <PostMoreMenu postId={post.id} authorHandle={author.handle} />
            </div>
          }
        />
      </div>

      <div className="flex flex-col gap-3.5 p-4 pb-[calc(76px+max(30px,env(safe-area-inset-bottom)))] lg:p-0 lg:pb-0">
        <div className="flex items-center gap-2.5">
          <Link href={`/users/${author.handle}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl">
            <Avatar name={author.displayName || author.handle} src={author.photoUrl} size={40} />
            <div className="flex min-w-0 flex-1 flex-col gap-px">
              <p className="text-body-m font-bold text-ink-900">@{author.handle}</p>
              {details.length > 0 && (
                <p className="flex items-center gap-1 text-caption text-ink-600">
                  {author.city && <MapPin size={12} weight="bold" aria-hidden />}
                  {details.join(" · ")}
                </p>
              )}
            </div>
          </Link>
          <div className="hidden lg:block">
            <PostMoreMenu postId={post.id} authorHandle={author.handle} />
          </div>
        </div>

        <h1 className="font-display text-display-m text-ink-900 lg:text-display-l">{post.title}</h1>
        {post.caption && <p className="whitespace-pre-line text-body-m text-ink-600">{post.caption}</p>}

        <ul className="flex flex-wrap gap-2" aria-label="Hobby">
          <li className="rounded-chip border-[1.5px] border-brand-plum bg-brand-plum px-3.5 py-2 text-body-s font-bold text-surface-white">
            {post.hobby.name}
          </li>
        </ul>

        {tools.length > 0 && (
          <>
            <div className="flex items-center gap-2 pt-1">
              <Tag size={18} weight="bold" className="text-brand-plum" aria-hidden />
              <h2 className="text-title-m text-ink-900">Tools used</h2>
              <p className="ml-auto text-caption text-ink-400">
                {tradeableCount} of {tools.length} up for trade
              </p>
            </div>
            {tools.map((tool) => (
              <ToolRow key={tool.id} tool={tool} />
            ))}
          </>
        )}

        {/* Fixed to the bottom on mobile, inline under the details on desktop. */}
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface-white lg:static lg:border-0 lg:bg-transparent">
          <div className="mx-auto flex max-w-md md:max-w-2xl items-center gap-3 px-4 pt-3 pb-[max(30px,env(safe-area-inset-bottom))] lg:max-w-none lg:px-0 lg:pt-1 lg:pb-0">
            <span className="lg:flex lg:min-h-12 lg:items-center lg:rounded-button lg:border-[1.5px] lg:border-line lg:bg-surface-white lg:px-3.5">
              <LikeButton postId={post.id} postTitle={post.title} liked={post.likedByMe} likeCount={post.likeCount} showCount size={22} />
            </span>
            <span className="hidden lg:block">
              <SaveButton postId={post.id} postTitle={post.title} saved={post.savedByMe} />
            </span>
            {/* Inspiration-only posts have nothing to trade, and you can't trade with yourself. */}
            {tradeableCount > 0 && !isMine && (
              <Link href={`/posts/${post.id}/propose`} className={buttonClassName({ className: "flex-1" })}>
                Propose a trade
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
