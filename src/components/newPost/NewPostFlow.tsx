"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CaretLeft, X } from "@phosphor-icons/react";
import type { Hobby } from "@/shared/contracts/hobbies";
import { createPostSchema } from "@/shared/contracts/posts";
import { firstFieldErrors, zodFieldErrors } from "@/components/api/request";
import Button from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import { DESKTOP_QUERY, useMediaQuery } from "@/components/ui/useMediaQuery";
import DetailsStep from "./DetailsStep";
import PhotoStep from "./PhotoStep";
import { createItem, createPost, uploadPhoto } from "./newPostApi";
import { addPhotos, type PickedPhoto, type ToolDraft } from "./photos";

// Two-step new post flow (POST-01). Nothing is saved until "Share post":
// then each photo is shrunk and uploaded (TRD section 13), each new tool
// becomes an item, and the post is created with their ids. Anything that
// already went through is remembered, so a retry after an error doesn't
// upload or create it twice. Unused uploads are cleaned up by the daily
// orphan photo job.
export default function NewPostFlow() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [tools, setTools] = useState<ToolDraft[]>([]);
  const [hobby, setHobby] = useState<Hobby | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const desktop = useMediaQuery(DESKTOP_QUERY);

  // Free all preview URLs (post and tool photos) when leaving the screen.
  const previewsRef = useRef({ photos, tools });
  useEffect(() => {
    previewsRef.current = { photos, tools };
  }, [photos, tools]);
  useEffect(
    () => () => {
      previewsRef.current.photos.forEach((photo) => URL.revokeObjectURL(photo.url));
      previewsRef.current.tools.forEach((tool) => URL.revokeObjectURL(tool.photo.url));
    },
    [],
  );

  async function share(form: HTMLFormElement) {
    const data = new FormData(form);
    const title = String(data.get("title") ?? "");
    const caption = String(data.get("caption") ?? "");

    // Check what the browser can before uploading anything. Photo and item
    // ids don't exist yet, so stand-ins are used for those two fields.
    const check = createPostSchema.safeParse({
      title,
      caption,
      hobbyId: hobby?.id ?? "",
      photoIds: photos.map(() => crypto.randomUUID()),
      itemIds: tools.map(() => crypto.randomUUID()),
    });
    if (!check.success) {
      setErrors(zodFieldErrors(check.error));
      setNotice(hobby ? "" : "Pick a hobby so people browsing it can find your post.");
      return;
    }

    setBusy(true);
    setErrors({});
    setNotice("");
    try {
      // The ids are written onto the same photo and tool objects held in
      // state, on purpose: they don't change what's shown, and a retry
      // reads them to skip what's already done.
      // 1. Post photos, in order (the first is the cover).
      const photoIds: string[] = [];
      for (const [index, photo] of photos.entries()) {
        if (!photo.uploadedId) {
          setProgress(`Uploading photo ${index + 1} of ${photos.length}…`);
          const result = await uploadPhoto(photo.file);
          if (!result.ok) return fail(`Photo ${index + 1}: ${result.message}`);
          photo.uploadedId = result.data.id;
        }
        photoIds.push(photo.uploadedId);
      }

      // 2. New tools: their photo, then the item.
      const itemIds: string[] = [];
      for (const [index, tool] of tools.entries()) {
        if (!tool.itemId) {
          setProgress(`Adding ${tool.name} (${index + 1} of ${tools.length})…`);
          if (!tool.photo.uploadedId) {
            const upload = await uploadPhoto(tool.photo.file);
            if (!upload.ok) return fail(`${tool.name}: ${upload.message}`);
            tool.photo.uploadedId = upload.data.id;
          }
          const item = await createItem({
            name: tool.name,
            categoryId: tool.categoryId,
            condition: tool.condition,
            photoIds: [tool.photo.uploadedId],
            upForTrade: tool.upForTrade,
            lookingFor: tool.upForTrade && tool.lookingFor ? tool.lookingFor : undefined,
          });
          if (!item.ok) return fail(`${tool.name}: ${item.message}`);
          tool.itemId = item.data.id;
        }
        itemIds.push(tool.itemId);
      }

      // 3. The post itself.
      setProgress("Sharing your post…");
      const post = await createPost({ ...check.data, photoIds, itemIds });
      if (!post.ok) {
        setErrors(firstFieldErrors(post.fields));
        return fail(post.message);
      }
      router.replace(`/posts/${post.data.id}`);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  function fail(message: string) {
    setNotice(message);
  }

  function handleAddPhotos(files: FileList | null) {
    const result = addPhotos(photos, files);
    setPhotos(result.photos);
    setPhotoError(result.error);
  }

  function handleRemovePhoto(id: string) {
    const photo = photos.find((p) => p.id === id);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhotos(photos.filter((p) => p.id !== id));
    setPhotoError("");
  }

  return (
    <form
      className="mx-auto flex min-h-dvh w-full max-w-md md:max-w-2xl flex-col lg:min-h-0 lg:max-w-[1144px] lg:px-6 lg:pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (step === 1 && !desktop) {
          setStep(2);
          return;
        }
        if (!busy) void share(event.currentTarget);
      }}
    >
      <div className="flex flex-1 flex-col gap-3.5 px-4 pt-2 pb-[calc(76px+max(30px,env(safe-area-inset-bottom)))] lg:pb-2">
        <div className="flex items-center gap-3 py-2">
          {step === 1 ? (
            <IconButton href="/feed" label="Close">
              <X size={20} weight="bold" aria-hidden />
            </IconButton>
          ) : (
            <IconButton label="Back to photos" onClick={() => setStep(1)}>
              <CaretLeft size={20} weight="bold" aria-hidden />
            </IconButton>
          )}
          <p className="text-title-m text-ink-900">New post</p>
          <p className="ml-auto text-body-s font-bold text-ink-400 lg:hidden">Step {step} of 2</p>
        </div>

        {/* Mobile: one step at a time. Desktop: photos and details side by side. */}
        <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-8">
          {(desktop || step === 1) && (
            <div className="flex flex-col gap-3.5">
              <PhotoStep photos={photos} error={photoError} onAdd={handleAddPhotos} onRemove={handleRemovePhoto} />
            </div>
          )}
          {(desktop || step === 2) && (
            <div className="flex flex-col gap-3.5">
              <DetailsStep
                photos={photos}
                onAddPhotos={handleAddPhotos}
                tools={tools}
                onAddTool={(tool) => setTools((list) => [...list, tool])}
                hobby={hobby}
                onHobbyChange={(value) => {
                  setHobby(value);
                  setNotice("");
                  setErrors((current) => {
                    const next = { ...current };
                    delete next.hobbyId;
                    return next;
                  });
                }}
                errors={errors}
                disabled={busy}
              />
            </div>
          )}
        </div>

        {notice && (
          <p role="alert" className="rounded-xl bg-brand-lavender-soft px-3.5 py-3 text-body-s text-brand-plum-dark">
            {notice}
          </p>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface-white lg:static lg:border-0 lg:bg-transparent">
        <div className="mx-auto max-w-md md:max-w-2xl px-4 pt-3 pb-[max(30px,env(safe-area-inset-bottom))] lg:mr-4 lg:ml-auto lg:w-[420px] lg:max-w-none lg:px-0 lg:pb-8">
          <Button type="submit" fullWidth disabled={photos.length === 0 || busy}>
            {photos.length === 0
              ? "Add at least one photo"
              : step === 1 && !desktop
                ? "Next: add details"
                : busy
                  ? progress || "Sharing…"
                  : "Share post"}
          </Button>
          <p className="sr-only" role="status" aria-live="polite">
            {progress}
          </p>
        </div>
      </div>
    </form>
  );
}
