import "server-only";
import { and, asc, isNull, sql, type SQL } from "drizzle-orm";
import { SEARCH_PEOPLE_MAX, type SearchQuery, type SearchResult } from "@/shared/contracts/search";
import type { UserSummary } from "@/shared/contracts/users";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { loadPostCards } from "@/server/posts/read";
import { notBlockedBy } from "@/server/safety/blocks";
import { toUserSummary } from "@/server/users/summary";

// Search (EXP-02, decided 2026-12-08): trigram matching (pg_trgm, migration
// 0034), so parts of words ("pott") and small typos ("potery") match, in any
// language. A post matches on its title, caption, hobby name, or the names of
// gear tagged in it; people match on handle or display name.
//
// Posts are ordered by best match, then newest. Each kind of match has a
// weight, and a post keeps its best one:
//   title 1.0, tagged gear 0.8, hobby 0.7, caption 0.5
// A match that only comes from a typo (word similarity) scores a little less
// than one that contains the words as typed.
//
// Visibility follows the feed: no hidden posts, no suspended authors, and
// nothing by someone the viewer blocked (SAFE-02). Muting only affects the
// feed, so muted people still show up here. People the viewer blocked still
// appear in the people list, so they can be found to unblock (decided
// 2026-11-29).

// The extension lives in the "extensions" schema on Supabase, so its
// operators and functions are named in full.
const WORD_MATCH = sql.raw("operator(extensions.<%)");

// Escapes LIKE wildcards so "50%" means the text "50%".
function containsPattern(text: string) {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

// Search cursor: the last post's (score, created_at, id). The score is
// rounded to 3 decimals in SQL, so it compares exactly.
type SearchCursor = { score: string; at: string; id: string };

function encodeSearchCursor(c: SearchCursor) {
  return Buffer.from(JSON.stringify([c.score, c.at, c.id])).toString("base64url");
}

function decodeSearchCursor(cursor: string | undefined): SearchCursor | null {
  if (!cursor) return null;
  try {
    const [score, at, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      typeof score === "string" &&
      /^\d+(\.\d+)?$/.test(score) &&
      typeof at === "string" &&
      !Number.isNaN(Date.parse(at)) &&
      typeof id === "string" &&
      /^[0-9a-f-]{36}$/i.test(id)
    ) {
      return { score, at, id };
    }
  } catch {
    // fall through
  }
  throw new AppError("VALIDATION_FAILED", "That page link is broken. Start from the top.", {
    cursor: ["Invalid cursor."],
  });
}

// Post ids with their best score. Without q, every post scores 0 (browse by
// hobby and show only, newest first).
function matches(q: string | undefined): SQL {
  if (!q) return sql`select p.id, 0::numeric as score from public.posts p`;
  const like = containsPattern(q);
  return sql`
    select id, round(max(s)::numeric, 3) as score from (
      select p.id, case when p.title ilike ${like} then 1.0
                        else 0.9 * extensions.word_similarity(${q}, p.title) end as s
      from public.posts p where p.title ilike ${like} or ${q} ${WORD_MATCH} p.title
      union all
      select pi.post_id, case when i.name ilike ${like} then 0.8
                              else 0.7 * extensions.word_similarity(${q}, i.name) end
      from public.items i join public.post_items pi on pi.item_id = i.id
      where i.name ilike ${like} or ${q} ${WORD_MATCH} i.name
      union all
      select p.id, 0.7 from public.posts p join public.hobbies h on h.id = p.hobby_id
      where h.name ilike ${like}
      union all
      select p.id, case when p.caption ilike ${like} then 0.5
                        else 0.4 * extensions.word_similarity(${q}, p.caption) end
      from public.posts p where p.caption ilike ${like} or ${q} ${WORD_MATCH} p.caption
    ) m group by id`;
}

async function searchPosts(query: SearchQuery, viewerId: string | null): Promise<SearchResult["posts"]> {
  const conditions: SQL[] = [
    sql`p.hidden_at is null`,
    sql`u.suspended_at is null`,
    notBlockedBy(viewerId, sql`p.user_id`),
  ];
  if (query.hobby?.length) {
    const slugs = sql.join(
      query.hobby.map((slug) => sql`${slug}`),
      sql`, `,
    );
    conditions.push(sql`p.hobby_id in (select id from public.hobbies where slug in (${slugs}))`);
  }
  if (query.show) {
    // POST-02: for trade when any tagged item is up for trade and available.
    const forTrade = sql`exists (
      select 1 from public.post_items pi join public.items i on i.id = pi.item_id
      where pi.post_id = p.id and i.up_for_trade and i.status = 'available')`;
    conditions.push(query.show === "trade" ? forTrade : sql`not ${forTrade}`);
  }
  const cursor = decodeSearchCursor(query.cursor);
  if (cursor) {
    conditions.push(
      sql`(m.score, p.created_at, p.id) < (${cursor.score}::numeric, ${cursor.at}::timestamptz, ${cursor.id}::uuid)`,
    );
  }

  // One extra row tells us whether there is a next page.
  const rows = await getDb().execute<{ id: string; score: string; at: string }>(sql`
    select p.id, m.score::text as score, p.created_at::text as at
    from (${matches(query.q)}) m
    join public.posts p on p.id = m.id
    join public.users u on u.id = p.user_id
    where ${sql.join(conditions, sql` and `)}
    order by m.score desc, p.created_at desc, p.id desc
    limit ${query.limit + 1}`);

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: await loadPostCards(
      page.map((r) => r.id),
      viewerId,
    ),
    nextCursor: rows.length > query.limit && last ? encodeSearchCursor(last) : null,
  };
}

// Up to 5 people: an exact handle first, then the closest names.
async function searchPeople(q: string): Promise<UserSummary[]> {
  const text = q.replace(/^@/, "");
  if (text.length < 2) return [];
  const like = containsPattern(text);
  const rows = await getDb()
    .select()
    .from(users)
    .where(
      and(
        isNull(users.suspendedAt),
        sql`(${users.handle} ilike ${like} or ${users.displayName} ilike ${like}
             or ${text} ${WORD_MATCH} ${users.handle} or ${text} ${WORD_MATCH} ${users.displayName})`,
      ),
    )
    .orderBy(
      sql`(lower(${users.handle}) = lower(${text})) desc`,
      sql`greatest(extensions.word_similarity(${text}, ${users.handle}),
                   extensions.word_similarity(${text}, ${users.displayName})) desc`,
      asc(users.handle),
    )
    .limit(SEARCH_PEOPLE_MAX);
  return rows.map(toUserSummary);
}

// GET /api/search
export async function search(query: SearchQuery, viewerId: string | null): Promise<SearchResult> {
  const [people, posts] = await Promise.all([
    query.q && !query.cursor ? searchPeople(query.q) : Promise.resolve([]),
    searchPosts(query, viewerId),
  ]);
  return { people, posts };
}
