import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { CreateReport, ReportResult } from "@/shared/contracts/safety";
import type { SessionUser } from "@/server/auth/session";
import { conversations, messages, posts, ratings, reports, trades, users } from "@/server/db/schema";
import { withActor, type Tx } from "@/server/db/withActor";
import { AppError } from "@/server/errors";
import { toTradeError } from "@/server/trades/dbErrors";

// Reports (SAFE-01). Anyone can report what they can see: a person, a post,
// a review, or a trade or message they're part of. The admin queue reads
// them (Phase 5). Never shown to the person reported.

const NOT_FOUND = () => new AppError("NOT_FOUND", "We couldn't find that.");

// Who is being reported, after checking the reporter can see the thing.
async function reportedUser(tx: Tx, reporterId: string, type: CreateReport["targetType"], id: string) {
  switch (type) {
    case "user": {
      const [row] = await tx.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
      return row?.id;
    }
    case "post": {
      const [row] = await tx.select({ userId: posts.userId }).from(posts).where(eq(posts.id, id)).limit(1);
      return row?.userId;
    }
    case "review": {
      // A review anyone can see, or one written about the reporter.
      const [row] = await tx
        .select({ raterId: ratings.raterId, rateeId: ratings.rateeId, visible: isNotNull(ratings.visibleAt) })
        .from(ratings)
        .where(eq(ratings.id, id))
        .limit(1);
      if (!row || (!row.visible && row.rateeId !== reporterId)) return undefined;
      return row.raterId ?? null;
    }
    case "trade": {
      const [row] = await tx.select().from(trades).where(eq(trades.id, id)).limit(1);
      if (!row || (row.initiatorId !== reporterId && row.recipientId !== reporterId)) return undefined;
      return row.initiatorId === reporterId ? row.recipientId : row.initiatorId;
    }
    case "message": {
      const [row] = await tx
        .select({ senderId: messages.senderId, trade: trades, conversation: conversations })
        .from(messages)
        .leftJoin(trades, eq(trades.id, messages.tradeId))
        .leftJoin(conversations, eq(conversations.id, messages.conversationId))
        .where(eq(messages.id, id))
        .limit(1);
      if (!row) return undefined;
      const members = row.trade
        ? [row.trade.initiatorId, row.trade.recipientId]
        : [row.conversation?.userAId, row.conversation?.userBId];
      if (!members.includes(reporterId)) return undefined;
      return row.senderId;
    }
  }
}

// Saves a report inside an open transaction. One open report per person per
// thing: reporting it again returns the same one.
export async function fileReport(
  tx: Tx,
  reporterId: string,
  input: { targetType: CreateReport["targetType"]; targetId: string; reason: CreateReport["reason"]; details?: string },
): Promise<{ id: string; targetUserId: string | null }> {
  const targetUserId = await reportedUser(tx, reporterId, input.targetType, input.targetId);
  if (targetUserId === undefined) throw NOT_FOUND();
  if (targetUserId === reporterId) throw new AppError("VALIDATION_FAILED", "You can't report yourself.");

  await tx
    .insert(reports)
    .values({
      reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetUserId,
      reason: input.reason,
      details: input.details || null,
    })
    .onConflictDoNothing();
  const [row] = await tx
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, reporterId),
        eq(reports.targetType, input.targetType),
        eq(reports.targetId, input.targetId),
        eq(reports.status, "open"),
      ),
    )
    .limit(1);
  return { id: row.id, targetUserId };
}

// POST /api/reports. "Also block" blocks the person reported in the same
// transaction (and so cancels your active trades with them).
export async function createReport(user: SessionUser, input: CreateReport): Promise<ReportResult> {
  try {
    return await withActor(user.id, async (tx) => {
      const report = await fileReport(tx, user.id, input);
      const block = input.alsoBlock && report.targetUserId !== null;
      if (block) await tx.execute(sql`select app.user_block(${user.id}, ${report.targetUserId})`);
      return { id: report.id, blocked: block };
    });
  } catch (error) {
    throw toTradeError(error);
  }
}
