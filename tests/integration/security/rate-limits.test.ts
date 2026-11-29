import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { GET as categoriesRoute } from "@/app/api/categories/route";
import { GET as healthRoute } from "@/app/api/health/route";
import { createUser, deleteUsers, testSql } from "../helpers";

// Rate limits (migration 0026, TRD section 14) and the purge jobs that came
// with them. The other tests run with RATE_LIMITS=off; this file turns them on.
const sql = testSql();
const created: string[] = [];

// Each test gets its own made-up address, so counts never collide.
const newIp = () => `203.0.113.${randomBytes(1)[0]}-${randomBytes(4).toString("hex")}`;

function request(path: string, init: { ip: string; method?: string; token?: string; body?: unknown }) {
  const headers: Record<string, string> = { "x-forwarded-for": `${init.ip}, 10.0.0.1` };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`http://localhost${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const login = (ip: string) =>
  loginRoute(request("/api/auth/login", { ip, method: "POST", body: { email: "nobody@example.test", password: "x" } }), undefined);

beforeAll(() => {
  process.env.RATE_LIMITS = "on";
});

afterAll(async () => {
  process.env.RATE_LIMITS = "off";
  await deleteUsers(created);
  await sql.end();
});

describe("rate limits", () => {
  it("allows 10 log in tries per 15 minutes from one address, then answers 429", async () => {
    const ip = newIp();
    for (let i = 0; i < 10; i++) expect((await login(ip)).status).not.toBe(429);

    const blocked = await login(ip);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    const retryAfter = Number(blocked.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(15 * 60);

    // Another address is unaffected.
    expect((await login(newIp())).status).not.toBe(429);
  });

  it("applies the default limit of 120 a minute to every route", async () => {
    const ip = newIp();
    const statuses: number[] = [];
    for (let i = 0; i < 121; i++) {
      statuses.push((await categoriesRoute(request("/api/categories", { ip }), undefined)).status);
    }
    expect(statuses.slice(0, 120).every((s) => s === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
  });

  it("counts signed-in people by their session, not their address", async () => {
    const ip = newIp();
    await sql`
      insert into app.rate_limit_hits (key, window_start, hits)
      values (${`default:ip:${ip}`}, to_timestamp(floor(extract(epoch from now()) / 60) * 60), 999)`;
    // The address is used up, but a signed-in session from it has its own count.
    expect((await categoriesRoute(request("/api/categories", { ip }), undefined)).status).toBe(429);
    const withSession = await categoriesRoute(request("/api/categories", { ip, token: "any-session-token" }), undefined);
    expect(withSession.status).toBe(200);
  });

  it("never limits the health check", async () => {
    const ip = newIp();
    for (let i = 0; i < 3; i++) expect((await healthRoute(request("/api/health", { ip }), undefined)).status).toBe(200);
    const [row] = await sql`select count(*)::int as n from app.rate_limit_hits where key like ${`%${ip}%`}`;
    expect(row.n).toBe(0);
  });

  it("counts atomically per window in the database", async () => {
    const key = `test:${randomBytes(6).toString("hex")}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => sql`select allowed, remaining from app.rate_limit_hit(${key}, 3, 60)`),
    );
    expect(results.map(([r]) => r.allowed).filter(Boolean)).toHaveLength(3);
    expect(results.map(([r]) => r.remaining).sort()).toEqual([0, 0, 0, 1, 2]);
  });
});

describe("purge jobs (docs/database.md section 8)", () => {
  it("drops rate limit windows older than two days", async () => {
    const key = `old:${randomBytes(6).toString("hex")}`;
    await sql`insert into app.rate_limit_hits (key, window_start, hits) values (${key}, now() - interval '3 days', 5)`;
    await sql`select app.rate_limits_purge()`;
    const [row] = await sql`select count(*)::int as n from app.rate_limit_hits where key = ${key}`;
    expect(row.n).toBe(0);
  });

  it("deletes accounts never verified after 7 days, and keeps newer or verified ones", async () => {
    const [stale, fresh, verified] = [
      await createUser({ label: "stale", verified: false }),
      await createUser({ label: "fresh", verified: false }),
      await createUser({ label: "verif" }),
    ];
    created.push(fresh.id, verified.id);
    await sql`update auth.users set created_at = now() - interval '8 days' where id in (${stale.id}, ${verified.id})`;

    await sql`select app.users_purge_unverified()`;
    const left = await sql`select id from public.users where id in (${stale.id}, ${fresh.id}, ${verified.id})`;
    expect(left.map((r) => r.id).sort()).toEqual([fresh.id, verified.id].sort());
  });

  it("deletes audit rows older than a year", async () => {
    const [oldRow, newRow] = await sql`
      insert into app.audit_log (table_name, action, changed_at) values
        ('test', 'INSERT', now() - interval '13 months'),
        ('test', 'INSERT', now())
      returning id`;
    await sql`select app.audit_log_purge()`;
    const left = await sql`select id from app.audit_log where id in (${oldRow.id}, ${newRow.id})`;
    expect(left.map((r) => r.id)).toEqual([newRow.id]);
    await sql`delete from app.audit_log where id = ${newRow.id}`;
  });

  it("schedules every job", async () => {
    const jobs = await sql`
      select jobname, schedule from cron.job
      where jobname in ('rate_limits_purge', 'users_purge_unverified', 'audit_log_purge') order by jobname`;
    expect(jobs).toEqual([
      { jobname: "audit_log_purge", schedule: "0 20 * * 0" },
      { jobname: "rate_limits_purge", schedule: "45 * * * *" },
      { jobname: "users_purge_unverified", schedule: "15 19 * * *" },
    ]);
  });
});
