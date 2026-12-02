-- Security review (TRD section 14, 2026-12-02). Postgres lets every role
-- run a new function by default (EXECUTE to PUBLIC). The app schema is
-- already closed to anon and authenticated (no USAGE), so they can't reach
-- these today; this removes the second door too.
--
-- Who still runs them, unchanged:
-- - The server and pg_cron connect as postgres, the owner.
-- - Triggers: Postgres checks EXECUTE only when a trigger is created, not
--   each time it fires, so triggers on auth.users keep working.
-- - rls.* helpers stay callable by authenticated: the messages policy needs
--   them, and they are security definer.

revoke execute on all functions in schema app from public;--> statement-breakpoint
revoke execute on all functions in schema app from anon, authenticated;--> statement-breakpoint

-- Functions added to app later start closed too.
alter default privileges for role postgres in schema app revoke execute on functions from public;
