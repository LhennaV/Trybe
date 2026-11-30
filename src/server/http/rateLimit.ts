import "server-only";
import { createHash } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { AppError } from "@/server/errors";

// Rate limits on every API route (TRD section 14, decided 2026-11-29).
//
// Every request counts against a default limit, and some actions also have a
// tighter one. Counts live in a store shared by all serverless instances:
// Postgres for now (migration 0026). To move to Upstash Redis once we cache
// with it, write another RateLimitStore and set it in `store` below; nothing
// else changes.
//
// RATE_LIMITS=off turns them off (local tests and E2E). Production never sets it.

export type RateLimitResult = { allowed: boolean; remaining: number; resetAt: Date };

export interface RateLimitStore {
  // Counts one hit for `key` and says whether it's within `limit` per window.
  hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

export const postgresStore: RateLimitStore = {
  async hit(key, limit, windowSeconds) {
    const [row] = await getDb().execute<{ allowed: boolean; remaining: number; reset_at: string | Date }>(
      sql`select * from app.rate_limit_hit(${key}, ${limit}::integer, ${windowSeconds}::integer)`,
    );
    return { allowed: row.allowed, remaining: row.remaining, resetAt: new Date(row.reset_at) };
  },
};

const store: RateLimitStore = postgresStore;

type Rule = {
  name: string;
  limit: number;
  windowSeconds: number;
  // ip: per network address (logged out actions). session: per signed-in
  // session, or per address when logged out.
  by: "ip" | "session";
  method?: string;
  path?: RegExp;
};

// Agreed 2026-11-29 (Proposed defaults). Easy to tune here.
const DEFAULT: Rule = { name: "default", limit: 120, windowSeconds: 60, by: "session" };

export const RATE_LIMIT_RULES: Rule[] = [
  {
    name: "auth",
    method: "POST",
    path: /^\/api\/auth\/(login|signup|token|password\/forgot|verify\/resend)$/,
    limit: 10,
    windowSeconds: 15 * 60,
    by: "ip",
  },
  { name: "posts", method: "POST", path: /^\/api\/posts$/, limit: 20, windowSeconds: 60 * 60, by: "session" },
  { name: "proposals", method: "POST", path: /^\/api\/trades$/, limit: 30, windowSeconds: 60 * 60, by: "session" },
  {
    name: "messages",
    method: "POST",
    path: /^\/api\/((trades|conversations)\/[^/]+\/messages|conversations)$/,
    limit: 60,
    windowSeconds: 60,
    by: "session",
  },
  { name: "reports", method: "POST", path: /^\/api\/reports$/, limit: 20, windowSeconds: 24 * 60 * 60, by: "session" },
];

// Health checks, and cron jobs (only Vercel Cron, behind CRON_SECRET).
const EXEMPT = new Set(["/api/health", "/api/cron/orphan-photos"]);

export class RateLimitError extends AppError {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("RATE_LIMITED", "Whoa, slow down a little. Try again in a moment.");
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return request.headers.get("x-real-ip")?.trim() || forwarded || "unknown";
}

// The session a request carries, hashed: the Bearer token, or the Supabase
// auth cookies. Never the user id from an unchecked token, so nobody can use
// up someone else's limit by forging one.
function sessionKey(request: Request): string | null {
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const cookies = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("sb-") && part.includes("-auth-token"))
    .sort()
    .join(";");
  const secret = bearer ?? (cookies || null);
  return secret ? createHash("sha256").update(secret).digest("hex").slice(0, 32) : null;
}

function keyFor(rule: Rule, request: Request): string {
  const ip = `ip:${clientIp(request)}`;
  if (rule.by === "ip") return `${rule.name}:${ip}`;
  const session = sessionKey(request);
  return `${rule.name}:${session ? `s:${session}` : ip}`;
}

// Throws RateLimitError (429) when a limit is used up. If the store itself
// fails, the request goes through: a counter hiccup shouldn't take the app
// down. The failure goes to Sentry.
export async function checkRateLimit(request: Request): Promise<void> {
  if (process.env.RATE_LIMITS === "off") return;
  const path = new URL(request.url).pathname;
  if (EXEMPT.has(path)) return;

  const rules = [
    DEFAULT,
    ...RATE_LIMIT_RULES.filter((r) => (!r.method || r.method === request.method) && (!r.path || r.path.test(path))),
  ];
  for (const rule of rules) {
    let result: RateLimitResult;
    try {
      result = await store.hit(keyFor(rule, request), rule.limit, rule.windowSeconds);
    } catch (error) {
      console.error(error);
      Sentry.captureException(error);
      return;
    }
    if (!result.allowed) {
      throw new RateLimitError(Math.max(1, Math.ceil((result.resetAt.getTime() - Date.now()) / 1000)));
    }
  }
}
