alter table public.chats add column if not exists group_photo_version uuid;

create table if not exists public.group_chat_photos (
  chat_id uuid primary key references public.chats(id) on delete cascade,
  version uuid not null,
  webp_base64 text not null check (char_length(webp_base64) between 1 and 174764)
);
alter table public.group_chat_photos enable row level security;
revoke all on public.group_chat_photos from public, anon, authenticated;
grant select on public.group_chat_photos to authenticated;
grant select, insert, update, delete on public.group_chat_photos to service_role;

create policy "group participants read photos" on public.group_chat_photos
  for select to authenticated using (public.is_chat_participant(chat_id));

create or replace function public.set_group_chat_photo(target_chat uuid, actor uuid, photo_base64 text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  next_version uuid;
begin
  perform 1 from public.chats c where c.id = target_chat and c.chat_type = 'group'
    and actor = any(c.participants) and actor = any(c.group_admin_ids) for update;
  if not found then return false; end if;

  if photo_base64 is null then
    delete from public.group_chat_photos where chat_id = target_chat;
  else
    next_version := gen_random_uuid();
    insert into public.group_chat_photos (chat_id, version, webp_base64)
      values (target_chat, next_version, photo_base64)
      on conflict (chat_id) do update set version = excluded.version, webp_base64 = excluded.webp_base64;
  end if;
  update public.chats set group_photo_version = next_version where id = target_chat;
  return true;
end;
$$;
revoke all on function public.set_group_chat_photo(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.set_group_chat_photo(uuid, uuid, text) to service_role;
