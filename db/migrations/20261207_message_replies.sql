begin;

alter table public.messages add column if not exists reply_to_id uuid;

create unique index if not exists messages_chat_id_id_uidx
  on public.messages (chat_id, id);
create index if not exists messages_reply_to_idx
  on public.messages (chat_id, reply_to_id) where reply_to_id is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.messages'::regclass and conname = 'messages_reply_same_chat'
  ) then
    alter table public.messages add constraint messages_reply_same_chat
      foreign key (chat_id, reply_to_id) references public.messages (chat_id, id)
      on delete set null (reply_to_id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.messages'::regclass and conname = 'messages_cannot_reply_to_self'
  ) then
    alter table public.messages add constraint messages_cannot_reply_to_self
      check (reply_to_id is distinct from id);
  end if;
end
$$;

-- PostgREST uses this computed to-one relationship to disambiguate a message's
-- reply target. Security invoker keeps the parent under the existing chat RLS.
create or replace function public.message_reply_target(public.messages)
returns setof public.messages
rows 1
language sql
stable
security invoker
as $$
  select target.*
  from public.messages target
  where target.chat_id = $1.chat_id and target.id = $1.reply_to_id;
$$;

revoke all on function public.message_reply_target(public.messages) from public, anon;
grant execute on function public.message_reply_target(public.messages) to authenticated;

notify pgrst, 'reload schema';
commit;
