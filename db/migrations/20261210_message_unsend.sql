alter table public.messages add column if not exists unsent_at timestamptz;

alter table public.messages add constraint unsent_message_has_no_payload check (
  unsent_at is null or (
    content = '' and file_url is null and file_type is null and ai_response is null
    and reply_to_id is null and edited_at is null and not forwarded
  )
);

create index if not exists messages_attachment_idx on public.messages (file_url) where file_url is not null;

create table if not exists public.retired_chat_attachments (
  file_path text primary key,
  message_id uuid not null unique,
  purged_at timestamptz
);
alter table public.retired_chat_attachments enable row level security;
revoke all on public.retired_chat_attachments from public, anon, authenticated;
grant select, insert, update on public.retired_chat_attachments to service_role;

create or replace function public.can_access_chat_attachment(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.retired_chat_attachments a where a.file_path = object_name
      and public.is_chat_participant(public.chat_attachment_conversation(a.file_path))
  );
$$;
revoke all on function public.can_access_chat_attachment(text) from public, anon;
grant execute on function public.can_access_chat_attachment(text) to authenticated;

create policy "exclude retired chat attachments" on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'chat-media' or public.can_access_chat_attachment(name))
  with check (bucket_id <> 'chat-media' or public.can_access_chat_attachment(name));

-- Serialize reuse of a path with its retirement, including concurrent sends.
create or replace function public.guard_chat_message_attachment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.unsent_at is not null then
    raise exception 'A new message cannot be unsent' using errcode = '42501';
  end if;
  if new.file_url is not null then
    perform pg_advisory_xact_lock(hashtextextended(new.file_url, 0));
    if exists (select 1 from public.retired_chat_attachments a where a.file_path = new.file_url) then
      raise exception 'Attachment unavailable' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create or replace trigger guard_chat_message_attachment before insert on public.messages
  for each row execute function public.guard_chat_message_attachment();
revoke all on function public.guard_chat_message_attachment() from public, anon, authenticated;

create or replace function public.message_reply_target(public.messages)
returns setof public.messages
rows 1
language sql
stable
security invoker
as $$
  select target.* from public.messages target
  where target.chat_id = $1.chat_id and target.id = $1.reply_to_id and target.unsent_at is null;
$$;

create or replace function public.unsend_chat_message(actor uuid, target_chat uuid, target_message uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  original public.messages%rowtype;
  cleanup_path text;
begin
  select m.* into original from public.messages m
    where m.id = target_message and m.chat_id = target_chat and m.sender_id = actor
      and exists (select 1 from public.chats c where c.id = target_chat and actor = any(c.participants))
    for update;
  if not found then return null; end if;

  if original.unsent_at is null then
    if original.file_url is not null then
      perform pg_advisory_xact_lock(hashtextextended(original.file_url, 0));
    end if;
    update public.messages set content = '', file_url = null, file_type = null, ai_response = null,
      reply_to_id = null, edited_at = null, forwarded = false, unsent_at = clock_timestamp()
      where id = target_message;
    if public.chat_attachment_conversation(original.file_url) = target_chat
      and split_part(original.file_url, '/', 1) = actor::text
      and not exists (select 1 from public.messages where file_url = original.file_url)
    then
      insert into public.retired_chat_attachments (file_path, message_id) values (original.file_url, target_message)
        on conflict do nothing;
    end if;
  end if;

  select a.file_path into cleanup_path from public.retired_chat_attachments a
    where a.message_id = target_message and a.purged_at is null;
  return jsonb_build_object('id', target_message, 'path', cleanup_path);
end;
$$;
revoke all on function public.unsend_chat_message(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.unsend_chat_message(uuid, uuid, uuid) to service_role;
