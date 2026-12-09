"use client";

import type { ReactNode } from "react";
import type { Review } from "@/shared/contracts/trades";
import PagedListState from "./PagedListState";
import ReviewRow from "./ReviewRow";
import { usePagedList } from "./usePagedList";

// A profile's reviews tab (PROF-03): GET /api/users/:handle/reviews, only
// ratings already shown (both rated, or 7 days passed).
export default function UserReviewsTab({ handle, empty }: { handle: string; empty: ReactNode }) {
  const { list, retry, loadMore } = usePagedList<Review>(`/api/users/${encodeURIComponent(handle)}/reviews`);
  return (
    <PagedListState list={list} retry={retry} loadMore={() => void loadMore()} empty={empty}>
      {(reviews) => reviews.map((review) => <ReviewRow key={review.id} review={review} />)}
    </PagedListState>
  );
}
