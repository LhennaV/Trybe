import Link from "next/link";
import type { Review } from "@/shared/contracts/trades";
import Avatar from "@/components/ui/Avatar";
import StarRating from "./StarRating";

const monthYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });

// One review on a profile (PROF-03, RATE-02). The author is null when they
// deleted their account.
export default function ReviewRow({ review }: { review: Review }) {
  const { author } = review;
  const name = author ? `@${author.handle}` : "Deleted user";

  return (
    <article className="flex flex-col gap-2 rounded-card border-[1.5px] border-line bg-surface-white px-3.5 py-3">
      <div className="flex items-center gap-2.5">
        <Avatar name={author?.displayName || author?.handle || "Deleted user"} src={author?.photoUrl} size={32} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {author ? (
            <Link href={`/users/${author.handle}`} className="w-fit text-body-s font-bold text-ink-900">
              {name}
            </Link>
          ) : (
            <p className="text-body-s font-bold text-ink-600">{name}</p>
          )}
          <p className="flex items-center gap-2 text-caption text-ink-400">
            <StarRating value={review.score} />
            <time dateTime={review.createdAt}>{monthYear.format(new Date(review.createdAt))}</time>
          </p>
        </div>
      </div>

      {review.tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
          {review.tags.map((tag) => (
            <li key={tag} className="rounded-chip bg-brand-lavender-soft px-2.5 py-1 text-caption font-bold text-brand-plum">
              {tag}
            </li>
          ))}
        </ul>
      )}

      {review.note && <p className="whitespace-pre-line text-body-s text-ink-600">{review.note}</p>}
    </article>
  );
}
