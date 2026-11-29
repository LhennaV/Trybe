import "server-only";
import { and, asc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { handleSchema, type Me, type ProfileView, type PublicProfile, type UserHobby } from "@/shared/contracts/users";
import type { SessionUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { blocks, hobbies, hobbyRequests, mutes, ratings, trades, userHobbies, users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { isNewTrader } from "@/server/users/newTrader";

type UserRow = typeof users.$inferSelect;
type TradeStats = { rating: number | null; reviewCount: number; completedTrades: number };

// Builds the public profile. Only copies public fields, so a new column on
// users never leaks by accident (PROF-07: no report counts, no email).
export function toPublicProfile(
  row: UserRow,
  hobbyList: UserHobby[],
  stats: TradeStats,
  now: Date = new Date(),
): PublicProfile {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.displayName,
    photoUrl: row.photoUrl,
    bio: row.bio,
    city: row.city,
    hobbies: hobbyList,
    memberSince: row.createdAt.toISOString(),
    isNewTrader: isNewTrader({ createdAt: row.createdAt, completedTrades: stats.completedTrades }, now),
    rating: stats.rating,
    reviewCount: stats.reviewCount,
    tradeCount: stats.completedTrades,
  };
}

async function loadHobbies(userId: string): Promise<UserHobby[]> {
  return getDb()
    .select({ id: hobbies.id, name: hobbies.name, slug: hobbies.slug, level: userHobbies.level })
    .from(userHobbies)
    .innerJoin(hobbies, eq(hobbies.id, userHobbies.hobbyId))
    .where(eq(userHobbies.userId, userId))
    .orderBy(asc(hobbies.name));
}

// PROF-02: the average of visible ratings only (hidden ones wait for RATE-02),
// and how many trades they completed.
async function loadTradeStats(userId: string): Promise<TradeStats> {
  const db = getDb();
  const [[reviews], [completed]] = await Promise.all([
    db
      .select({ rating: sql<string | null>`avg(${ratings.score})`, count: sql<number>`count(*)::int` })
      .from(ratings)
      .where(and(eq(ratings.rateeId, userId), isNotNull(ratings.visibleAt), isNull(ratings.hiddenAt))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(trades)
      .where(and(eq(trades.status, "completed"), or(eq(trades.initiatorId, userId), eq(trades.recipientId, userId)))),
  ]);
  return {
    // One decimal, like 4.8.
    rating: reviews.rating === null ? null : Math.round(Number(reviews.rating) * 10) / 10,
    reviewCount: reviews.count,
    completedTrades: completed.count,
  };
}

async function buildProfile(row: UserRow) {
  const [hobbyList, stats] = await Promise.all([loadHobbies(row.id), loadTradeStats(row.id)]);
  return toPublicProfile(row, hobbyList, stats);
}

// The person behind a handle, if anyone may see them. Suspended accounts are
// hidden everywhere public: profile, posts tab, and gear tab.
async function findVisibleUser(rawHandle: string): Promise<UserRow> {
  const handle = handleSchema.safeParse(rawHandle);
  if (!handle.success) throw new AppError("NOT_FOUND", "We couldn't find that trader.");

  const [row] = await getDb()
    .select()
    .from(users)
    .where(and(eq(users.handle, handle.data), isNull(users.suspendedAt)))
    .limit(1);
  if (!row) throw new AppError("NOT_FOUND", "We couldn't find that trader.");
  return row;
}

export async function findVisibleUserId(rawHandle: string): Promise<string> {
  return (await findVisibleUser(rawHandle)).id;
}

// GET /api/users/:handle. Suspended accounts are hidden.
export async function getPublicProfile(rawHandle: string, viewerId: string | null = null): Promise<ProfileView> {
  const row = await findVisibleUser(rawHandle);
  const db = getDb();
  const [[block], [mute]] = viewerId
    ? await Promise.all([
        db
          .select({ id: blocks.id })
          .from(blocks)
          .where(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, row.id)))
          .limit(1),
        db
          .select({ id: mutes.id })
          .from(mutes)
          .where(and(eq(mutes.muterId, viewerId), eq(mutes.mutedId, row.id)))
          .limit(1),
      ])
    : [[], []];

  const profile: PublicProfile = await buildProfile(row);
  // SAFE-02: the blocker sees who it is and an Unblock button, nothing else.
  if (block) return { ...profile, photoUrl: null, bio: null, hobbies: [], blockedByMe: true, mutedByMe: Boolean(mute) };
  return { ...profile, blockedByMe: false, mutedByMe: Boolean(mute) };
}

// GET /api/me. Email and verification come from the session (Supabase Auth).
export async function getMe(user: SessionUser): Promise<Me> {
  const [row] = await getDb().select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!row) throw new AppError("PROFILE_NOT_FOUND");

  const otherHobbies = await getDb()
    .select({ name: hobbyRequests.name, level: hobbyRequests.level })
    .from(hobbyRequests)
    .where(eq(hobbyRequests.userId, user.id))
    .orderBy(asc(hobbyRequests.name));

  return {
    ...(await buildProfile(row)),
    otherHobbies,
    email: user.email,
    emailVerified: user.emailVerified,
    messagePermission: row.messagePermission,
    isAdmin: row.isAdmin,
  };
}
