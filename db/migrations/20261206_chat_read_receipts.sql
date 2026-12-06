-- Keep message read progress in the database so it is shared across devices.
create table if not exists public.chat_read_states (
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

alter table public.chat_read_states enable row level security;
drop policy if exists "chat read states read participant" on public.chat_read_states;
create policy "chat read states read participant" on public.chat_read_states
  for select to authenticated using (public.is_chat_participant(chat_id));

revoke all on public.chat_read_states from anon, authenticated;
grant select on public.chat_read_states to authenticated;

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

  insert into public.chat_read_states (chat_id, user_id, last_read_at)
  values (target_chat_id, caller_id, safe_read_through)
  on conflict (chat_id, user_id) do update
    set last_read_at = greatest(public.chat_read_states.last_read_at, excluded.last_read_at),
        updated_at = now()
    where public.chat_read_states.last_read_at < excluded.last_read_at;
end;
$$;

revoke all on function public.mark_chat_read(uuid, timestamptz) from public;
grant execute on function public.mark_chat_read(uuid, timestamptz) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.chat_read_states;
exception when duplicate_object then null; end $$;
