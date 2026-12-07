begin;

-- Attachments use the same membership test as message reads. The parser also
-- handles invalid or unrelated object names without casting them as UUIDs.
create or replace function public.chat_attachment_conversation(object_name text)
returns uuid
language sql
immutable
strict
set search_path = ''
as $$
  select (regexp_match(
    object_name,
    '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/chats/([a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})/[^/]+$'
  ))[2]::uuid;
$$;

revoke all on function public.chat_attachment_conversation(text) from public, anon;
grant execute on function public.chat_attachment_conversation(text) to authenticated;

drop policy if exists "chat media read participant" on storage.objects;
create policy "chat media read participant" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-media'
    and public.is_chat_participant(public.chat_attachment_conversation(name))
  );

drop policy if exists "chat media insert participant" on storage.objects;
create policy "chat media insert participant" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-media'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and public.is_chat_participant(public.chat_attachment_conversation(name))
  );

drop policy if exists "chat media update own" on storage.objects;
create policy "chat media update own" on storage.objects
  for update to authenticated using (
    bucket_id = 'chat-media'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and public.is_chat_participant(public.chat_attachment_conversation(name))
  ) with check (
    bucket_id = 'chat-media'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and public.is_chat_participant(public.chat_attachment_conversation(name))
  );

drop policy if exists "chat media delete own" on storage.objects;
create policy "chat media delete own" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-media'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and public.is_chat_participant(public.chat_attachment_conversation(name))
  );

-- Existing messages remain readable. For new messages, accept only an uploaded
-- file in the sender's folder for this conversation.
drop policy if exists "messages attach own conversation media" on public.messages;
create policy "messages attach own conversation media" on public.messages
  as restrictive for insert to authenticated with check (
    (file_url is null and file_type is null)
    or (
      file_type in ('image', 'video', 'audio', 'document', 'unknown')
      and split_part(file_url, '/', 1) = (select auth.uid())::text
      and public.chat_attachment_conversation(file_url) = chat_id
      and exists (
        select 1 from storage.objects object
        where object.bucket_id = 'chat-media' and object.name = messages.file_url
      )
    )
  );

commit;
