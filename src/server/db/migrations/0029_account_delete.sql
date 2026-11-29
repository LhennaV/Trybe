-- Account deletion (DEL-01, DEL-03; docs/database.md section 9). A real
-- delete, not a deactivation.
--
-- DELETE /api/me. In one transaction:
-- 1. Cancels every active trade as withdrawn, freeing the other person's
--    reserved items (through app.trade_cancel, trades in id order).
-- 2. Deletes the person's chat messages. Offer cards and system lines stay,
--    so the other person's trade history still reads right.
-- 3. Deletes the auth user. Everything else follows by foreign keys: the
--    profile, hobbies, items (their delete trigger cancels anything left),
--    posts, photos rows, likes, saves, conversations, notifications, blocks,
--    mutes, ratings about them. Trades, offers, reports they filed, and
--    ratings they wrote keep a null id ("Deleted user").
-- 4. Strips the person's data out of the audit log and forgets them as the
--    actor, and blanks their id out of other people's rows. The rows stay,
--    so the history of trades stays consistent.
-- The photo files in Storage are deleted by the server right after, since
-- SQL can't remove them (src/server/users/deleteAccount.ts).
create or replace function app.account_delete(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_trade_id uuid;
  v_id text := p_user_id::text;
begin
  if not exists (select 1 from public.users where id = p_user_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001', detail = 'That account is already gone.';
  end if;

  for v_trade_id in
    select id from public.trades
    where status in ('pending', 'accepted')
      and p_user_id in (initiator_id, recipient_id)
    order by id
  loop
    perform app.trade_cancel(v_trade_id, p_user_id, 'withdrawn');
  end loop;

  delete from public.messages where sender_id = p_user_id and type = 'text';

  delete from auth.users where id = p_user_id;

  -- Last, because the deletes above write audit rows of their own. Rows about
  -- them or written by them lose their contents; table, action, and time stay.
  update app.audit_log
  set old_data = null, new_data = null, actor_id = null
  where actor_id = p_user_id
     or record_id = p_user_id
     or v_id in (
       old_data ->> 'owner_id', new_data ->> 'owner_id',
       old_data ->> 'user_id', new_data ->> 'user_id',
       old_data ->> 'made_by', new_data ->> 'made_by',
       old_data ->> 'rater_id', new_data ->> 'rater_id',
       old_data ->> 'reporter_id', new_data ->> 'reporter_id',
       old_data ->> 'blocker_id', new_data ->> 'blocker_id'
     );

  -- Other people's rows (their trades, conversations, reports) keep their
  -- contents, with this person's id blanked out wherever it appears. A text
  -- scan of the log, which is fine for something as rare as a deletion.
  update app.audit_log
  set old_data = replace(old_data::text, '"' || v_id || '"', 'null')::jsonb,
      new_data = replace(new_data::text, '"' || v_id || '"', 'null')::jsonb
  where old_data::text like '%' || v_id || '%'
     or new_data::text like '%' || v_id || '%';
end;
$$;
