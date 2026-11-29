import { connection } from "next/server";
import { blocksQuerySchema } from "@/shared/contracts/safety";
import { requireUser } from "@/server/auth/session";
import { parseQuery } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { listBlocks } from "@/server/safety/blocks";

// GET /api/me/blocks?cursor=&limit=. People I blocked, newest first, for the
// blocked people list in settings.
export const GET = handleRoute(async (request) => {
  await connection();
  const user = await requireUser(request);
  return ok(await listBlocks(user.id, parseQuery(request, blocksQuerySchema)));
});
