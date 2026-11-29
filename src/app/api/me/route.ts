import { connection } from "next/server";
import { deleteAccountSchema, updateMeSchema } from "@/shared/contracts/users";
import { logOut } from "@/server/auth/actions";
import { bearerToken, requireUser } from "@/server/auth/session";
import { parseBody } from "@/server/http/parse";
import { handleRoute, ok } from "@/server/http/respond";
import { deleteAccount } from "@/server/users/deleteAccount";
import { getMe } from "@/server/users/profile";
import { updateMe } from "@/server/users/update";

// GET /api/me. The signed-in user's own profile.
export const GET = handleRoute(async (request) => {
  await connection();
  const user = await requireUser(request);
  return ok(await getMe(user));
});

// DELETE /api/me (DEL-01, DEL-03). Body { confirm: "DELETE" }. Deletes the
// account for good, then ends this session (cookies or Bearer).
export const DELETE = handleRoute(async (request) => {
  const user = await requireUser(request);
  await parseBody(request, deleteAccountSchema);
  const result = await deleteAccount(user);
  // The account is gone, so its sessions no longer work; this just clears
  // the website's cookies. A failure here doesn't matter.
  await logOut(bearerToken(request)).catch(() => {});
  return ok(result);
});

// PATCH /api/me. Partial update; unknown fields are rejected.
export const PATCH = handleRoute(async (request) => {
  const user = await requireUser(request);
  const input = await parseBody(request, updateMeSchema);
  return ok(await updateMe(user, input));
});
