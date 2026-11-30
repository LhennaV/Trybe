import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { AppError } from "@/server/errors";

// Cron routes (/api/cron/*) are called by Vercel Cron, which sends
// "Authorization: Bearer <CRON_SECRET>". Anyone else gets a plain 404, and
// so does everyone when CRON_SECRET isn't set, so a missing secret can never
// leave a job open to the public.
export function requireCronSecret(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || !sameText(header, `Bearer ${secret}`)) throw new AppError("NOT_FOUND");
}

// Compares hashes so the check takes the same time whatever was sent.
function sameText(a: string, b: string) {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}
