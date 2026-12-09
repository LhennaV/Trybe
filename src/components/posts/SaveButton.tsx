"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BookmarkSimple } from "@phosphor-icons/react";
import { loginHref, setSaved } from "@/components/posts/postApi";
import IconButton from "@/components/ui/IconButton";

// Save a post (POST-07). A simple save for now; boards are an open decision.
// Flips right away and goes back if the request fails.
export default function SaveButton({
  postId,
  postTitle,
  saved: initialSaved,
}: {
  postId: string;
  postTitle: string;
  saved: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [saved, setSavedState] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    const next = !saved;
    setSavedState(next);
    setBusy(true);
    const result = await setSaved(postId, next);
    setBusy(false);
    if (result.ok) {
      setSavedState(result.data.savedByMe);
      return;
    }
    setSavedState(!next);
    if (result.code === "UNAUTHENTICATED") router.push(loginHref(pathname));
  }

  return (
    <IconButton
      label={saved ? `Unsave ${postTitle}` : `Save ${postTitle}`}
      aria-pressed={saved}
      className={`ml-auto lg:ml-0 lg:size-12 ${saved ? "text-brand-plum" : ""}`}
      onClick={toggle}
    >
      <BookmarkSimple size={20} weight={saved ? "fill" : "bold"} aria-hidden />
    </IconButton>
  );
}
