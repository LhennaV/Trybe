import { requireUser } from "@/server/auth/session";
import { handleRoute, ok } from "@/server/http/respond";
import { muteUser, unmuteUser } from "@/server/safety/blocks";

type Ctx = RouteContext<"/api/users/[handle]/mute">;

// POST /api/users/:handle/mute (SAFE-03). Their posts leave your feed.
export const POST = handleRoute(async (request, ctx: Ctx) => {
  const user = await requireUser(request);
  return ok(await muteUser(user, (await ctx.params).handle));
});

// DELETE /api/users/:handle/mute. Unmute.
export const DELETE = handleRoute(async (request, ctx: Ctx) => {
  const user = await requireUser(request);
  return ok(await unmuteUser(user, (await ctx.params).handle));
});
