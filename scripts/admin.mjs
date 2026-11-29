// Grants or removes the admin role (SAFE-04). The API never does this, so
// only someone with the database URL can make an admin.
//
//   pnpm admin:grant <handle>    make @handle an admin
//   pnpm admin:revoke <handle>   take it away
//
// Uses DIRECT_DATABASE_URL from .env.local, so it acts on whichever project
// that file points at (dev, or production when run with its values).

import { existsSync } from "node:fs";
import postgres from "postgres";

const [command, rawHandle] = process.argv.slice(2);
if (!["grant", "revoke"].includes(command) || !rawHandle) {
  console.error("Usage: pnpm admin:grant <handle>  |  pnpm admin:revoke <handle>");
  process.exit(1);
}
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DIRECT_DATABASE_URL;
if (!url) {
  console.error("DIRECT_DATABASE_URL is missing. Add it to .env.local.");
  process.exit(1);
}

const handle = rawHandle.replace(/^@/, "").toLowerCase();
const sql = postgres(url, { max: 1, prepare: false });
try {
  const rows = await sql`
    update public.users set is_admin = ${command === "grant"}
    where handle = ${handle}
    returning handle, is_admin`;
  if (rows.length === 0) {
    console.error(`No account with the handle @${handle}.`);
    process.exitCode = 1;
  } else {
    console.log(`@${rows[0].handle} is ${rows[0].is_admin ? "now an admin" : "no longer an admin"} (${new URL(url).hostname}).`);
  }
} finally {
  await sql.end();
}
