import { searchQuerySchema } from "@/shared/contracts/search";
import { getSessionUser } from "@/server/auth/session";
import { parseQuery } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { search } from "@/server/search/search";

// GET /api/search?q=&hobby=&show=&cursor=&limit= (EXP-02). Public; when
// signed in, posts by people you blocked are left out and cards say whether
// you liked or saved each post.
export const GET = handleRoute(async (request) => {
  const query = parseQuery(request, searchQuerySchema);
  const viewer = await getSessionUser(request);
  return ok(await search(query, viewer?.id ?? null));
});
