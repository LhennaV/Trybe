import "server-only";
import { aliasedTable, and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import type { Page } from "@/shared/contracts/common";
import type { AdminReport, AdminReportsQuery, ResolveReport } from "@/shared/contracts/safety";
import type { SessionUser } from "@/server/auth/session";
import { createAdminClient } from "@/server/auth/supabase";
import { getDb } from "@/server/db";
import { reports, users } from "@/server/db/schema";
import { withActor } from "@/server/db/withActor";
import { AppError } from "@/server/errors";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { toTradeError } from "@/server/trades/dbErrors";
import { handleSchema } from "@/shared/contracts/users";
import { toUserSummary } from "@/server/users/summary";

// Admin moderation (SAFE-04, SAFE-05). Every route calls requireAdmin first.
// Every change runs with the admin as the actor, so the audit log records who
// hid or suspended what.

// Supabase Auth refuses to log in a banned account; ~100 years is "until
// unsuspended".
const BAN_FOREVER = "876000h";

async function setLoginBan(userId: string, banned: boolean) {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
    ban_duration: banned ? BAN_FOREVER : "none",
  });
  if (error) throw error;
}

// GET /api/admin/reports?status=open
export async function listReports(query: AdminReportsQuery): Promise<Page<AdminReport>> {
  const reporter = aliasedTable(users, "reporter");
  const reported = aliasedTable(users, "reported");
  const open = query.status === "open";
  const cursor = decodeCursor(query.cursor);
  const conditions: SQL[] = [eq(reports.status, query.status)];
  if (cursor) {
    conditions.push(
      open
        ? sql`(${reports.createdAt}, ${reports.id}) > (${cursor.at}::timestamptz, ${cursor.id}::uuid)`
        : sql`(${reports.createdAt}, ${reports.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`,
    );
  }

  const rows = await getDb()
    .select({
      report: reports,
      reporter,
      reported,
      at: sql<string>`${reports.createdAt}::text`,
      openOnTarget: sql<number>`(select count(*)::int from ${reports} r2
        where r2.status = 'open' and r2.target_type = ${reports.targetType} and r2.target_id = ${reports.targetId})`,
    })
    .from(reports)
    .leftJoin(reporter, eq(reporter.id, reports.reporterId))
    .leftJoin(reported, eq(reported.id, reports.targetUserId))
    .where(and(...conditions))
    .orderBy(...(open ? [asc(reports.createdAt), asc(reports.id)] : [desc(reports.createdAt), desc(reports.id)]))
    .limit(query.limit + 1);

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map(({ report: r, reporter: by, reported: who, openOnTarget }) => ({
      id: r.id,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      details: r.details,
      reporter: by ? toUserSummary(by) : null,
      reportedUser: who ? toUserSummary(who) : null,
      status: r.status,
      resolution: r.resolution,
      openOnTarget,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor: rows.length > query.limit && last ? encodeCursor({ at: last.at, id: last.report.id }) : null,
  };
}

// POST /api/admin/reports/:id/resolve. Hide, suspend, or dismiss; other open
// reports on the same thing close too (app.report_resolve, migration 0031).
export async function resolveReport(admin: SessionUser, reportId: string, input: ResolveReport) {
  const [report] = await getDb()
    .select({ targetUserId: reports.targetUserId })
    .from(reports)
    .where(eq(reports.id, reportId))
    .limit(1);
  if (!report) throw new AppError("NOT_FOUND", "We couldn't find that report.");
  if (input.action === "suspend" && report.targetUserId === admin.id) {
    throw new AppError("VALIDATION_FAILED", "You can't suspend yourself.");
  }

  try {
    await withActor(admin.id, (tx) =>
      tx.execute(sql`select app.report_resolve(${admin.id}, ${reportId}, ${input.action})`),
    );
  } catch (error) {
    throw toTradeError(error);
  }
  if (input.action === "suspend" && report.targetUserId) await setLoginBan(report.targetUserId, true);
  return { resolved: true as const };
}

// DELETE /api/admin/users/:handle/suspend. Undo a suspension made by mistake.
// Their cancelled trades stay cancelled.
export async function unsuspendUser(admin: SessionUser, rawHandle: string) {
  const handle = handleSchema.safeParse(rawHandle);
  if (!handle.success) throw new AppError("NOT_FOUND", "We couldn't find that trader.");
  const [row] = await withActor(admin.id, (tx) =>
    tx
      .update(users)
      .set({ suspendedAt: null })
      .where(eq(users.handle, handle.data))
      .returning({ id: users.id }),
  );
  if (!row) throw new AppError("NOT_FOUND", "We couldn't find that trader.");
  await setLoginBan(row.id, false);
  return { suspended: false as const };
}
