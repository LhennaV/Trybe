import { requireCronSecret } from "@/server/http/cron";
import { handleRoute, ok } from "@/server/http/respond";
import { purgeOrphanPhotos } from "@/server/uploads/orphans";

// GET /api/cron/orphan-photos. Daily from Vercel Cron (vercel.json), deletes
// photos nothing uses anymore (docs/database.md section 8).
export const GET = handleRoute(async (request) => {
  requireCronSecret(request);
  return ok(await purgeOrphanPhotos());
});
