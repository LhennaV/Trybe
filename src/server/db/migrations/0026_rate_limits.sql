-- Rate limits (TRD section 14, decided 2026-11-29: a Postgres table now,
-- swappable for Upstash Redis later) and the two purge jobs that must exist
-- before launch (docs/database.md sections 8 and 9).

-- One counter per key per fixed window. Unlogged: faster writes, and losing
-- the counts after a crash only means everyone starts fresh. In the private
-- app schema, so only the server connection can touch it.
create unlogged table if not exists app.rate_limit_hits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
--> statement-breakpoint
create index if not exists idx_rate_limit_hits_window_start on app.rate_limit_hits (window_start);
--> statement-breakpoint

-- Counts one hit for `p_key` in the current window of `p_window_seconds` and
-- says whether it's still within `p_limit`. One atomic upsert, so every
-- serverless instance sees the same count.
create or replace function app.rate_limit_hit(p_key text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into app.rate_limit_hits as h (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = h.hits + 1
  returning h.hits into v_hits;

  return query select
    v_hits <= p_limit,
    greatest(p_limit - v_hits, 0),
    v_window + make_interval(secs => p_window_seconds);
end;
$$;
--> statement-breakpoint

-- Hourly: drops windows that ended more than a day ago (the longest window
-- is one day).
create or replace function app.rate_limits_purge()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from app.rate_limit_hits where window_start < now() - interval '2 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
--> statement-breakpoint

-- Daily: deletes accounts never verified 7 days after sign up (docs/database.md
-- section 9). Deleting the auth user deletes the profile and everything that
-- cascades from it. Their photo files are left for the orphan photo cleanup,
-- since SQL can't delete Storage files. At most 500 a run.
create or replace function app.users_purge_unverified()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.users
  where id in (
    select id from auth.users
    where email_confirmed_at is null and created_at < now() - interval '7 days'
    order by created_at
    limit 500
  );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
--> statement-breakpoint

-- Weekly: deletes audit rows older than a year (docs/database.md section 7.4),
-- 5,000 at a time, up to 200,000 a run, so it never holds the table long.
create or replace function app.audit_log_purge()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_batch integer;
  v_total integer := 0;
begin
  loop
    delete from app.audit_log
    where id in (
      select id from app.audit_log where changed_at < now() - interval '1 year' limit 5000
    );
    get diagnostics v_batch = row_count;
    v_total := v_total + v_batch;
    exit when v_batch < 5000 or v_total >= 200000;
  end loop;
  return v_total;
end;
$$;
--> statement-breakpoint
select cron.schedule('rate_limits_purge', '45 * * * *', 'select app.rate_limits_purge()');
--> statement-breakpoint
select cron.schedule('users_purge_unverified', '15 19 * * *', 'select app.users_purge_unverified()');
--> statement-breakpoint
select cron.schedule('audit_log_purge', '0 20 * * 0', 'select app.audit_log_purge()');
