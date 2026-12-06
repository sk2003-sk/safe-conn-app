create table if not exists public.broadcast_channels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name varchar(60) not null check (char_length(btrim(name)) between 1 and 60),
  description varchar(200) not null default '',
  created_at timestamptz not null default now()
);
create index if not exists broadcast_channels_created_idx on public.broadcast_channels(created_at desc);

create table if not exists public.broadcast_channel_members (
  channel_id uuid not null references public.broadcast_channels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);
create index if not exists broadcast_members_user_idx on public.broadcast_channel_members(user_id, joined_at desc);

create table if not exists public.broadcast_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.broadcast_channels(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists broadcast_messages_channel_idx on public.broadcast_messages(channel_id, created_at desc);

alter table public.broadcast_channels enable row level security;
alter table public.broadcast_channel_members enable row level security;
alter table public.broadcast_messages enable row level security;

create or replace function public.is_broadcast_member(channel_input uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.broadcast_channel_members m
    where m.channel_id = channel_input and m.user_id = auth.uid()
  );
$$;
revoke all on function public.is_broadcast_member(uuid) from public, anon;
grant execute on function public.is_broadcast_member(uuid) to authenticated;

create or replace function public.create_broadcast_channel(channel_name text, channel_description text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  normalized_name text := pg_catalog.btrim(coalesce(channel_name, ''));
  normalized_description text := pg_catalog.btrim(coalesce(channel_description, ''));
  new_channel uuid;
begin
  if caller is null then raise insufficient_privilege using message = 'Sign in to create a channel.'; end if;
  if pg_catalog.char_length(normalized_name) not between 1 and 60 then
    raise invalid_parameter_value using message = 'Channel names must be between 1 and 60 characters.';
  end if;
  if pg_catalog.char_length(normalized_description) > 200 then
    raise invalid_parameter_value using message = 'Channel descriptions must be 200 characters or fewer.';
  end if;
  insert into public.broadcast_channels(owner_id, name, description)
    values (caller, normalized_name, normalized_description) returning id into new_channel;
  insert into public.broadcast_channel_members(channel_id, user_id, role)
    values (new_channel, caller, 'owner');
  return new_channel;
end;
$$;
revoke all on function public.create_broadcast_channel(text, text) from public, anon;
grant execute on function public.create_broadcast_channel(text, text) to authenticated;

create or replace function public.join_broadcast_channel(channel_input uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  owner uuid;
begin
  if caller is null then raise insufficient_privilege using message = 'Sign in to join a channel.'; end if;
  select owner_id into owner from public.broadcast_channels where id = channel_input;
  if owner is null then raise no_data_found using message = 'Channel not found.'; end if;
  if not public.can_view_profile(owner) then raise insufficient_privilege using message = 'This channel is unavailable.'; end if;
  insert into public.broadcast_channel_members(channel_id, user_id, role)
    values (channel_input, caller, 'member') on conflict (channel_id, user_id) do nothing;
  return true;
end;
$$;
revoke all on function public.join_broadcast_channel(uuid) from public, anon;
grant execute on function public.join_broadcast_channel(uuid) to authenticated;

create or replace function public.leave_broadcast_channel(channel_input uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then raise insufficient_privilege using message = 'Sign in to leave a channel.'; end if;
  delete from public.broadcast_channel_members
    where channel_id = channel_input and user_id = caller and role = 'member';
  if not found then raise insufficient_privilege using message = 'Channel owners cannot leave their own channel.'; end if;
  return true;
end;
$$;
revoke all on function public.leave_broadcast_channel(uuid) from public, anon;
grant execute on function public.leave_broadcast_channel(uuid) to authenticated;

drop policy if exists "broadcast channels read visible owners" on public.broadcast_channels;
create policy "broadcast channels read visible owners" on public.broadcast_channels
  for select to authenticated using (public.can_view_profile(owner_id));
drop policy if exists "broadcast members read self or owner" on public.broadcast_channel_members;
create policy "broadcast members read self or owner" on public.broadcast_channel_members
  for select to authenticated using (
    auth.uid() = user_id or exists (
      select 1 from public.broadcast_channels c where c.id = channel_id and c.owner_id = auth.uid()
    )
  );
drop policy if exists "broadcast messages read members" on public.broadcast_messages;
create policy "broadcast messages read members" on public.broadcast_messages
  for select to authenticated using (
    public.is_broadcast_member(channel_id) and exists (
      select 1 from public.broadcast_channels c where c.id = channel_id and public.can_view_profile(c.owner_id)
    )
  );

grant select on public.broadcast_channels, public.broadcast_channel_members, public.broadcast_messages to authenticated;
revoke insert, update, delete on public.broadcast_channels, public.broadcast_channel_members, public.broadcast_messages from public, anon, authenticated;
grant select, insert, update, delete on public.broadcast_channels, public.broadcast_channel_members, public.broadcast_messages to service_role;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='broadcast_channels') then
    alter publication supabase_realtime add table public.broadcast_channels;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='broadcast_channel_members') then
    alter publication supabase_realtime add table public.broadcast_channel_members;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='broadcast_messages') then
    alter publication supabase_realtime add table public.broadcast_messages;
  end if;
end $$;
