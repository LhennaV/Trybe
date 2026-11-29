import { resolveReportSchema } from "@/shared/contracts/safety";
import { idParam } from "@/server/http/params";
import { parseBody } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { resolveReport } from "@/server/safety/admin";
import { requireAdmin } from "@/server/users/guards";

type Ctx = RouteContext<"/api/admin/reports/[id]/resolve">;

// POST /api/admin/reports/:id/resolve (SAFE-05). Body { action: "hide" |
// "suspend" | "dismiss" }. Admins only.
export const POST = handleRoute(async (request, ctx: Ctx) => {
  const admin = await requireAdmin(request);
  const id = idParam((await ctx.params).id, "report");
  return ok(await resolveReport(admin, id, await parseBody(request, resolveReportSchema)));
});
