alter table public.chats add column if not exists group_admin_ids uuid[] not null default '{}';

-- Existing groups stored sorted member IDs and did not record the creator.
update public.chats c set group_admin_ids = array[coalesce((
  select p.id from public.profiles p where p.id = any(c.participants) order by array_position(c.participants, p.id) limit 1
), c.participants[1])]
where c.chat_type = 'group' and cardinality(c.participants) > 0 and cardinality(c.group_admin_ids) = 0;

alter table public.chats
  drop constraint chats_shape_check,
  add constraint chats_shape_check check (
    array_position(participants, null::uuid) is null
    and array_position(group_admin_ids, null::uuid) is null
    and group_admin_ids <@ participants
    and (
      (chat_type = 'direct' and cardinality(participants) = 2 and title is null and cardinality(group_admin_ids) = 0)
      or (chat_type = 'group' and cardinality(participants) <= 32 and title is not null
        and char_length(btrim(title)) between 1 and 60
        and (cardinality(participants) = 0) = (cardinality(group_admin_ids) = 0))
    )
  );

create or replace function public.initialize_group_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.chat_type = 'group' and cardinality(new.participants) > 0 and cardinality(new.group_admin_ids) = 0 then
    new.group_admin_ids := array[case when auth.uid() = any(new.participants) then auth.uid() else new.participants[1] end];
  end if;
  return new;
end;
$$;
create or replace trigger initialize_group_admin before insert on public.chats
  for each row execute function public.initialize_group_admin();
revoke all on function public.initialize_group_admin() from public, anon, authenticated;

create or replace function public.is_chat_participant(cid uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select (select public.session_meets_mfa()) and exists (
    select 1 from public.chats c where c.id = cid and auth.uid() = any(c.participants)
  );
$$;

create table if not exists public.group_membership_changes (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  active boolean not null,
  primary key (chat_id, user_id)
);
alter table public.group_membership_changes enable row level security;
revoke all on public.group_membership_changes from public, anon, authenticated;
grant select on public.group_membership_changes to authenticated;
create policy "read own group membership changes" on public.group_membership_changes
  for select to authenticated using (user_id = (select auth.uid()) and (select public.session_meets_mfa()));

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
    and schemaname = 'public' and tablename = 'group_membership_changes') then
    alter publication supabase_realtime add table public.group_membership_changes;
  end if;
end;
$$;

create or replace function public.manage_group_chat(
  target_chat uuid, action text, target_member uuid default null, new_title text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_chat public.chats%rowtype;
  members uuid[];
  admins uuid[];
  title_update text;
  affected_member uuid;
  active_membership boolean;
begin
  if caller is null or not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Verify your sign-in to manage a group.';
  end if;
  select c.* into current_chat from public.chats c
    where c.id = target_chat and c.chat_type = 'group' and caller = any(c.participants) for update;
  if not found then
    raise insufficient_privilege using message = 'This group is unavailable.';
  end if;
  if action is distinct from 'leave' and not (caller = any(current_chat.group_admin_ids)) then
    raise insufficient_privilege using message = 'Only a group admin can do that.';
  end if;

  members := current_chat.participants;
  admins := current_chat.group_admin_ids;
  title_update := current_chat.title;

  case action
    when 'rename' then
      title_update := btrim(coalesce(new_title, ''), E' \t\n\r');
      if char_length(title_update) not between 1 and 60 then
        raise invalid_parameter_value using message = 'Group names must be between 1 and 60 characters.';
      end if;
    when 'add' then
      if target_member is null then
        raise invalid_parameter_value using message = 'Choose a person to add.';
      end if;
      if target_member = any(members) then return; end if;
      if cardinality(members) >= 32 then
        raise invalid_parameter_value using message = 'Groups can have up to 32 members.';
      end if;
      if not exists (select 1 from public.profiles p where p.id = target_member) then
        raise foreign_key_violation using message = 'That person is unavailable.';
      end if;
      if exists (select 1 from public.user_blocks b
        where (b.blocker_id = target_member and b.blocked_id = any(members))
          or (b.blocked_id = target_member and b.blocker_id = any(members))) then
        raise insufficient_privilege using message = 'That person cannot be added to this group.';
      end if;
      members := array_append(members, target_member);
      affected_member := target_member;
      active_membership := true;
    when 'remove' then
      if target_member is null or target_member = caller or target_member = any(admins) then
        raise invalid_parameter_value using message = 'Choose a regular member to remove, or use Leave group to remove yourself.';
      end if;
      if not (target_member = any(members)) then return; end if;
      members := array_remove(members, target_member);
      affected_member := target_member;
      active_membership := false;
    when 'promote' then
      if target_member is null or not (target_member = any(members)) then
        raise invalid_parameter_value using message = 'Choose a current member.';
      end if;
      if target_member = any(admins) then return; end if;
      admins := array_append(admins, target_member);
    when 'demote' then
      if target_member is null or not (target_member = any(admins)) then return; end if;
      if cardinality(admins) = 1 then
        raise invalid_parameter_value using message = 'Make someone else an admin first.';
      end if;
      admins := array_remove(admins, target_member);
    when 'leave' then
      members := array_remove(members, caller);
      admins := array_remove(admins, caller);
      if cardinality(admins) = 0 and cardinality(members) > 0 then
        admins := array[coalesce((
          select p.id from public.profiles p where p.id = any(members) order by array_position(members, p.id) limit 1
        ), members[1])];
      end if;
      affected_member := caller;
      active_membership := false;
    else
      raise invalid_parameter_value using message = 'Unknown group action.';
  end case;

  update public.chats set participants = members, group_admin_ids = admins, title = title_update where id = target_chat;
  if affected_member is not null then
    insert into public.group_membership_changes (chat_id, user_id, active)
      select target_chat, p.id, active_membership from public.profiles p where p.id = affected_member
      on conflict (chat_id, user_id) do update set active = excluded.active;
  end if;
end;
$$;
revoke all on function public.manage_group_chat(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.manage_group_chat(uuid, text, uuid, text) to authenticated;
