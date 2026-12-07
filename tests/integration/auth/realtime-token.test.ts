import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as realtimeTokenRoute } from "@/app/api/auth/realtime-token/route";
import { GET as meRoute } from "@/app/api/me/route";
import { logIn } from "@/server/auth/actions";
import { realtimeTokenSchema } from "@/shared/contracts/auth";
import { PASSWORD, accessToken, apiRequest, cookieJar, createUser, deleteUsers, readJson } from "../helpers";

// The website's access token for Supabase Realtime (CHAT-05). The session
// cookies are HttpOnly, so browser code gets the token from this endpoint.
const created: string[] = [];
let person: Awaited<ReturnType<typeof createUser>>;

async function realtimeToken(token?: string) {
  const response = await realtimeTokenRoute(apiRequest("/api/auth/realtime-token", { token }), undefined);
  return { ...(await readJson(response)), cacheControl: response.headers.get("cache-control") };
}

beforeAll(async () => {
  person = await createUser({ label: "rtok" });
  created.push(person.id);
});

afterAll(async () => {
  await deleteUsers(created);
});

describe("GET /api/auth/realtime-token", () => {
  it("returns the cookie session's access token, never cached", async () => {
    cookieJar().clear();
    await logIn({ email: person.email, password: PASSWORD });

    const res = await realtimeToken();
    expect(res.status).toBe(200);
    expect(res.cacheControl).toBe("no-store");
    const { accessToken: token, expiresAt } = realtimeTokenSchema.parse(res.body.data);
    expect(Date.parse(expiresAt)).toBeGreaterThan(Date.now());

    // It is a real token for this person (Realtime checks it the same way).
    const me = await readJson(await meRoute(apiRequest("/api/me", { token }), undefined));
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(person.id);
  });

  it("refuses when logged out", async () => {
    cookieJar().clear();
    const res = await realtimeToken();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("only reads cookies: a Bearer token alone gets nothing", async () => {
    cookieJar().clear();
    const res = await realtimeToken(await accessToken(person.email));
    expect(res.status).toBe(401);
  });

  it("refuses a deleted account even with its old cookies", async () => {
    const gone = await createUser({ label: "rtokdel" });
    cookieJar().clear();
    await logIn({ email: gone.email, password: PASSWORD });
    await deleteUsers([gone.id]);

    expect((await realtimeToken()).status).toBe(401);
  });
});
