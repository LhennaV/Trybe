import type { Category, CreateItem, Item } from "@/shared/contracts/items";
import { PHOTO_FIELD, type Photo } from "@/shared/contracts/photos";
import type { CreatePost, PostDetail } from "@/shared/contracts/posts";
import { apiRequest, type ApiResult } from "@/components/api/request";
import { shrinkPhoto } from "@/components/settings/profileApi";

// New post and add a tool (POST-01, ITEM-01). Plain functions so the flow
// stays readable.

// Shrinks the photo in the browser (TRD section 13), then POST /api/photos.
// Returns the stored photo, whose id goes into photoIds.
export async function uploadPhoto(file: File): Promise<ApiResult<Photo>> {
  const shrunk = await shrinkPhoto(file);
  if (!shrunk.ok) return { ok: false, code: "VALIDATION_FAILED", message: shrunk.message, fields: {} };
  const form = new FormData();
  form.append(PHOTO_FIELD, shrunk.blob, "photo.jpg");
  return apiRequest<Photo>("/api/photos", { body: form });
}

// GET /api/categories?hobby=<slug>, "Other" last.
export function fetchCategories(hobbySlug: string) {
  return apiRequest<Category[]>(`/api/categories?hobby=${encodeURIComponent(hobbySlug)}`);
}

export function createItem(input: CreateItem) {
  return apiRequest<Item>("/api/items", { body: input });
}

export function createPost(input: CreatePost) {
  return apiRequest<PostDetail>("/api/posts", { body: input });
}
