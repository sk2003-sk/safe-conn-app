alter table public.messages add column if not exists edited_at timestamptz;

-- Client inserts cannot claim that a new message was edited.
create or replace function public.clear_new_message_edit_timestamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.edited_at := null;
  return new;
end;
$$;

create or replace trigger clear_new_message_edit_timestamp
  before insert on public.messages
  for each row execute function public.clear_new_message_edit_timestamp();
revoke all on function public.clear_new_message_edit_timestamp() from public, anon, authenticated;

-- Only the server can run this after verifying the session and moderating the text.
create or replace function public.edit_chat_message(
  target_chat uuid, target_message uuid, author uuid, expected_edit timestamptz, new_text text
)
returns jsonb
language sql
set search_path = ''
as $$
  update public.messages as message
    set content = case
      when coalesce(message.ai_response->>'storyId', '') = ''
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

revoke all on function public.edit_chat_message(uuid, uuid, uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.edit_chat_message(uuid, uuid, uuid, timestamptz, text) to service_role;
