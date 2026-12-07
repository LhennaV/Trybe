import { getRealtimeToken } from "@/server/auth/actions";
import { handleRoute, ok } from "@/server/http/respond";

// GET /api/auth/realtime-token. The website's access token for Supabase
// Realtime chat (CHAT-05), since the session cookies are HttpOnly. Never
// cached: the token is personal and short-lived.
export const GET = handleRoute(async () => {
  const response = ok(await getRealtimeToken());
  response.headers.set("Cache-Control", "no-store");
  return response;
});
