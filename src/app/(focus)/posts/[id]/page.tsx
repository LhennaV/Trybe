import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import PostDetailSkeleton from "@/components/posts/PostDetailSkeleton";
import PostDetailView from "@/components/posts/PostDetailView";
import { AppError } from "@/server/errors";
import { getPostDetail } from "@/server/posts/read";

const DESCRIPTION_MAX = 160;

// cacheComponents needs one known id to prerender the page shell (the layout
// reads the pathname). Real post ids render on request; this placeholder just
// shows "Post not found". See the generateStaticParams docs, "With Cache Components".
export function generateStaticParams() {
  return [{ id: "__placeholder__" }];
}

// Title and description for link previews and search engines, from the public
// post (no viewer). Anything missing or hidden gets "Post not found".
export async function generateMetadata(
  props: PageProps<"/posts/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  // Read at request time, never while building (the build has no database).
  await connection();
  if (!z.uuid().safeParse(id).success) return { title: "Post not found" };
  try {
    const post = await getPostDetail(id, null);
    const caption = post.caption.replace(/\s+/g, " ").trim();
    return {
      title: post.title,
      description:
        caption.length > DESCRIPTION_MAX
          ? `${caption.slice(0, DESCRIPTION_MAX - 1)}…`
          : caption ||
            `${post.hobby.name} gear from @${post.author.handle} on Trybe.`,
    };
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND")
      return { title: "Post not found" };
    throw error;
  }
}

// Not async: the shell (skeleton) renders right away so navigating from the
// feed feels instant. The post itself loads in the browser (PostDetailView),
// so likes, saves, and blocks match the person looking at it.
export default function PostDetailPage(props: PageProps<"/posts/[id]">) {
  return (
    <Suspense fallback={<PostDetailSkeleton />}>
      <PostDetail params={props.params} />
    </Suspense>
  );
}

async function PostDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Marks the page as rendered per request, which the metadata needs (it
  // reads the database). Without it the build refuses to prerender.
  await connection();
  return <PostDetailView id={id} />;
}
