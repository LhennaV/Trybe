import { handleRoute, ok } from "@/server/http/respond";
import { blockUser, unblockUser } from "@/server/safety/blocks";
import { requireUser } from "@/server/auth/session";

type Ctx = RouteContext<"/api/users/[handle]/block">;

// POST /api/users/:handle/block (SAFE-02). One way and silent; also cancels
// your active trades with them. Safe to repeat.
export const POST = handleRoute(async (request, ctx: Ctx) => {
  const user = await requireUser(request);
  return ok(await blockUser(user, (await ctx.params).handle));
});

// DELETE /api/users/:handle/block. Unblock. Safe to repeat.
export const DELETE = handleRoute(async (request, ctx: Ctx) => {
  const user = await requireUser(request);
  return ok(await unblockUser(user, (await ctx.params).handle));
});
