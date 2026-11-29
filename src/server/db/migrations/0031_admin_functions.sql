-- Admin moderation (SAFE-04, SAFE-05): suspending, resolving reports, hidden
-- messages leaving Realtime, and the hidden posts purge.

-- Suspends an account: sets suspended_at (their profile and posts disappear,
-- and they can't post, trade, or message), and cancels their active trades
-- so nobody is left waiting on them. The server also bans the login in
-- Supabase Auth. Safe to repeat.
create or replace function app.user_suspend(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_trade_id uuid;
begin
  update public.users set suspended_at = coalesce(suspended_at, now()) where id = p_user_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001', detail = 'That account is gone.';
  end if;

  for v_trade_id in
    select id from public.trades
    where status in ('pending', 'accepted') and p_user_id in (initiator_id, recipient_id)
    order by id
  loop
    perform app.trade_cancel(v_trade_id, p_user_id, 'withdrawn');
  end loop;
end;
$$;
--> statement-breakpoint

-- POST /api/admin/reports/:id/resolve. The three buttons on the admin queue:
--   hide     hides the reported post, review, or message
--   suspend  suspends the person reported
--   dismiss  closes the report with no action
-- Every other open report on the same thing closes the same way. The report
-- is locked first, so two admins can't resolve it twice.
create or replace function app.report_resolve(p_admin_id uuid, p_report_id uuid, p_action text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_report public.reports;
begin
  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001', detail = 'We couldn''t find that report.';
  end if;
  if v_report.status <> 'open' then
    raise exception 'CONFLICT' using errcode = 'P0001', detail = 'Someone already handled this report.';
  end if;

  if p_action = 'hide' then
    case v_report.target_type
      when 'post' then update public.posts set hidden_at = coalesce(hidden_at, now()) where id = v_report.target_id;
      when 'review' then update public.ratings set hidden_at = coalesce(hidden_at, now()) where id = v_report.target_id;
      when 'message' then update public.messages set hidden_at = coalesce(hidden_at, now()) where id = v_report.target_id;
      else
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001',
          detail = 'Only posts, reviews, and messages can be hidden. Suspend the person instead.';
    end case;
  elsif p_action = 'suspend' then
    if v_report.target_user_id is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001', detail = 'That account is already gone.';
    end if;
    perform app.user_suspend(v_report.target_user_id);
  elsif p_action <> 'dismiss' then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001', detail = 'Pick hide, suspend, or dismiss.';
  end if;

  update public.reports
  set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end,
      resolution = case p_action when 'hide' then 'hidden' when 'suspend' then 'suspended' end,
      resolved_by = p_admin_id,
      resolved_at = now()
  where status = 'open'
    and target_type = v_report.target_type
    and target_id = v_report.target_id;
end;
$$;
--> statement-breakpoint

-- Hidden messages also leave Realtime and direct reads.
drop policy if exists messages_select_members on public.messages;
--> statement-breakpoint
create policy messages_select_members
on public.messages
for select
to authenticated
using (
  hidden_at is null
  and case
    when trade_id is not null then rls.is_trade_member(trade_id)
    else rls.is_conversation_member(conversation_id)
  end
  and not rls.viewer_blocked(sender_id)
);
--> statement-breakpoint

-- Daily: posts hidden by moderation are deleted after 90 days (docs/database.md
-- section 9, Proposed). Their photo files go with the orphan photo cleanup.
create or replace function app.posts_purge_hidden()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.posts
  where id in (
    select id from public.posts where hidden_at < now() - interval '90 days' limit 500
  );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
--> statement-breakpoint
select cron.schedule('posts_purge_hidden', '55 19 * * *', 'select app.posts_purge_hidden()');
