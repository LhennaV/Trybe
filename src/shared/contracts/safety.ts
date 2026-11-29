// Reports, blocks, and mutes (SAFE-01 to SAFE-03, decided 2026-11-29).
// Draft: changes need agreement from both owners.
//
// Blocking is one way and silent. If A blocks B: A no longer sees B's posts,
// photos, gear, or messages, and can't message or trade with B until
// unblocking; B's profile still opens for A, showing only "You blocked @B"
// and Unblock. B is never told: B still sees A's public profile and posts,
// but messaging or proposing to A gets a plain "can't right now". Blocking
// cancels their active trades. Muting only hides B's posts from A's feed.

import { z } from "zod";
import { pageQuerySchema } from "@/shared/contracts/common";
import { userSummarySchema } from "@/shared/contracts/users";

export const REPORT_TARGETS = ["user", "post", "trade", "review", "message"] as const;
export const reportTargetSchema = z.enum(REPORT_TARGETS);
export type ReportTarget = z.infer<typeof reportTargetSchema>;

// The reasons on the report screen.
export const REPORT_REASONS = [
  "pay_first",
  "not_as_described",
  "no_show",
  "harassment",
  "unsafe_item",
  "other",
] as const;
export const reportReasonSchema = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof reportReasonSchema>;

export const REPORT_DETAILS_MAX = 1000;

// POST /api/reports (SAFE-01). targetId is the id of the user, post, trade,
// review (rating), or message. Never shown to the person reported, and no
// report count is ever public (PROF-07).
export const createReportSchema = z.strictObject({
  targetType: reportTargetSchema,
  targetId: z.uuid(),
  reason: reportReasonSchema,
  details: z.string().trim().max(REPORT_DETAILS_MAX).optional(),
  // "Also block @handle" on the report screen.
  alsoBlock: z.boolean().default(false),
});
export type CreateReport = z.infer<typeof createReportSchema>;

export const reportResultSchema = z.object({ id: z.uuid(), blocked: z.boolean() });
export type ReportResult = z.infer<typeof reportResultSchema>;

// A row in GET /api/me/blocks (settings, "Blocked people").
export const blockedUserSchema = z.object({
  user: userSummarySchema,
  blockedAt: z.iso.datetime({ offset: true }),
});
export type BlockedUser = z.infer<typeof blockedUserSchema>;

export const blocksQuerySchema = pageQuerySchema;
