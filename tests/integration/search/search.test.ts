import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as searchRoute } from "@/app/api/search/route";
import { searchResultSchema } from "@/shared/contracts/search";
import { categoryId, newItem } from "../db/tradeHelpers";
import { accessToken, apiRequest, createUser, deleteUsers, readJson, testSql } from "../helpers";

// Search (EXP-02, migration 0034). Other tests leave posts in the local DB,
// so every test searches for a made-up word and only looks at its own posts.
const sql = testSql();
const created: string[] = [];
type Person = { id: string; token: string; handle: string };
let category: string;
let photoCount = 0;
const hobbyIds: Record<string, string> = {};

// A random word of letters only, like "qorvimek", so trigram matching works
// the way it does on real words.
function madeUpWord() {
  const letters = "bcdfghjklmnpqrstvwxz";
  const vowels = "aeiou";
  let word = "";
  for (let i = 0; i < 8; i++) word += i % 2 ? vowels[randomInt(vowels.length)] : letters[randomInt(letters.length)];
  return word;
}

async function person(label: string): Promise<Person> {
  const user = await createUser({ label });
  created.push(user.id);
  return { id: user.id, handle: user.handle, token: await accessToken(user.email) };
}

async function post(owner: Person, fields: { title: string; caption?: string; hobby?: string; itemIds?: string[] }) {
  photoCount += 1;
  const [photo] = await sql`
    insert into public.photos (owner_id, path, thumb_path, width, height)
    values (${owner.id}, ${`test/${owner.id}/s${photoCount}.webp`}, ${`test/${owner.id}/s${photoCount}-t.webp`}, 1200, 1600)
    returning id`;
  const [row] = await sql`
    insert into public.posts (user_id, hobby_id, title, caption)
    values (${owner.id}, ${hobbyIds[fields.hobby ?? "pottery"]}, ${fields.title}, ${fields.caption ?? ""}) returning id`;
  await sql`insert into public.post_photos (post_id, photo_id, position) values (${row.id}, ${photo.id}, 0)`;
  for (const itemId of fields.itemIds ?? []) {
    await sql`insert into public.post_items (post_id, item_id) values (${row.id}, ${itemId})`;
  }
  return row.id as string;
}

async function search(params: Record<string, string | string[]>, token?: string) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) for (const v of [value].flat()) search.append(key, v);
  const res = await readJson(await searchRoute(apiRequest(`/api/search?${search}`, { token }), undefined));
  return { status: res.status, data: res.status === 200 ? searchResultSchema.parse(res.body.data) : null };
}

// Post ids from the results, in order, that are in `ours`.
const only = (ids: string[], ours: string[]) => ids.filter((id) => ours.includes(id));

beforeAll(async () => {
  category = await categoryId(sql);
  for (const row of await sql`select id, slug from public.hobbies where slug in ('pottery', 'film-photography')`) {
    hobbyIds[row.slug] = row.id;
  }
});

afterAll(async () => {
  await deleteUsers(created);
  await sql.end();
});

describe("matching and order", () => {
  it("ranks title over tagged gear over caption, and finds parts of words and typos", async () => {
    const owner = await person("srank");
    const word = madeUpWord();
    const inCaption = await post(owner, { title: "Mug", caption: `Made with my ${word} clay` });
    const inGear = await post(owner, { title: "Bowl", itemIds: [await newItem(sql, owner.id, category, { name: `${word} wheel` })] });
    const inTitle = await post(owner, { title: `${word} vase` });
    const ours = [inTitle, inGear, inCaption];

    const full = await search({ q: word });
    expect(full.status).toBe(200);
    expect(only(full.data!.posts.items.map((p) => p.id), ours)).toEqual([inTitle, inGear, inCaption]);

    // Part of the word.
    const part = await search({ q: word.slice(0, 5) });
    expect(only(part.data!.posts.items.map((p) => p.id), ours)).toEqual([inTitle, inGear, inCaption]);
  });

  it("forgives a typical typo: one of a double letter left out (\"potery\")", async () => {
    const owner = await person("stypo");
    // "qottimek": the made-up word with its third letter doubled.
    const base = madeUpWord();
    const word = base.slice(0, 3) + base[2] + base.slice(3);
    const target = await post(owner, { title: `${word} wheel` });
    const typo = await search({ q: base });
    expect(typo.data!.posts.items.map((p) => p.id)).toContain(target);
  });

  it("pages with a stable cursor: every match once, no repeats", async () => {
    const owner = await person("spage");
    const word = madeUpWord();
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push(await post(owner, { title: `${word} ${i}` }));

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await search({ q: word, limit: "1", ...(cursor ? { cursor } : {}) });
      seen.push(...page.data!.posts.items.map((p) => p.id));
      cursor = page.data!.posts.nextCursor;
    } while (cursor);
    // Same score, so newest first.
    expect(only(seen, ids)).toEqual([...ids].reverse());
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("treats % and _ as plain text, not wildcards", async () => {
    const owner = await person("swild");
    const target = await post(owner, { title: `${madeUpWord()} kit` });
    const res = await search({ q: "%%" });
    expect(res.status).toBe(200);
    expect(res.data!.posts.items.map((p) => p.id)).not.toContain(target);
  });
});

describe("filters", () => {
  it("filters by hobby slugs and by for trade or inspiration", async () => {
    const owner = await person("sfilt");
    const word = madeUpWord();
    const tradeItem = await newItem(sql, owner.id, category, { upForTrade: true });
    const pottery = await post(owner, { title: `${word} a`, hobby: "pottery", itemIds: [tradeItem] });
    const film = await post(owner, { title: `${word} b`, hobby: "film-photography" });
    const ours = [pottery, film];
    const ids = async (params: Record<string, string | string[]>) =>
      only((await search({ q: word, ...params })).data!.posts.items.map((p) => p.id), ours).sort();

    expect(await ids({ hobby: "pottery" })).toEqual([pottery]);
    expect(await ids({ hobby: ["pottery", "film-photography"] })).toEqual([...ours].sort());
    expect(await ids({ show: "trade" })).toEqual([pottery]);
    expect(await ids({ show: "inspo" })).toEqual([film]);

    // No q: browse a hobby, newest first, and no people list.
    const browse = await search({ hobby: "film-photography", limit: "50" });
    expect(browse.data!.people).toEqual([]);
    expect(browse.data!.posts.items.map((p) => p.id)).toContain(film);
  });

  it("rejects one letter, a bad show, and a broken cursor", async () => {
    expect((await search({ q: "a" })).status).toBe(400);
    expect((await search({ q: "mug", show: "all" })).status).toBe(400);
    expect((await search({ q: "mug", cursor: "nope" })).status).toBe(400);
  });
});

describe("what people can see", () => {
  it("leaves out hidden posts, suspended authors, and (for the blocker) blocked authors", async () => {
    const [viewer, blocked, suspended, owner] = [
      await person("sview"),
      await person("sblkd"),
      await person("ssusp"),
      await person("sown"),
    ];
    const word = madeUpWord();
    const visible = await post(owner, { title: `${word} one` });
    const hidden = await post(owner, { title: `${word} two` });
    const byBlocked = await post(blocked, { title: `${word} three` });
    const bySuspended = await post(suspended, { title: `${word} four` });
    await sql`update public.posts set hidden_at = now() where id = ${hidden}`;
    await sql`update public.users set suspended_at = now() where id = ${suspended.id}`;
    await sql`insert into public.blocks (blocker_id, blocked_id) values (${viewer.id}, ${blocked.id})`;
    const ours = [visible, hidden, byBlocked, bySuspended];

    const asViewer = await search({ q: word }, viewer.token);
    expect(only(asViewer.data!.posts.items.map((p) => p.id), ours)).toEqual([visible]);
    const loggedOut = await search({ q: word });
    expect(only(loggedOut.data!.posts.items.map((p) => p.id), ours).sort()).toEqual([visible, byBlocked].sort());

    // People: the blocked person can still be found (to unblock); the
    // suspended one can't.
    const blockedPeople = await search({ q: blocked.handle }, viewer.token);
    expect(blockedPeople.data!.people.map((p) => p.handle)).toContain(blocked.handle);
    const suspendedPeople = await search({ q: suspended.handle });
    expect(suspendedPeople.data!.people.map((p) => p.handle)).not.toContain(suspended.handle);
  });

  it("finds people by handle (with or without @), exact handle first, only on the first page", async () => {
    const target = await person("speople");
    const res = await search({ q: `@${target.handle}` });
    expect(res.data!.people[0]?.handle).toBe(target.handle);
    expect(res.data!.people.length).toBeLessThanOrEqual(5);
    // Public fields only.
    expect(Object.keys(res.data!.people[0])).not.toContain("email");

    const owner = await person("spcur");
    const word = madeUpWord();
    await post(owner, { title: `${word} x` });
    await post(owner, { title: `${word} y` });
    const first = await search({ q: word, limit: "1" });
    const second = await search({ q: word, limit: "1", cursor: first.data!.posts.nextCursor! });
    expect(second.data!.people).toEqual([]);
  });
});
