import { connection } from "next/server";
import { pageQuerySchema } from "@/shared/contracts/common";
import { getSessionUser } from "@/server/auth/session";
import { parseQuery } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { listUserTradeItems } from "@/server/items/read";
import { findVisibleUserId } from "@/server/users/profile";

// GET /api/users/:handle/items?cursor=&limit= (PROF-03). Public. The
// profile's gear tab: gear that's up for trade and available, newest first.
// Empty for someone you blocked (SAFE-02).
export const GET = handleRoute(async (request, ctx: RouteContext<"/api/users/[handle]/items">) => {
  await connection();
  const userId = await findVisibleUserId((await ctx.params).handle);
  const viewer = await getSessionUser(request);
  return ok(await listUserTradeItems(userId, parseQuery(request, pageQuerySchema), viewer?.id ?? null));
});
