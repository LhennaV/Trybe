import { handleRoute, ok } from "@/server/http/respond";
import { unsuspendUser } from "@/server/safety/admin";
import { requireAdmin } from "@/server/users/guards";

type Ctx = RouteContext<"/api/admin/users/[handle]/suspend">;

// DELETE /api/admin/users/:handle/suspend. Lifts a suspension. Admins only.
// Suspending happens through a report (POST /api/admin/reports/:id/resolve).
export const DELETE = handleRoute(async (request, ctx: Ctx) => {
  const admin = await requireAdmin(request);
  return ok(await unsuspendUser(admin, (await ctx.params).handle));
});
