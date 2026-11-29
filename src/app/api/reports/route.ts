import { createReportSchema } from "@/shared/contracts/safety";
import { requireUser } from "@/server/auth/session";
import { parseBody } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { createReport } from "@/server/safety/reports";

// POST /api/reports (SAFE-01). Report a user, post, trade, review, or
// message you can see. alsoBlock blocks the person too. Reporting the same
// thing again returns the same open report.
export const POST = handleRoute(async (request) => {
  const user = await requireUser(request);
  return ok(await createReport(user, await parseBody(request, createReportSchema)), 201);
});
