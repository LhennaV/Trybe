import { ITEM_CONDITION_LABELS, type ItemCondition } from "@/shared/contracts/items";
import { PHOTO_PICK_MAX_BYTES, PHOTO_PICK_TYPES } from "@/shared/contracts/photos";
import { POST_PHOTOS_MAX } from "@/shared/contracts/posts";
import type { ToolItem } from "@/components/posts/samplePostDetails";

export type PickedPhoto = {
  id: string;
  file: File;
  // Object URL for previews. Revoke it when the photo is removed.
  url: string;
  // Set once uploaded, so a retry after a failed post doesn't upload it again.
  uploadedId?: string;
};

// A tool added in the sheet. Nothing is saved until the post is shared; then
// its photo is uploaded and the item created (itemId set, so a retry skips it).
export type ToolDraft = {
  key: string;
  name: string;
  categoryId: string;
  categoryName: string;
  condition: ItemCondition;
  upForTrade: boolean;
  lookingFor: string;
  photo: PickedPhoto;
  itemId?: string;
};

// From the shared contracts (TRD section 13), so the browser and API agree.
export const MAX_POST_PHOTOS = POST_PHOTOS_MAX;
export const MAX_PHOTO_BYTES = PHOTO_PICK_MAX_BYTES;
export const ACCEPTED_PHOTO_TYPES = PHOTO_PICK_TYPES;

export function pickPhoto(file: File): PickedPhoto {
  return {
    id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
    file,
    url: URL.createObjectURL(file),
  };
}

// Turns picked files into previews, skipping files that are too big and
// anything past the photo limit. Returns a message about skipped files.
export function addPhotos(
  current: PickedPhoto[],
  files: FileList | null,
): { photos: PickedPhoto[]; error: string } {
  if (!files) return { photos: current, error: "" };

  const room = MAX_POST_PHOTOS - current.length;
  const all = Array.from(files);
  const fitting = all.filter((file) => file.size <= MAX_PHOTO_BYTES);
  const added = fitting.slice(0, Math.max(room, 0)).map(pickPhoto);

  let error = "";
  if (fitting.length < all.length) error = `Some photos are over ${MAX_PHOTO_BYTES / 1024 / 1024} MB, so we skipped them.`;
  else if (fitting.length > room) error = `You can add up to ${MAX_POST_PHOTOS} photos.`;

  return { photos: [...current, ...added], error };
}

// The line under a tool's name: "Good condition", but "Like new" and "Well loved" read fine alone.
export function conditionMeta(condition: ItemCondition) {
  const label = ITEM_CONDITION_LABELS[condition];
  return condition === "good" || condition === "fair" ? `${label} condition` : label;
}

// A draft as a ToolRow, with its local photo preview.
export function toolRowFromDraft(draft: ToolDraft): ToolItem {
  return {
    id: draft.key,
    name: draft.name,
    category: draft.categoryName,
    condition: conditionMeta(draft.condition),
    upForTrade: draft.upForTrade,
    lookingFor: draft.upForTrade && draft.lookingFor ? draft.lookingFor : undefined,
    thumbUrl: draft.photo.url,
  };
}
