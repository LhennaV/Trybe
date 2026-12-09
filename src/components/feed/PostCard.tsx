import Image from "next/image";
import Link from "next/link";
import { ArrowsLeftRight, Camera } from "@phosphor-icons/react/dist/ssr";
import type { Photo } from "@/shared/contracts/photos";
import type { PostCard as PostCardData } from "@/shared/contracts/posts";
import Avatar from "@/components/ui/Avatar";
import LikeButton from "./LikeButton";

// A card from the API (GET /api/feed and friends). The cover is optional only
// for screens still on sample posts, which have no photos.
export type CardPost = Omit<PostCardData, "cover"> & { cover: Photo | null };

// Photo boxes keep the Figma proportions (174px wide, 236px or 168px tall)
// so the layout doesn't jump while images load. Portrait photos get the tall box.
const photoAspect = {
  tall: "aspect-[174/236]",
  short: "aspect-[174/168]",
};

function shapeOf(cover: Photo | null): keyof typeof photoAspect {
  return cover && cover.height > cover.width * 1.15 ? "tall" : "short";
}

export default function PostCard({ post }: { post: CardPost }) {
  return (
    <article className="flex flex-col gap-2">
      <Link
        href={`/posts/${post.id}`}
        className="flex flex-col gap-2 rounded-photo"
      >
        <div
          className={`relative w-full overflow-hidden rounded-photo bg-brand-box-soft ${photoAspect[shapeOf(post.cover)]}`}
        >
          {post.cover ? (
            <Image
              src={post.cover.url}
              alt={post.title}
              fill
              sizes="(min-width: 1024px) 20vw, (min-width: 768px) 33vw, 50vw"
              className="object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-brand-box-dark/40">
              <Camera size={32} weight="bold" aria-hidden />
            </div>
          )}

          {/* Inspiration-only posts get no pill, so the two types read differently. */}
          {post.upForTrade && (
            <span className="absolute top-2 left-2 flex items-center gap-1 rounded-chip bg-surface-white py-[5px] pr-2.5 pl-2 text-caption font-extrabold text-brand-plum">
              <ArrowsLeftRight size={12} weight="bold" aria-hidden />
              Up for trade
            </span>
          )}
        </div>

        <h3 className="text-body-s font-bold text-ink-900">{post.title}</h3>
      </Link>

      <div className="flex items-center gap-1.5">
        <Avatar
          name={post.author.handle}
          src={post.author.photoUrl}
          size={20}
        />
        <span className="min-w-0 flex-1 truncate text-caption text-ink-600">
          @{post.author.handle}
        </span>
        <LikeButton
          postId={post.id}
          postTitle={post.title}
          liked={post.likedByMe}
          likeCount={post.likeCount}
        />
      </div>
    </article>
  );
}
