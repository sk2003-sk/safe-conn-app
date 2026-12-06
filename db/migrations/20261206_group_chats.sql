-- Extend direct conversations with secure, named group chats.
alter table public.chats
  add column if not exists chat_type text not null default 'direct',
  add column if not exists title text;

alter table public.chats drop constraint if exists chats_one_to_one_check;
alter table public.chats drop constraint if exists chats_shape_check;
alter table public.chats add constraint chats_shape_check check (
  cardinality(participants) between 2 and 32
  and array_position(participants, null::uuid) is null
  and (
    (chat_type = 'direct' and cardinality(participants) = 2 and title is null)
    or (chat_type = 'group' and cardinality(participants) between 3 and 32
        and title is not null and char_length(btrim(title)) between 1 and 60)
  )
);

create or replace function public.is_chat_participant(cid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.chats c
    where c.id = cid
      and auth.uid() = any (c.participants)
      and (
        (c.chat_type = 'direct' and cardinality(c.participants) = 2)
        or (c.chat_type = 'group' and cardinality(c.participants) between 3 and 32
            and c.title is not null and char_length(btrim(c.title)) between 1 and 60)
      )
  );
$$;

revoke all on function public.is_chat_participant(uuid) from public;
grant execute on function public.is_chat_participant(uuid) to authenticated;

drop policy if exists "chats read participant" on public.chats;
create policy "chats read participant" on public.chats
  for select to authenticated using (public.is_chat_participant(id));

drop policy if exists "chats insert participant" on public.chats;
drop policy if exists "chats update participant" on public.chats;
create policy "chats update participant" on public.chats
  for update to authenticated using (public.is_chat_participant(id))
  with check (public.is_chat_participant(id));

revoke insert on public.chats from anon, authenticated;
grant select on public.chats to authenticated;
grant update (updated_at) on public.chats to authenticated;

create or replace function public.get_or_create_direct_chat(other_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  pair uuid[];
  chat_id uuid;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Sign in to start a chat.';
  end if;
  if other_id is null or other_id = caller_id then
    raise invalid_parameter_value using message = 'Select another participant.';
  end if;
  if not exists (select 1 from public.profiles where id = other_id) then
    raise foreign_key_violation using message = 'Participant does not exist.';
  end if;

  pair := array[least(caller_id, other_id), greatest(caller_id, other_id)];
  perform pg_advisory_xact_lock(hashtextextended('direct-chat:' || pair::text, 0));
  select id into chat_id from public.chats
  where chat_type = 'direct' and participants @> pair and cardinality(participants) = 2
  order by created_at, id limit 1;

  if chat_id is null then
    insert into public.chats (participants, chat_type, title)
    values (pair, 'direct', null) returning id into chat_id;
  end if;
  return chat_id;
end;
$$;

revoke all on function public.get_or_create_direct_chat(uuid) from public;
grant execute on function public.get_or_create_direct_chat(uuid) to authenticated;

create or replace function public.create_group_chat(group_title text, member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := auth.uid();
  all_members uuid[];
  distinct_count integer;
  profile_count integer;
  chat_id uuid;
  normalized_title text := btrim(coalesce(group_title, ''));
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Sign in to create a group chat.';
  end if;
  if normalized_title = '' or char_length(normalized_title) > 60 then
    raise invalid_parameter_value using message = 'Group names must be between 1 and 60 characters.';
  end if;
  if member_ids is null or cardinality(member_ids) < 2 or cardinality(member_ids) > 31
    or array_position(member_ids, null::uuid) is not null then
    raise invalid_parameter_value using message = 'Choose between 2 and 31 other members.';
  end if;
  if caller_id = any(member_ids) then
    raise invalid_parameter_value using message = 'You are already included in the group.';
  end if;

  select count(distinct member_id)::integer into distinct_count
    from unnest(member_ids) as selected(member_id);
  if distinct_count <> cardinality(member_ids) then
    raise invalid_parameter_value using message = 'Choose each member only once.';
  end if;
  select count(*)::integer into profile_count
    from public.profiles where id = any(member_ids);
  if profile_count <> cardinality(member_ids) then
    raise foreign_key_violation using message = 'One or more selected members no longer exist.';
  end if;

  select array_agg(member_id order by member_id) into all_members
    from unnest(member_ids || array[caller_id]) as selected(member_id);
  if exists (
    select 1 from public.user_blocks b
    where b.blocker_id = any(all_members) and b.blocked_id = any(all_members)
  ) then
    raise insufficient_privilege using message = 'A selected member cannot be added to this group.';
  end if;

  insert into public.chats (participants, chat_type, title)
  values (all_members, 'group', normalized_title)
  returning id into chat_id;
  return chat_id;
end;
$$;

revoke all on function public.create_group_chat(text, uuid[]) from public;
grant execute on function public.create_group_chat(text, uuid[]) to authenticated;
