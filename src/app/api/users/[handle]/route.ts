import { connection } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { handleRoute, ok } from "@/server/http/respond";
import { getPublicProfile } from "@/server/users/profile";

// GET /api/users/:handle. Public profile, no login needed. Signed in, it also
// says whether you blocked or muted them (SAFE-02, SAFE-03).
export const GET = handleRoute(async (request, ctx: RouteContext<"/api/users/[handle]">) => {
  await connection();
  const { handle } = await ctx.params;
  const viewer = await getSessionUser(request);
  return ok(await getPublicProfile(handle, viewer?.id ?? null));
});
