-- Reports, blocks, and mutes (SAFE-01 to SAFE-03, decided 2026-11-29):
-- triggers, the block function, the messages policy, and the reports purge.

create trigger trg_reports_updated_at
before update on public.reports
for each row execute function app.set_updated_at();
--> statement-breakpoint
create trigger trg_blocks_updated_at
before update on public.blocks
for each row execute function app.set_updated_at();
--> statement-breakpoint
create trigger trg_mutes_updated_at
before update on public.mutes
for each row execute function app.set_updated_at();
--> statement-breakpoint
-- Reports and blocks are on the audited list (docs/database.md section 7.1).
create trigger trg_reports_audit
after insert or update or delete on public.reports
for each row execute function app.audit_row();
--> statement-breakpoint
create trigger trg_blocks_audit
after insert or update or delete on public.blocks
for each row execute function app.audit_row();
--> statement-breakpoint

-- POST /api/users/:handle/block. Saves the block (safe to repeat) and
-- cancels every active trade between the two as "withdrawn" by the blocker,
-- freeing reserved items, so they never have to meet. Each cancel goes
-- through app.trade_cancel, which locks the trade and then its items; trades
-- are taken in id order, so two blocks at once can't deadlock.
create or replace function app.user_block(p_blocker_id uuid, p_blocked_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_trade_id uuid;
begin
  if p_blocker_id = p_blocked_id then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001', detail = 'You can''t block yourself.';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (p_blocker_id, p_blocked_id)
  on conflict (blocker_id, blocked_id) do nothing;

  for v_trade_id in
    select id from public.trades
    where status in ('pending', 'accepted')
      and ((initiator_id = p_blocker_id and recipient_id = p_blocked_id)
        or (initiator_id = p_blocked_id and recipient_id = p_blocker_id))
    order by id
  loop
    perform app.trade_cancel(v_trade_id, p_blocker_id, 'withdrawn');
  end loop;
end;
$$;
--> statement-breakpoint

-- True when the signed-in user blocked this person. For the messages policy:
-- someone who blocked B doesn't get B's messages, live or otherwise. security
-- definer for the same reason as rls.is_trade_member (migration 0018).
create or replace function rls.viewer_blocked(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and exists (
    select 1 from public.blocks
    where blocker_id = (select auth.uid()) and blocked_id = p_user_id
  );
$$;
--> statement-breakpoint
revoke execute on function rls.viewer_blocked(uuid) from public, anon;
--> statement-breakpoint
grant execute on function rls.viewer_blocked(uuid) to authenticated;
--> statement-breakpoint

drop policy if exists messages_select_members on public.messages;
--> statement-breakpoint
create policy messages_select_members
on public.messages
for select
to authenticated
using (
  case
    when trade_id is not null then rls.is_trade_member(trade_id)
    else rls.is_conversation_member(conversation_id)
  end
  and not rls.viewer_blocked(sender_id)
);
--> statement-breakpoint

-- Daily: deletes reports a year after they were resolved or dismissed
-- (docs/database.md section 9). Open ones are never purged.
create or replace function app.reports_purge()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.reports
  where id in (
    select id from public.reports
    where status <> 'open' and resolved_at < now() - interval '1 year'
    limit 1000
  );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
--> statement-breakpoint
select cron.schedule('reports_purge', '50 19 * * *', 'select app.reports_purge()');
