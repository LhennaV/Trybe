import "server-only";
import { and, desc, eq, sql, type AnyColumn, type SQL } from "drizzle-orm";
import type { Page, PageQuery } from "@/shared/contracts/common";
import type { BlockedUser } from "@/shared/contracts/safety";
import type { SessionUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { blocks, mutes, users } from "@/server/db/schema";
import { withActor, type Tx } from "@/server/db/withActor";
import { AppError } from "@/server/errors";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { toTradeError } from "@/server/trades/dbErrors";
import { findVisibleUserId } from "@/server/users/profile";
import { toUserSummary } from "@/server/users/summary";

// Blocks and mutes (SAFE-02, SAFE-03, decided 2026-11-29). One way and
// silent: see src/shared/contracts/safety.ts for what each side sees.

// --- Filters other features use ------------------------------------------

// SQL: true unless the viewer blocked the person in `userColumn`. For lists
// that must hide a blocked person's things from the blocker (posts, gear,
// messages, conversations). Logged out (null viewer): nothing is hidden.
export function notBlockedBy(viewerId: string | null, userColumn: AnyColumn | SQL): SQL {
  if (!viewerId) return sql`true`;
  return sql`not exists (select 1 from ${blocks} where ${blocks.blockerId} = ${viewerId} and ${blocks.blockedId} = ${userColumn})`;
}

// SQL: the feed also leaves out people the viewer muted.
export function notBlockedOrMutedBy(viewerId: string | null, userColumn: AnyColumn | SQL): SQL {
  if (!viewerId) return sql`true`;
  return sql`${notBlockedBy(viewerId, userColumn)} and not exists (
    select 1 from ${mutes} where ${mutes.muterId} = ${viewerId} and ${mutes.mutedId} = ${userColumn})`;
}

// Whether a blocked b, and b blocked a.
export async function blockedBetween(db: Tx | ReturnType<typeof getDb>, a: string, b: string) {
  const rows = await db
    .select({ blockerId: blocks.blockerId })
    .from(blocks)
    .where(
      sql`(${blocks.blockerId} = ${a} and ${blocks.blockedId} = ${b}) or (${blocks.blockerId} = ${b} and ${blocks.blockedId} = ${a})`,
    );
  return { aBlockedB: rows.some((r) => r.blockerId === a), bBlockedA: rows.some((r) => r.blockerId === b) };
}

// Before messaging or trading with someone. The blocker is told to unblock;
// the blocked person gets a plain refusal that never says "blocked".
export async function assertCanContact(db: Tx | ReturnType<typeof getDb>, actorId: string, otherId: string | null) {
  if (!otherId) return;
  const { aBlockedB, bBlockedA } = await blockedBetween(db, actorId, otherId);
  if (aBlockedB) throw new AppError("FORBIDDEN", "You blocked this person. Unblock them first.");
  if (bBlockedA) throw new AppError("FORBIDDEN", "You can't message or trade with this person right now.");
}

// --- Endpoints ------------------------------------------------------------

// POST /api/users/:handle/block. Also cancels their active trades.
export async function blockUser(user: SessionUser, handle: string): Promise<{ blocked: true }> {
  const otherId = await findVisibleUserId(handle);
  try {
    await withActor(user.id, (tx) => tx.execute(sql`select app.user_block(${user.id}, ${otherId})`));
  } catch (error) {
    throw toTradeError(error);
  }
  return { blocked: true };
}

// DELETE /api/users/:handle/block. Safe to repeat. Cancelled trades stay
// cancelled.
export async function unblockUser(user: SessionUser, handle: string): Promise<{ blocked: false }> {
  const otherId = await findVisibleUserId(handle);
  await withActor(user.id, (tx) =>
    tx.delete(blocks).where(and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, otherId))),
  );
  return { blocked: false };
}

// POST /api/users/:handle/mute. Safe to repeat.
export async function muteUser(user: SessionUser, handle: string): Promise<{ muted: true }> {
  const otherId = await findVisibleUserId(handle);
  if (otherId === user.id) throw new AppError("VALIDATION_FAILED", "You can't mute yourself.");
  await getDb().insert(mutes).values({ muterId: user.id, mutedId: otherId }).onConflictDoNothing();
  return { muted: true };
}

// DELETE /api/users/:handle/mute. Safe to repeat.
export async function unmuteUser(user: SessionUser, handle: string): Promise<{ muted: false }> {
  const otherId = await findVisibleUserId(handle);
  await getDb().delete(mutes).where(and(eq(mutes.muterId, user.id), eq(mutes.mutedId, otherId)));
  return { muted: false };
}

// GET /api/me/blocks?cursor=&limit=. People I blocked, newest first.
export async function listBlocks(userId: string, query: PageQuery): Promise<Page<BlockedUser>> {
  const cursor = decodeCursor(query.cursor);
  const conditions: SQL[] = [eq(blocks.blockerId, userId)];
  if (cursor) {
    conditions.push(sql`(${blocks.createdAt}, ${blocks.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`);
  }
  const rows = await getDb()
    .select({ block: blocks, user: users, at: sql<string>`${blocks.createdAt}::text` })
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(and(...conditions))
    .orderBy(desc(blocks.createdAt), desc(blocks.id))
    .limit(query.limit + 1);

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => ({ user: toUserSummary(r.user), blockedAt: r.block.createdAt.toISOString() })),
    nextCursor: rows.length > query.limit && last ? encodeCursor({ at: last.at, id: last.block.id }) : null,
  };
}
