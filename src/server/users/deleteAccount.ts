import "server-only";
import { sql } from "drizzle-orm";
import type { SessionUser } from "@/server/auth/session";
import { withActor } from "@/server/db/withActor";
import { toTradeError } from "@/server/trades/dbErrors";
import { deleteUserFiles } from "@/server/uploads/storage";

// DELETE /api/me (DEL-01, DEL-03). A real delete: app.account_delete
// (migration 0029) cancels active trades, deletes the account and its data,
// and strips it from the audit log, in one transaction. The photo files go
// right after; anything left behind is caught by the orphan photo cleanup.
// The website's public deletion page (DEL-02) signs in and calls this too.
export async function deleteAccount(user: SessionUser): Promise<{ deleted: true }> {
  try {
    await withActor(user.id, (tx) => tx.execute(sql`select app.account_delete(${user.id})`));
  } catch (error) {
    throw toTradeError(error);
  }
  await deleteUserFiles(user.id);
  return { deleted: true };
}
