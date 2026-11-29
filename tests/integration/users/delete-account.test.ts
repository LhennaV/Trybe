import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DELETE as deleteMeRoute, GET as meRoute } from "@/app/api/me/route";
import { accept, categoryId, complete, itemStatus, newItem, propose, tradeRow } from "../db/tradeHelpers";
import { accessToken, adminClient, apiRequest, createUser, deleteUsers, readJson, testSql } from "../helpers";

// Account deletion (migration 0029, DEL-01, DEL-03): a real delete. What the
// other people in their trades keep is decided in docs/database.md section 9.
const sql = testSql();
const created: string[] = [];
let category: string;

async function person(label: string) {
  const user = await createUser({ label });
  created.push(user.id);
  return { id: user.id, handle: user.handle, token: await accessToken(user.email) };
}

const deleteMe = async (token: string, body: unknown) =>
  readJson(await deleteMeRoute(apiRequest("/api/me", { method: "DELETE", token, body }), undefined));

beforeAll(async () => {
  category = await categoryId(sql);
});

afterAll(async () => {
  await deleteUsers(created);
  await sql.end();
});

describe("DELETE /api/me", () => {
  it("needs the typed confirmation word", async () => {
    const me = await person("delcnf");
    expect((await deleteMe(me.token, {})).status).toBe(400);
    expect((await deleteMe(me.token, { confirm: "delete" })).status).toBe(400);
    const [still] = await sql`select count(*)::int as n from public.users where id = ${me.id}`;
    expect(still.n).toBe(1);
  });

  it("deletes the account and its data, and leaves the other person's history whole", async () => {
    const [leaver, ben] = [await person("leaver"), await person("delben")];

    // Files in Storage, like an avatar and a post photo.
    const bucket = adminClient().storage.from("photos");
    const webp = Buffer.from("RIFF0000WEBPVP8 ");
    for (const path of [`users/${leaver.id}/avatar-1.webp`, `users/${leaver.id}/photos/p1.webp`]) {
      const { error } = await bucket.upload(path, webp, { contentType: "image/webp" });
      expect(error).toBeNull();
    }

    // An accepted trade (Ben's item reserved), a completed one with a rating
    // the leaver wrote, chat both ways, a conversation, and a report.
    const benItem = await newItem(sql, ben.id, category);
    const accepted = await propose(sql, leaver.id, [await newItem(sql, leaver.id, category)], [benItem]);
    await accept(sql, accepted, ben.id);
    await sql`insert into public.messages (trade_id, sender_id, type, body) values
      (${accepted}, ${leaver.id}, 'text', 'from leaver'), (${accepted}, ${ben.id}, 'text', 'from ben')`;
    const done = await propose(sql, leaver.id, [await newItem(sql, leaver.id, category)], [await newItem(sql, ben.id, category)]);
    await accept(sql, done, ben.id);
    await complete(sql, done, leaver.id);
    await complete(sql, done, ben.id);
    await sql`select app.rating_submit(${done}, ${leaver.id}, 4, '{}'::text[], 'Nice')`;
    const [a, b] = leaver.id < ben.id ? [leaver.id, ben.id] : [ben.id, leaver.id];
    const [conversation] = await sql`
      insert into public.conversations (user_a_id, user_b_id, started_by, status) values (${a}, ${b}, ${leaver.id}, 'accepted') returning id`;
    const [report] = await sql`
      insert into public.reports (reporter_id, target_type, target_id, target_user_id, reason)
      values (${leaver.id}, 'user', ${ben.id}, ${ben.id}, 'other') returning id`;

    const res = await deleteMe(leaver.token, { confirm: "DELETE" });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ deleted: true });

    // The account is gone, and the old session no longer works.
    const [gone] = await sql`
      select (select count(*) from auth.users where id = ${leaver.id})::int as auth,
             (select count(*) from public.users where id = ${leaver.id})::int as profile`;
    expect(gone).toEqual({ auth: 0, profile: 0 });
    expect((await meRoute(apiRequest("/api/me", { token: leaver.token }), undefined)).status).toBe(401);

    // Ben's side: the accepted trade is cancelled, his item free again, and
    // both trades are still there with "Deleted user".
    expect(await tradeRow(sql, accepted)).toMatchObject({ status: "cancelled", cancel_reason: "withdrawn", initiator_id: null });
    expect(await itemStatus(sql, benItem)).toBe("available");
    expect((await tradeRow(sql, done)).status).toBe("completed");

    // Their messages are gone; Ben's and the trade's own lines stay.
    const texts = await sql`select body from public.messages where trade_id = ${accepted} and type = 'text'`;
    expect(texts.map((m) => m.body)).toEqual(["from ben"]);
    const [cards] = await sql`select count(*)::int as n from public.messages where trade_id = ${accepted} and type = 'offer'`;
    expect(cards.n).toBe(1);

    // Conversation gone; the rating and report they wrote stay, unsigned.
    const [left] = await sql`
      select (select count(*) from public.conversations where id = ${conversation.id})::int as conversations,
             (select rater_id from public.ratings where trade_id = ${done}) as rater,
             (select reporter_id from public.reports where id = ${report.id}) as reporter`;
    expect(left).toEqual({ conversations: 0, rater: null, reporter: null });

    // Nothing in the audit log still points at them.
    const [audit] = await sql`
      select count(*)::int as n from app.audit_log
      where actor_id = ${leaver.id} or old_data::text like ${`%${leaver.id}%`} or new_data::text like ${`%${leaver.id}%`}`;
    expect(audit.n).toBe(0);

    // Their files are gone from Storage.
    for (const folder of [`users/${leaver.id}`, `users/${leaver.id}/photos`]) {
      const { data } = await bucket.list(folder);
      expect((data ?? []).filter((f) => f.id !== null)).toEqual([]);
    }
  });
});
