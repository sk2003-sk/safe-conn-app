-- Distinguish message arrival from a member opening the conversation.
alter table public.chat_read_states alter column last_read_at drop not null;
alter table public.chat_read_states add column if not exists last_delivered_at timestamptz;

create or replace function public.mark_chat_read(target_chat_id uuid, read_through timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  latest_incoming timestamptz;
  safe_read_through timestamptz;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Sign in to update read status.';
  end if;
  if not public.is_chat_participant(target_chat_id) then
    raise insufficient_privilege using message = 'You are not a member of this chat.';
  end if;

  select max(m.created_at) into latest_incoming
  from public.messages m
  where m.chat_id = target_chat_id and m.sender_id <> caller_id;
  if latest_incoming is null or read_through is null then return; end if;
  safe_read_through := least(read_through, latest_incoming);

  insert into public.chat_read_states (chat_id, user_id, last_read_at, last_delivered_at)
  values (target_chat_id, caller_id, safe_read_through, safe_read_through)
  on conflict (chat_id, user_id) do update
    set last_read_at = greatest(public.chat_read_states.last_read_at, excluded.last_read_at),
        last_delivered_at = greatest(public.chat_read_states.last_delivered_at, excluded.last_delivered_at),
        updated_at = now()
    where public.chat_read_states.last_read_at is null
       or public.chat_read_states.last_read_at < excluded.last_read_at;
end;
$$;

create or replace function public.mark_chat_delivered(target_chat_id uuid, delivered_through timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  latest_incoming timestamptz;
  safe_delivered_through timestamptz;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Sign in to update delivery status.';
  end if;
  if not public.is_chat_participant(target_chat_id) then
    raise insufficient_privilege using message = 'You are not a member of this chat.';
  end if;

  select max(m.created_at) into latest_incoming
  from public.messages m
  where m.chat_id = target_chat_id and m.sender_id <> caller_id;
  if latest_incoming is null or delivered_through is null then return; end if;
  safe_delivered_through := least(delivered_through, latest_incoming);

  insert into public.chat_read_states (chat_id, user_id, last_delivered_at)
  values (target_chat_id, caller_id, safe_delivered_through)
  on conflict (chat_id, user_id) do update
    set last_delivered_at = greatest(public.chat_read_states.last_delivered_at, excluded.last_delivered_at),
        updated_at = now()
    where public.chat_read_states.last_delivered_at is null
       or public.chat_read_states.last_delivered_at < excluded.last_delivered_at;
end;
$$;

revoke all on function public.mark_chat_read(uuid, timestamptz) from public;
grant execute on function public.mark_chat_read(uuid, timestamptz) to authenticated;
revoke all on function public.mark_chat_delivered(uuid, timestamptz) from public;
grant execute on function public.mark_chat_delivered(uuid, timestamptz) to authenticated;
