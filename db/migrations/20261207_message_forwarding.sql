alter table public.messages add column if not exists forwarded boolean not null default false;

create policy "forwarded messages require the server" on public.messages
  as restrictive for insert to authenticated with check (not forwarded);

create index if not exists messages_forwarded_file_idx on public.messages (file_url) where forwarded;

-- Keep Storage reads out of the messages INSERT policy's recursive policy check.
create or replace function public.can_read_forwarded_attachment(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
    where m.forwarded and m.file_url = object_name and public.is_chat_participant(m.chat_id)
  );
$$;

revoke all on function public.can_read_forwarded_attachment(text) from public, anon;
grant execute on function public.can_read_forwarded_attachment(text) to authenticated;

-- A copied file is invisible until its destination message has committed.
create policy "read only sent forwarded attachments" on storage.objects
  as restrictive for select to authenticated using (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
    or public.can_read_forwarded_attachment(name)
  );

create policy "forwarded attachment inserts require the server" on storage.objects
  as restrictive for insert to authenticated with check (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  );

create policy "forwarded attachment updates require the server" on storage.objects
  as restrictive for update to authenticated using (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  ) with check (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  );

create policy "forwarded attachment deletes require the server" on storage.objects
  as restrictive for delete to authenticated using (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  );

create or replace function public.forward_chat_message(
  actor uuid, source_chat uuid, source_message uuid, destination_chat uuid,
  forwarded_message uuid, expected_edit timestamptz, attachment_copy text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  original public.messages%rowtype;
  sent public.messages%rowtype;
  message_body text;
begin
  if source_chat = destination_chat or not exists (
    select 1 from public.chats c where c.id = source_chat and actor = any(c.participants)
  ) or not exists (
    select 1 from public.chats c where c.id = destination_chat and actor = any(c.participants)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = actor and b.blocked_id = any(c.participants))
          or (b.blocked_id = actor and b.blocker_id = any(c.participants))
      )
  ) then
    return null;
  end if;

  select m.* into original from public.messages m
    where m.id = source_message and m.chat_id = source_chat
      and m.edited_at is not distinct from expected_edit
    for share;
  if not found then return null; end if;

  message_body := case
    when not original.forwarded and coalesce(original.ai_response->>'storyId', '') = ''
      and starts_with(original.content, E'Story reply:\n') then substr(original.content, char_length(E'Story reply:\n') + 1)
    else original.content
  end;

  if original.file_url is null then
    if attachment_copy is not null or btrim(message_body) = '' then return null; end if;
  elsif public.chat_attachment_conversation(original.file_url) is distinct from source_chat
    or original.file_type is null or original.file_type not in ('image', 'video', 'audio', 'document', 'unknown')
    or attachment_copy is null
    or not starts_with(attachment_copy, actor::text || '/chats/' || destination_chat::text || '/forwarded-' || forwarded_message::text || '-')
    or public.chat_attachment_conversation(attachment_copy) is distinct from destination_chat
    or not exists (select 1 from storage.objects where bucket_id = 'chat-media' and name = attachment_copy)
  then
    return null;
  end if;

  insert into public.messages (id, chat_id, sender_id, content, file_url, file_type, forwarded)
    values (forwarded_message, destination_chat, actor, message_body, attachment_copy,
      case when attachment_copy is not null then original.file_type end, true)
    on conflict (id) do nothing returning * into sent;
  if found then
    update public.chats set updated_at = greatest(updated_at, sent.created_at) where id = destination_chat;
  else
    select m.* into sent from public.messages m
      where m.id = forwarded_message and m.chat_id = destination_chat and m.sender_id = actor and m.forwarded;
    if not found then return null; end if;
  end if;
  return jsonb_build_object('id', sent.id, 'path', sent.file_url);
end;
$$;

revoke all on function public.forward_chat_message(uuid, uuid, uuid, uuid, uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.forward_chat_message(uuid, uuid, uuid, uuid, uuid, timestamptz, text) to service_role;

-- Forwarded text is plain content even if it starts with a legacy Story label.
create or replace function public.edit_chat_message(
  target_chat uuid, target_message uuid, author uuid, expected_edit timestamptz, new_text text
)
returns jsonb
language sql
set search_path = ''
as $$
  update public.messages as message
    set content = case
      when not message.forwarded and coalesce(message.ai_response->>'storyId', '') = ''
        and starts_with(message.content, E'Story reply:\n') then E'Story reply:\n' || new_text
      else new_text
    end, edited_at = clock_timestamp()
    from public.chats as chat
    where chat.id = target_chat and message.chat_id = chat.id
      and message.id = target_message and message.sender_id = author
      and author = any (chat.participants)
      and message.edited_at is not distinct from expected_edit
      and char_length(btrim(message.content)) > 0
      and char_length(btrim(new_text)) between 1 and 4000
    returning jsonb_build_object('editedAt', message.edited_at, 'text', message.content);
$$;
