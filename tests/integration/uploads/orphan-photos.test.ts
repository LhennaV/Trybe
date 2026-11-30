import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as cronRoute } from "@/app/api/cron/orphan-photos/route";
import { publicPhotoUrl } from "@/server/uploads/storage";
import { categoryId, newItem } from "../db/tradeHelpers";
import { adminClient, apiRequest, createUser, deleteUsers, readJson, testSql } from "../helpers";

// Orphan photo cleanup (docs/database.md section 8), run the way Vercel Cron
// runs it. Things count as old after 24 hours, so the test backdates rows
// and files instead of waiting.
const sql = testSql();
const created: string[] = [];
const SECRET = "test-cron-secret";
const bucket = () => adminClient().storage.from("photos");
const webp = Buffer.from("RIFF0000WEBPVP8 ");
let owner: string;
let category: string;

async function upload(path: string, { old }: { old: boolean }) {
  const { error } = await bucket().upload(path, webp, { contentType: "image/webp" });
  expect(error).toBeNull();
  if (old) await sql`update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'photos' and name = ${path}`;
}

async function fileExists(path: string) {
  const [row] = await sql`select count(*)::int as n from storage.objects where bucket_id = 'photos' and name = ${path}`;
  return row.n === 1;
}

// A photo row with both files, optionally older than a day.
async function photo(name: string, { old }: { old: boolean }) {
  const path = `users/${owner}/photos/${name}.webp`;
  const thumbPath = `users/${owner}/photos/${name}-thumb.webp`;
  await upload(path, { old });
  await upload(thumbPath, { old });
  const [row] = await sql`
    insert into public.photos (owner_id, path, thumb_path, width, height, created_at)
    values (${owner}, ${path}, ${thumbPath}, 1200, 1600, ${old ? sql`now() - interval '2 days'` : sql`now()`})
    returning id`;
  return { id: row.id as string, path, thumbPath };
}

async function photoRowExists(id: string) {
  const [row] = await sql`select count(*)::int as n from public.photos where id = ${id}`;
  return row.n === 1;
}

const runCron = async (secret?: string) => readJson(await cronRoute(apiRequest("/api/cron/orphan-photos", { token: secret }), undefined));

beforeAll(async () => {
  process.env.CRON_SECRET = SECRET;
  const user = await createUser({ label: "orphans" });
  created.push(user.id);
  owner = user.id;
  category = await categoryId(sql);
});

afterAll(async () => {
  await deleteUsers(created);
  await sql.end();
});

describe("who can run it", () => {
  it("is a 404 without the cron secret, with a wrong one, or when none is set", async () => {
    expect((await runCron()).status).toBe(404);
    expect((await runCron("wrong")).status).toBe(404);
    delete process.env.CRON_SECRET;
    expect((await runCron(SECRET)).status).toBe(404);
    process.env.CRON_SECRET = SECRET;
  });
});

describe("what it deletes", () => {
  it("removes old unused photos and stray files, and keeps everything in use or new", async () => {
    // Photo rows: old and unused (goes), old but on an item (stays), new and
    // unused (stays, it may be about to be posted).
    const unused = await photo("unused", { old: true });
    const used = await photo("used", { old: true });
    const fresh = await photo("fresh", { old: false });
    const item = await newItem(sql, owner, category);
    await sql`insert into public.item_photos (item_id, photo_id, position) values (${item}, ${used.id}, 0)`;

    // Files without rows: an old stray (goes), a new one (stays), and the
    // current profile photo, which only users.photo_url points at (stays).
    const stray = `users/${owner}/photos/stray.webp`;
    const newStray = `users/${owner}/photos/new-stray.webp`;
    const avatar = `users/${owner}/avatar-current.webp`;
    await upload(stray, { old: true });
    await upload(newStray, { old: false });
    await upload(avatar, { old: true });
    await sql`update public.users set photo_url = ${publicPhotoUrl(avatar)} where id = ${owner}`;

    const res = await runCron(SECRET);
    expect(res.status).toBe(200);
    expect(res.body.data.photoRows).toBeGreaterThanOrEqual(1);
    expect(res.body.data.files).toBeGreaterThanOrEqual(3);

    expect(await photoRowExists(unused.id)).toBe(false);
    expect(await fileExists(unused.path)).toBe(false);
    expect(await fileExists(unused.thumbPath)).toBe(false);
    expect(await fileExists(stray)).toBe(false);

    expect(await photoRowExists(used.id)).toBe(true);
    expect(await fileExists(used.path)).toBe(true);
    expect(await photoRowExists(fresh.id)).toBe(true);
    expect(await fileExists(fresh.path)).toBe(true);
    expect(await fileExists(newStray)).toBe(true);
    expect(await fileExists(avatar)).toBe(true);

    // Safe to run twice: nothing of ours left to delete.
    expect((await runCron(SECRET)).status).toBe(200);
    expect(await photoRowExists(used.id)).toBe(true);
    expect(await fileExists(avatar)).toBe(true);
  });
});
