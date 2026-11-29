import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as startConversation } from "@/app/api/conversations/route";
import { GET as feedRoute } from "@/app/api/feed/route";
import { GET as myBlocksRoute } from "@/app/api/me/blocks/route";
import { GET as postRoute } from "@/app/api/posts/[id]/route";
import { POST as reportRoute } from "@/app/api/reports/route";
import { POST as cancelRoute } from "@/app/api/trades/[id]/cancel/route";
import { POST as proposeRoute } from "@/app/api/trades/route";
import { DELETE as unblockRoute, POST as blockRoute } from "@/app/api/users/[handle]/block/route";
import { GET as itemsTabRoute } from "@/app/api/users/[handle]/items/route";
import { DELETE as unmuteRoute, POST as muteRoute } from "@/app/api/users/[handle]/mute/route";
import { GET as postsTabRoute } from "@/app/api/users/[handle]/posts/route";
import { GET as profileRoute } from "@/app/api/users/[handle]/route";
import { profileViewSchema } from "@/shared/contracts/users";
import { accept, categoryId, itemStatus, newItem, propose, tradeRow } from "../db/tradeHelpers";
import { accessToken, apiRequest, createUser, deleteUsers, readJson, testSql } from "../helpers";

// Reports, blocks, and mutes (migrations 0027 and 0028, SAFE-01 to SAFE-03,
// decided 2026-11-29). Blocking is one way and silent.
const sql = testSql();
const created: string[] = [];
type Person = { id: string; token: string; handle: string };
let category: string;
let potteryId: string;
let photoCount = 0;

async function person(label: string): Promise<Person> {
  const user = await createUser({ label });
  created.push(user.id);
  await sql`update public.users set bio = 'Hi!', photo_url = 'https://example.test/me.webp' where id = ${user.id}`;
  return { id: user.id, handle: user.handle, token: await accessToken(user.email) };
}

async function post(owner: Person) {
  photoCount += 1;
  const [photo] = await sql`
    insert into public.photos (owner_id, path, thumb_path, width, height)
    values (${owner.id}, ${`test/${owner.id}/s${photoCount}.webp`}, ${`test/${owner.id}/s${photoCount}-t.webp`}, 1200, 1600)
    returning id`;
  const [row] = await sql`
    insert into public.posts (user_id, hobby_id, title) values (${owner.id}, ${potteryId}, 'My bowl') returning id`;
  await sql`insert into public.post_photos (post_id, photo_id, position) values (${row.id}, ${photo.id}, 0)`;
  return row.id as string;
}

const as = (p: Person | null, path: string, init: { method?: string; body?: unknown } = {}) =>
  apiRequest(path, { ...init, token: p?.token });
const handle = (h: string) => ({ params: Promise.resolve({ handle: h }) });
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });

async function feedIds(viewer: Person) {
  const res = await readJson(await feedRoute(as(viewer, "/api/feed?limit=50"), undefined));
  return (res.body.data.items as { id: string }[]).map((p) => p.id);
}
async function profile(viewer: Person | null, of: Person) {
  return profileViewSchema.parse((await readJson(await profileRoute(as(viewer, `/api/users/${of.handle}`), handle(of.handle)))).body.data);
}
async function report(by: Person, body: unknown) {
  return readJson(await reportRoute(as(by, "/api/reports", { method: "POST", body }), undefined));
}
async function block(by: Person, who: Person) {
  return readJson(await blockRoute(as(by, `/api/users/${who.handle}/block`, { method: "POST" }), handle(who.handle)));
}

beforeAll(async () => {
  category = await categoryId(sql);
  const [pottery] = await sql`select id from public.hobbies where slug = 'pottery'`;
  potteryId = pottery.id;
});

afterAll(async () => {
  await deleteUsers(created);
  await sql.end();
});

describe("blocking (SAFE-02): one way and silent", () => {
  it("hides the blocked person's things from the blocker only", async () => {
    const [ana, ben] = [await person("blkana"), await person("blkben")];
    const [anaPost, benPost] = [await post(ana), await post(ben)];
    await newItem(sql, ben.id, category, { name: "Ben's wheel" });
    await newItem(sql, ana.id, category, { name: "Ana's kiln" });

    expect((await block(ana, ben)).body.data).toEqual({ blocked: true });
    expect((await block(ana, ben)).status).toBe(200); // safe to repeat

    // Ana: Ben is gone from her feed, his profile is a shell, his tabs are empty.
    expect(await feedIds(ana)).not.toContain(benPost);
    expect(await profile(ana, ben)).toMatchObject({ blockedByMe: true, photoUrl: null, bio: null, hobbies: [] });
    const benPosts = await readJson(await postsTabRoute(as(ana, `/api/users/${ben.handle}/posts`), handle(ben.handle)));
    expect(benPosts.body.data.items).toEqual([]);
    const benGear = await readJson(await itemsTabRoute(as(ana, `/api/users/${ben.handle}/items`), handle(ben.handle)));
    expect(benGear.body.data.items).toEqual([]);
    expect((await postRoute(as(ana, `/api/posts/${benPost}`), id(benPost))).status).toBe(404);

    // Ben notices nothing: Ana's profile, posts, and gear look normal.
    expect(await feedIds(ben)).toContain(anaPost);
    expect(await profile(ben, ana)).toMatchObject({ blockedByMe: false, bio: "Hi!" });
    const anaGear = await readJson(await itemsTabRoute(as(ben, `/api/users/${ana.handle}/items`), handle(ana.handle)));
    expect(anaGear.body.data.items.length).toBeGreaterThan(0);

    // Logged out sees everyone as usual.
    expect(await profile(null, ben)).toMatchObject({ blockedByMe: false, bio: "Hi!" });
  });

  it("stops messages and trades both ways, with a plain message for the blocked person", async () => {
    const [ana, ben] = [await person("blkmsa"), await person("blkmsb")];
    await block(ana, ben);

    const fromBen = await readJson(
      await startConversation(as(ben, "/api/conversations", { method: "POST", body: { handle: ana.handle, body: "hi" } }), undefined),
    );
    expect(fromBen.status).toBe(403);
    expect(fromBen.body.error.message).not.toMatch(/block/i);

    const fromAna = await readJson(
      await startConversation(as(ana, "/api/conversations", { method: "POST", body: { handle: ben.handle, body: "hi" } }), undefined),
    );
    expect(fromAna.body.error.message).toMatch(/unblock/i);

    const proposal = await readJson(
      await proposeRoute(
        as(ben, "/api/trades", {
          method: "POST",
          body: { giveItemIds: [await newItem(sql, ben.id, category)], wantItemIds: [await newItem(sql, ana.id, category)] },
        }),
        undefined,
      ),
    );
    expect(proposal.status).toBe(403);
  });

  it("cancels their active trades as withdrawn by the blocker and frees the items", async () => {
    const [ana, ben] = [await person("blktra"), await person("blktrb")];
    const give = await newItem(sql, ana.id, category);
    const want = await newItem(sql, ben.id, category);
    const accepted = await propose(sql, ana.id, [give], [want]);
    await accept(sql, accepted, ben.id);
    const pending = await propose(sql, ben.id, [await newItem(sql, ben.id, category)], [await newItem(sql, ana.id, category)]);

    await block(ben, ana);
    for (const tradeId of [accepted, pending]) {
      expect(await tradeRow(sql, tradeId)).toMatchObject({ status: "cancelled", cancel_reason: "withdrawn", cancelled_by: ben.id });
    }
    expect([await itemStatus(sql, give), await itemStatus(sql, want)]).toEqual(["available", "available"]);
  });

  it("hides the blocked person's messages from the blocker, also on Supabase directly", async () => {
    const [ana, ben] = [await person("blkrla"), await person("blkrlb")];
    const tradeId = await propose(sql, ana.id, [await newItem(sql, ana.id, category)], [await newItem(sql, ben.id, category)]);
    await sql`insert into public.messages (trade_id, sender_id, type, body) values (${tradeId}, ${ben.id}, 'text', 'from ben')`;
    await block(ana, ben);

    const read = (p: Person) =>
      createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { headers: { Authorization: `Bearer ${p.token}` } },
      })
        .from("messages")
        .select("body")
        .eq("trade_id", tradeId)
        .eq("type", "text");
    expect((await read(ana)).data).toEqual([]);
    expect((await read(ben)).data).toEqual([{ body: "from ben" }]);
  });

  it("lists my blocks and unblocks", async () => {
    const [ana, ben] = [await person("blklsa"), await person("blklsb")];
    await block(ana, ben);
    const list = await readJson(await myBlocksRoute(as(ana, "/api/me/blocks"), undefined));
    expect(list.body.data.items.map((b: { user: { handle: string } }) => b.user.handle)).toEqual([ben.handle]);

    const unblocked = await readJson(await unblockRoute(as(ana, `/api/users/${ben.handle}/block`, { method: "DELETE" }), handle(ben.handle)));
    expect(unblocked.body.data).toEqual({ blocked: false });
    expect(await profile(ana, ben)).toMatchObject({ blockedByMe: false, bio: "Hi!" });
    expect((await block(ana, ana)).body.error.code).toBe("VALIDATION_FAILED");
  });
});

describe("muting (SAFE-03)", () => {
  it("only takes their posts out of my feed", async () => {
    const [ana, cy] = [await person("mutana"), await person("mutcy")];
    const cyPost = await post(cy);
    await readJson(await muteRoute(as(ana, `/api/users/${cy.handle}/mute`, { method: "POST" }), handle(cy.handle)));

    expect(await feedIds(ana)).not.toContain(cyPost);
    expect(await profile(ana, cy)).toMatchObject({ mutedByMe: true, blockedByMe: false, bio: "Hi!" });
    const tab = await readJson(await postsTabRoute(as(ana, `/api/users/${cy.handle}/posts`), handle(cy.handle)));
    expect(tab.body.data.items.map((p: { id: string }) => p.id)).toContain(cyPost);

    await unmuteRoute(as(ana, `/api/users/${cy.handle}/mute`, { method: "DELETE" }), handle(cy.handle));
    expect(await feedIds(ana)).toContain(cyPost);
  });
});

describe("reports (SAFE-01)", () => {
  it("reports what you can see, once per thing, never yourself", async () => {
    const [ana, ben, cy] = [await person("rpana"), await person("rpben"), await person("rpcy")];
    const benPost = await post(ben);

    const first = await report(ana, { targetType: "post", targetId: benPost, reason: "unsafe_item", details: "Looks fake" });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ blocked: false });
    const again = await report(ana, { targetType: "post", targetId: benPost, reason: "other" });
    expect(again.body.data.id).toBe(first.body.data.id);
    const [row] = await sql`select target_user_id, reason, details, status from public.reports where id = ${first.body.data.id}`;
    expect(row).toEqual({ target_user_id: ben.id, reason: "unsafe_item", details: "Looks fake", status: "open" });

    expect((await report(ana, { targetType: "user", targetId: ana.id, reason: "other" })).status).toBe(400);
    // A trade or message you're not in can't be reported.
    const tradeId = await propose(sql, ben.id, [await newItem(sql, ben.id, category)], [await newItem(sql, cy.id, category)]);
    expect((await report(ana, { targetType: "trade", targetId: tradeId, reason: "other" })).status).toBe(404);
    expect((await report(cy, { targetType: "trade", targetId: tradeId, reason: "pay_first" })).status).toBe(201);
    expect((await report(ana, { targetType: "post", targetId: benPost, reason: "spam" })).status).toBe(400);
  });

  it("blocks too when asked", async () => {
    const [ana, ben] = [await person("rpbla"), await person("rpblb")];
    const res = await report(ana, { targetType: "user", targetId: ben.id, reason: "harassment", alsoBlock: true });
    expect(res.body.data.blocked).toBe(true);
    expect(await profile(ana, ben)).toMatchObject({ blockedByMe: true });
  });

  it("files a report when a trade is cancelled because they didn't show up (MEET-06)", async () => {
    const [ana, ben] = [await person("nsana"), await person("nsben")];
    const tradeId = await propose(sql, ana.id, [await newItem(sql, ana.id, category)], [await newItem(sql, ben.id, category)]);
    await accept(sql, tradeId, ben.id);

    const res = await cancelRoute(
      as(ana, `/api/trades/${tradeId}/cancel`, { method: "POST", body: { reason: "no_show", note: "Waited 40 minutes" } }),
      id(tradeId),
    );
    expect(res.status).toBe(200);
    const [row] = await sql`
      select reporter_id, target_type, target_user_id, reason, details from public.reports where target_id = ${tradeId}`;
    expect(row).toEqual({
      reporter_id: ana.id,
      target_type: "trade",
      target_user_id: ben.id,
      reason: "no_show",
      details: "Waited 40 minutes",
    });
  });
});
