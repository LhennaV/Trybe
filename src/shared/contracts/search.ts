import { z } from "zod";
import { pageQuerySchema } from "@/shared/contracts/common";
import { postCardSchema } from "@/shared/contracts/posts";
import { userSummarySchema } from "@/shared/contracts/users";

// ---------------------------------------------------------------------------
// Search (EXP-02)
// ---------------------------------------------------------------------------

export const SEARCH_TEXT_MIN = 2;
export const SEARCH_TEXT_MAX = 60;
export const SEARCH_HOBBIES_MAX = 10;
// People shown above the posts, first page only.
export const SEARCH_PEOPLE_MAX = 5;

// "?hobby=pottery&hobby=film" arrives as an array, "?hobby=pottery" as a string.
const hobbySlugs = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => (Array.isArray(value) ? value : [value]))
  .pipe(z.array(z.string().trim().min(1).max(60)).max(SEARCH_HOBBIES_MAX));

// GET /api/search?q=&hobby=&show=&cursor=&limit=
// - q: words to find, 2 to 60 characters. Leave it out to browse by hobby
//   and show only (newest first, no people).
// - hobby: hobby slugs, any number up to 10 (posts in any of them).
// - show: "trade" for posts with gear up for trade, "inspo" for the rest.
export const searchQuerySchema = pageQuerySchema.extend({
  q: z
    .string()
    .trim()
    .max(SEARCH_TEXT_MAX)
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine((value) => value === undefined || value.length >= SEARCH_TEXT_MIN, {
      message: `Type at least ${SEARCH_TEXT_MIN} characters.`,
    }),
  hobby: hobbySlugs.optional(),
  show: z.enum(["trade", "inspo"]).optional(),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

// The answer. Posts match on their title, caption, hobby, or the names of
// gear tagged in them; best match first, then newest. `people` match on
// handle or display name, and are only filled on the first page (no cursor)
// when q is given.
export const searchResultSchema = z.object({
  people: z.array(userSummarySchema),
  posts: z.object({ items: z.array(postCardSchema), nextCursor: z.string().nullable() }),
});
export type SearchResult = z.infer<typeof searchResultSchema>;
