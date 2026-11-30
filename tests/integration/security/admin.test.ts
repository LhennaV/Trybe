import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as resolveRoute } from "@/app/api/admin/reports/[id]/resolve/route";
import { GET as adminReportsRoute } from "@/app/api/admin/reports/route";
import { DELETE as unsuspendRoute } from "@/app/api/admin/users/[handle]/suspend/route";
import { GET as meRoute } from "@/app/api/me/route";
import { GET as postRoute } from "@/app/api/posts/[id]/route";
import { GET as messagesRoute } from "@/app/api/trades/[id]/messages/route";
import { GET as reviewsRoute } from "@/app/api/users/[handle]/reviews/route";
import { GET as profileRoute } from "@/app/api/users/[handle]/route";
import { pageSchema } from "@/shared/contracts/common";
import { adminReportSchema } from "@/shared/contracts/safety";
import { accept, categoryId, newItem, propose, tradeRow } from "../db/tradeHelpers";
import { PASSWORD, accessToken, anonClient, apiRequest, createUser, deleteUsers, readJson, testSql } from "../helpers";

// Admin moderation (migrations 0030 and 0031, SAFE-04, SAFE-05).
const sql = testSql();
const created: string[] = [];
type Person = { id: string; token: string; handle: string; email: string };
let admin: Person;
let category: string;
let potteryId: string;
let photoCount = 0;

async function person(label: string): Promise<Person> {
  const user = await createUser({ label });
  created.push(user.id);
  return { id: user.id, handle: user.handle, email: user.email, token: await accessToken(user.email) };
}

async function post(owner: Person) {
  photoCount += 1;
  const [photo] = await sql`
    insert into public.photos (owner_id, path, thumb_path, width, height)
    values (${owner.id}, ${`test/${owner.id}/a${photoCount}.webp`}, ${`test/${owner.id}/a${photoCount}-t.webp`}, 1200, 1600)
    returning id`;
  const [row] = await sql`insert into public.posts (user_id, hobby_id, title) values (${owner.id}, ${potteryId}, 'Mug') returning id`;
  await sql`insert into public.post_photos (post_id, photo_id, position) values (${row.id}, ${photo.id}, 0)`;
  return row.id as string;
}

async function fileReport(by: Person, type: string, targetId: string, targetUser: string | null) {
  const [row] = await sql`
    insert into public.reports (reporter_id, target_type, target_id, target_user_id, reason)
    values (${by.id}, ${type}, ${targetId}, ${targetUser}, 'other') returning id`;
  return row.id as string;
}

const params = <T extends string>(key: T, value: string) => ({ params: Promise.resolve({ [key]: value }) as Promise<Record<T, string>> });

async function queue(as: Person, status = "open") {
  return readJson(await adminReportsRoute(apiRequest(`/api/admin/reports?status=${status}&limit=50`, { token: as.token }), undefined));
}
async function resolve(as: Person, reportId: string, action: string) {
  return readJson(
    await resolveRoute(
      apiRequest(`/api/admin/reports/${reportId}/resolve`, { method: "POST", token: as.token, body: { action } }),
      params("id", reportId),
    ),
  );
}
async function report(id: string) {
  const [row] = await sql`select status, resolution, resolved_by from public.reports where id = ${id}`;
  return row;
}

beforeAll(async () => {
  admin = await person("admin");
  await sql`update public.users set is_admin = true where id = ${admin.id}`;
  category = await categoryId(sql);
  const [pottery] = await sql`select id from public.hobbies where slug = 'pottery'`;
  potteryId = pottery.id;
});

afterAll(async () => {
  await deleteUsers(created);
  await sql.end();
});

describe("who is an admin", () => {
  it("hides the admin endpoints from everyone else and tells admins they are", async () => {
    const regular = await person("regular");
    expect((await queue(regular)).status).toBe(404);
    expect((await readJson(await meRoute(apiRequest("/api/me", { token: regular.token }), undefined))).body.data.isAdmin).toBe(false);
    expect((await readJson(await meRoute(apiRequest("/api/me", { token: admin.token }), undefined))).body.data.isAdmin).toBe(true);
  });
});

describe("the report queue (SAFE-04)", () => {
  it("lists open reports oldest first, with how many point at the same thing", async () => {
    const [a, b, c] = [await person("qa"), await person("qb"), await person("qc")];
    const target = await post(c);
    const first = await fileReport(a, "post", target, c.id);
    const second = await fileReport(b, "post", target, c.id);

    // Reports from earlier runs stay in the local DB, so read every page.
    const items = [];
    let cursor: string | null = null;
    do {
      const path: string = `/api/admin/reports?status=open&limit=50${cursor ? `&cursor=${cursor}` : ""}`;
      const res = await readJson(await adminReportsRoute(apiRequest(path, { token: admin.token }), undefined));
      const page = pageSchema(adminReportSchema).parse(res.body.data);
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    const ours = items.filter((r) => r.targetId === target);
    expect(ours.map((r) => r.id)).toEqual([first, second]);
    expect(ours[0]).toMatchObject({ openOnTarget: 2, reporter: { handle: a.handle }, reportedUser: { handle: c.handle } });
  });
});

describe("resolving reports (SAFE-05)", () => {
  it("hides a post and closes every open report on it", async () => {
    const [a, b, owner] = [await person("hpa"), await person("hpb"), await person("hpo")];
    const target = await post(owner);
    const [r1, r2] = [await fileReport(a, "post", target, owner.id), await fileReport(b, "post", target, owner.id)];

    expect((await resolve(admin, r1, "hide")).status).toBe(200);
    expect((await postRoute(apiRequest(`/api/posts/${target}`), params("id", target))).status).toBe(404);
    for (const id of [r1, r2]) expect(await report(id)).toEqual({ status: "resolved", resolution: "hidden", resolved_by: admin.id });
    // The audit log says which admin did it.
    const [audit] = await sql`
      select actor_id from app.audit_log where table_name = 'posts' and record_id = ${target} and action = 'UPDATE'`;
    expect(audit.actor_id).toBe(admin.id);

    const again = await resolve(admin, r2, "dismiss");
    expect(again.status).toBe(409);
  });

  it("hides a review and a message", async () => {
    const [ana, ben] = [await person("hra"), await person("hrb")];
    const tradeId = await propose(sql, ana.id, [await newItem(sql, ana.id, category)], [await newItem(sql, ben.id, category)]);
    await sql`update public.trades set status = 'completed', completed_at = now() where id = ${tradeId}`;
    const [rating] = await sql`
      insert into public.ratings (trade_id, rater_id, ratee_id, score, note, visible_at)
      values (${tradeId}, ${ana.id}, ${ben.id}, 1, 'rude words', now()) returning id`;
    const [message] = await sql`
      insert into public.messages (trade_id, sender_id, type, body) values (${tradeId}, ${ana.id}, 'text', 'rude words') returning id`;

    await resolve(admin, await fileReport(ben, "review", rating.id, ana.id), "hide");
    await resolve(admin, await fileReport(ben, "message", message.id, ana.id), "hide");

    const reviews = await readJson(await reviewsRoute(apiRequest(`/api/users/${ben.handle}/reviews`), params("handle", ben.handle)));
    expect(reviews.body.data.items).toEqual([]);
    const profile = await readJson(await profileRoute(apiRequest(`/api/users/${ben.handle}`), params("handle", ben.handle)));
    expect(profile.body.data).toMatchObject({ rating: null, reviewCount: 0 });
    const chat = await readJson(
      await messagesRoute(apiRequest(`/api/trades/${tradeId}/messages`, { token: ben.token }), params("id", tradeId)),
    );
    expect(chat.body.data.items.filter((m: { type: string }) => m.type === "text")).toEqual([]);

    // Hide only works on posts, reviews, and messages.
    const userReport = await fileReport(ben, "user", ana.id, ana.id);
    expect((await resolve(admin, userReport, "hide")).status).toBe(400);
  });

  it("suspends: hidden profile, cancelled trades, no log in, until unsuspended", async () => {
    const [bad, victim] = [await person("susbad"), await person("susvic")];
    const want = await newItem(sql, victim.id, category);
    const tradeId = await propose(sql, bad.id, [await newItem(sql, bad.id, category)], [want]);
    await accept(sql, tradeId, victim.id);
    const r = await fileReport(victim, "user", bad.id, bad.id);

    expect((await resolve(admin, r, "suspend")).status).toBe(200);
    expect(await report(r)).toMatchObject({ status: "resolved", resolution: "suspended" });
    expect(await tradeRow(sql, tradeId)).toMatchObject({ status: "cancelled", cancel_reason: "withdrawn" });
    expect((await profileRoute(apiRequest(`/api/users/${bad.handle}`), params("handle", bad.handle))).status).toBe(404);
    const login = await anonClient().auth.signInWithPassword({ email: bad.email, password: PASSWORD });
    expect(login.error).not.toBeNull();

    const lifted = await unsuspendRoute(
      apiRequest(`/api/admin/users/${bad.handle}/suspend`, { method: "DELETE", token: admin.token }),
      params("handle", bad.handle),
    );
    expect(lifted.status).toBe(200);
    const again = await anonClient().auth.signInWithPassword({ email: bad.email, password: PASSWORD });
    expect(again.error).toBeNull();
    expect((await profileRoute(apiRequest(`/api/users/${bad.handle}`), params("handle", bad.handle))).status).toBe(200);
  });

  it("dismisses without touching anything", async () => {
    const [a, owner] = [await person("dsa"), await person("dso")];
    const target = await post(owner);
    const r = await fileReport(a, "post", target, owner.id);
    await resolve(admin, r, "dismiss");
    expect(await report(r)).toMatchObject({ status: "dismissed", resolution: null });
    expect((await postRoute(apiRequest(`/api/posts/${target}`), params("id", target))).status).toBe(200);
    expect((await resolve(admin, r, "nuke")).status).toBe(400);
  });
});
