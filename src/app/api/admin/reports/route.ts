import { connection } from "next/server";
import { adminReportsQuerySchema } from "@/shared/contracts/safety";
import { parseQuery } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { listReports } from "@/server/safety/admin";
import { requireAdmin } from "@/server/users/guards";

// GET /api/admin/reports?status=open&cursor=&limit= (SAFE-04). Admins only.
export const GET = handleRoute(async (request) => {
  await connection();
  await requireAdmin(request);
  return ok(await listReports(parseQuery(request, adminReportsQuerySchema)));
});
