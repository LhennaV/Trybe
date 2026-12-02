import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accessToken, anonClient, createUser, deleteUsers, testSql } from "../helpers";

// Row Level Security (docs/testing.md section 7.4, docs/database.md section 10).
// The browser has the public anon key, so these use it exactly like a browser
// would: no service role, no server connection.
const TABLES = [
  "users",
  "hobbies",
  "user_hobbies",
  "hobby_requests",
  "categories",
  "photos",
  "items",
  "item_photos",
  "posts",
  "post_photos",
  "post_items",
  "likes",
  "saves",
  "trades",
  "trade_offers",
  "trade_offer_items",
  "ratings",
  "messages",
  "meetup_spots",
  "conversations",
  "notifications",
  "reports",
  "blocks",
  "mutes",
] as const;
const created: string[] = [];
let signedIn: ReturnType<typeof anonClient>;

beforeAll(async () => {
  const user = await createUser({ label: "rls" });
  created.push(user.id);
  const token = await accessToken(user.email);
  signedIn = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
});

afterAll(async () => {
  await deleteUsers(created);
});

describe.each([
  ["a logged-out browser", () => anonClient()],
  ["a logged-in browser", () => signedIn],
])("%s", (_who, client) => {
  it.each(TABLES)("reads no rows from %s", async (table) => {
    const { data } = await client().from(table).select("*").limit(5);
    expect(data ?? []).toEqual([]);
  });

  it.each(TABLES)("can't insert into %s", async (table) => {
    const { error } = await client().from(table).insert({});
    expect(error).not.toBeNull();
  });

  it("can't reach the private app schema", async () => {
    const { error } = await client().schema("app").from("audit_log").select("*").limit(1);
    expect(error).not.toBeNull();
  });
});

// Checked in the database itself, so a table or function added later can't
// slip through (security review, 2026-12-02).
describe("database-wide rules", () => {
  const sql = testSql();
  afterAll(() => sql.end());

  it("has RLS on every public table, and every one is in TABLES above", async () => {
    const rows = await sql`select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1`;
    expect(rows.filter((r) => !r.rowsecurity).map((r) => r.tablename)).toEqual([]);
    expect(rows.map((r) => r.tablename).sort()).toEqual([...TABLES].sort());
  });

  it("lets only the messages table have a policy", async () => {
    const rows = await sql`select tablename from pg_policies where schemaname = 'public'`;
    expect([...new Set(rows.map((r) => r.tablename))]).toEqual(["messages"]);
  });

  it("lets no browser role run app functions (migration 0033)", async () => {
    const rows = await sql`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'app'
        and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'))`;
    expect(rows.map((r) => r.proname)).toEqual([]);
  });
});
