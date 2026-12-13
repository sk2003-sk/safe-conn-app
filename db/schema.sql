-- Safe Conn — Supabase schema
-- Paste this whole file into the Supabase dashboard: SQL Editor -> New query -> Run.

-- ---------------------------------------------------------------- tables

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text not null,
  username text,
  bio text,
  avatar_url text,
  birthday text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_key
  on public.profiles (lower(username));

alter table public.profiles
  add column if not exists account_visibility text not null default 'public'
  check (account_visibility in ('public', 'private'));

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  caption text not null default '',
  file_url text,
  file_type text,
  created_at timestamptz not null default now()
);

create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_user_idx on public.posts (user_id);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists post_comments_post_idx
  on public.post_comments (post_id, created_at);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.follow_requests (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id),
  check (requester_id <> target_id)
);

create index if not exists follow_requests_target_idx on public.follow_requests (target_id, created_at);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(),
  check (reported_user_id is not null or post_id is not null)
);

create table if not exists public.saved_posts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  collection text not null default 'Saved' check (char_length(collection) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.saved_collections (
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  file_url text not null,
  file_type text not null,
  stickers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  text varchar(60) not null check (char_length(btrim(text)) between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (expires_at <= created_at + interval '24 hours')
);
create index if not exists notes_expiration_idx on public.notes (expires_at);

create table if not exists public.story_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  story_ids uuid[] not null check (cardinality(story_ids) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, title)
);

create table if not exists public.story_poll_votes (
  story_id uuid not null references public.stories(id) on delete cascade,
  sticker_index smallint not null check (sticker_index between 0 and 7),
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index smallint not null check (option_index between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (story_id, sticker_index, user_id)
);

create index if not exists story_poll_votes_story_idx
  on public.story_poll_votes (story_id, sticker_index, option_index);

alter table public.stories
  add column if not exists visibility text not null default 'private'
  check (visibility in ('private', 'public'));

alter table public.stories add column if not exists stickers jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.stories'::regclass and conname = 'stories_stickers_shape_check'
  ) then
    alter table public.stories add constraint stories_stickers_shape_check
      check (jsonb_typeof(stickers) = 'array' and jsonb_array_length(stickers) <= 8);
  end if;
end
$$;

create index if not exists stories_created_idx on public.stories (created_at desc);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  participants uuid[] not null,
  group_admin_ids uuid[] not null default '{}',
  chat_type text not null default 'direct',
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chats_participants_idx
  on public.chats using gin (participants);

alter table public.chats add column if not exists chat_type text not null default 'direct';
alter table public.chats add column if not exists title text;
alter table public.chats add column if not exists group_admin_ids uuid[] not null default '{}';
update public.chats c set group_admin_ids = array[coalesce((
  select p.id from public.profiles p where p.id = any(c.participants) order by array_position(c.participants, p.id) limit 1
), c.participants[1])]
where c.chat_type = 'group' and cardinality(c.participants) > 0 and cardinality(c.group_admin_ids) = 0;
alter table public.chats drop constraint if exists chats_one_to_one_check;
alter table public.chats drop constraint if exists chats_shape_check;
alter table public.chats add constraint chats_shape_check check (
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

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  content text not null default '',
  file_url text,
  file_type text,
  ai_response jsonb,
  created_at timestamptz not null default now()
);

create index if not exists messages_chat_idx on public.messages (chat_id, created_at);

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

create table if not exists public.chat_read_states (
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz,
  last_delivered_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid default auth.uid(),
  type text not null,
  content text not null,
  post_id uuid,
  chat_id uuid,
  username text,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------- helpers

-- Username checks need to work before the visitor has an account (signup step 2).
-- Accounts with a verified Auth factor must complete it in the current session.
-- Keep Auth's private enrollment table behind this caller-specific boolean.
create or replace function public.session_meets_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when auth.jwt() ->> 'aal' = 'aal2' then true
    else not exists (
      select 1 from auth.mfa_factors
      where user_id = auth.uid() and status = 'verified'
    )
  end;
$$;

revoke all on function public.session_meets_mfa() from public, anon;
grant execute on function public.session_meets_mfa() to authenticated;

create or replace function public.username_taken(candidate text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where lower(username) = lower(trim(candidate))
  );
$$;

revoke all on function public.username_taken(text) from public;
grant execute on function public.username_taken(text) to anon, authenticated;

-- Atomically claim a username for the signed-in user.
create or replace function public.reserve_username(candidate text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  holder uuid;
  cleaned text := lower(trim(both '@' from candidate));
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if uid is null then
    raise exception 'You must be signed in to choose a username.';
  end if;
  if cleaned !~ '^[a-z0-9._]{3,24}$' then
    raise exception 'Usernames use 3-24 letters, numbers, periods, or underscores.';
  end if;

  select id into holder
  from public.profiles
  where lower(username) = cleaned
  limit 1;

  if holder is not null and holder <> uid then
    raise exception 'That username is taken. Try another one.';
  end if;

  insert into public.profiles (id, email, name, username)
  values (
    uid,
    auth.jwt() ->> 'email',
    coalesce(auth.jwt() ->> 'email', 'Member'),
    cleaned
  )
  on conflict (id) do update
    set username = excluded.username,
        updated_at = now();

  return cleaned;
end;
$$;

revoke all on function public.reserve_username(text) from public;
grant execute on function public.reserve_username(text) to authenticated;

-- Private profile fields are only readable through this own-row function.
create or replace function public.get_my_profile()
returns setof public.profiles
language sql
security definer
set search_path = public
stable
as $$
  select *
  from public.profiles
  where id = auth.uid() and (select public.session_meets_mfa());
$$;

revoke all on function public.get_my_profile() from public;
grant execute on function public.get_my_profile() to authenticated;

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

revoke all on function public.is_chat_participant(uuid) from public;
grant execute on function public.is_chat_participant(uuid) to authenticated;

create or replace function public.can_view_profile(profile_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select (select public.session_meets_mfa()) and (
    auth.uid() = profile_id
    or exists (
      select 1 from public.profiles p
      where p.id = profile_id
        and not exists (
          select 1 from public.user_blocks b
          where (b.blocker_id = auth.uid() and b.blocked_id = profile_id)
             or (b.blocker_id = profile_id and b.blocked_id = auth.uid())
        )
        and (
          p.account_visibility = 'public'
          or exists (
            select 1 from public.follows f
            where f.follower_id = auth.uid() and f.following_id = profile_id
          )
        )
    )
  );
$$;

revoke all on function public.can_view_profile(uuid) from public;
grant execute on function public.can_view_profile(uuid) to authenticated;

create or replace function public.can_view_story(story_id_input uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select (select public.session_meets_mfa()) and exists (
    select 1 from public.stories s
    where s.id = story_id_input and (
      auth.uid() = s.user_id
      or exists (
        select 1 from public.story_highlights h
        where h.user_id = s.user_id and s.id = any(h.story_ids)
          and public.can_view_profile(h.user_id)
      )
      or (
        s.created_at > now() - interval '24 hours'
        and (
          (s.visibility = 'public' and public.can_view_profile(s.user_id))
          or (
            exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = s.user_id)
            and exists (select 1 from public.follows f where f.following_id = auth.uid() and f.follower_id = s.user_id)
          )
        )
      )
    )
  );
$$;

revoke all on function public.can_view_story(uuid) from public;
grant execute on function public.can_view_story(uuid) to authenticated;

create or replace function public.vote_story_poll(
  story_id_input uuid,
  sticker_index_input integer,
  option_index_input integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  voter uuid := auth.uid();
  story_owner uuid;
  stickers jsonb;
  poll jsonb;
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if voter is null then raise insufficient_privilege using message = 'Sign in to vote.'; end if;
  if sticker_index_input is null or sticker_index_input < 0 or sticker_index_input > 7
    or option_index_input is null or option_index_input < 0 or option_index_input > 3 then
    raise invalid_parameter_value using message = 'Choose a valid poll option.';
  end if;
  if not public.can_view_story(story_id_input) then
    raise insufficient_privilege using message = 'This story is not available to your account.';
  end if;
  select user_id, s.stickers into story_owner, stickers
  from public.stories s where id = story_id_input and created_at > now() - interval '24 hours';
  if story_owner is null then raise no_data_found using message = 'This story poll has expired.'; end if;
  if story_owner = voter then raise insufficient_privilege using message = 'Story owners cannot vote in their own polls.'; end if;
  poll := stickers -> sticker_index_input;
  if coalesce(poll ->> 'type', '') <> 'poll' or coalesce(jsonb_typeof(poll -> 'options'), '') <> 'array'
    or option_index_input >= jsonb_array_length(poll -> 'options') then
    raise invalid_parameter_value using message = 'Choose a valid poll option.';
  end if;
  insert into public.story_poll_votes (story_id, sticker_index, user_id, option_index)
  values (story_id_input, sticker_index_input, voter, option_index_input)
  on conflict (story_id, sticker_index, user_id)
  do update set option_index = excluded.option_index, created_at = now();
  return true;
end;
$$;

create or replace function public.story_poll_results(story_id_input uuid, sticker_index_input integer)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  stickers jsonb;
  poll jsonb;
  counts jsonb;
  my_vote integer;
  option_count integer;
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if auth.uid() is null then raise insufficient_privilege using message = 'Sign in to view poll results.'; end if;
  if not public.can_view_story(story_id_input) then
    raise insufficient_privilege using message = 'This story is not available to your account.';
  end if;
  select s.stickers into stickers from public.stories s where s.id = story_id_input;
  if sticker_index_input is null or sticker_index_input < 0 or sticker_index_input > 7 then
    raise invalid_parameter_value using message = 'Poll not found.';
  end if;
  poll := stickers -> sticker_index_input;
  if coalesce(poll ->> 'type', '') <> 'poll' or coalesce(jsonb_typeof(poll -> 'options'), '') <> 'array' then
    raise invalid_parameter_value using message = 'Poll not found.';
  end if;
  option_count := jsonb_array_length(poll -> 'options');
  select coalesce(jsonb_agg(vote_count order by option_index), '[]'::jsonb)
  into counts
  from (
    select i as option_index, count(v.user_id)::integer as vote_count
    from generate_series(0, option_count - 1) i
    left join public.story_poll_votes v
      on v.story_id = story_id_input and v.sticker_index = sticker_index_input and v.option_index = i
    group by i
  ) totals;
  select option_index into my_vote from public.story_poll_votes
    where story_id = story_id_input and sticker_index = sticker_index_input and user_id = auth.uid();
  return jsonb_build_object(
    'counts', counts,
    'total', coalesce((select sum(vote_count::integer) from jsonb_array_elements_text(counts) as c(vote_count)), 0),
    'myVote', my_vote
  );
end;
$$;

revoke all on function public.vote_story_poll(uuid, integer, integer) from public;
grant execute on function public.vote_story_poll(uuid, integer, integer) to authenticated;
revoke all on function public.story_poll_results(uuid, integer) from public;
grant execute on function public.story_poll_results(uuid, integer) to authenticated;

create or replace function public.request_follow(target_id_input uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  requester_id uuid := auth.uid();
  target_visibility text;
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if requester_id is null then raise insufficient_privilege using message = 'Sign in to follow people.'; end if;
  if target_id_input is null or target_id_input = requester_id then raise invalid_parameter_value using message = 'Choose another account.'; end if;
  select account_visibility into target_visibility from public.profiles where id = target_id_input;
  if target_visibility is null then raise foreign_key_violation using message = 'Account not found.'; end if;
  if target_visibility = 'public' then
    insert into public.follows (follower_id, following_id) values (requester_id, target_id_input)
      on conflict do nothing;
    return 'following';
  end if;
  insert into public.follow_requests (requester_id, target_id) values (requester_id, target_id_input)
    on conflict do nothing;
  return 'requested';
end;
$$;

create or replace function public.accept_follow_request(requester_id_input uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare target uuid := auth.uid();
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if target is null then raise insufficient_privilege using message = 'Sign in to approve requests.'; end if;
  if not exists (select 1 from public.follow_requests where requester_id = requester_id_input and target_id = target) then return false; end if;
  delete from public.follow_requests where requester_id = requester_id_input and target_id = target;
  insert into public.follows (follower_id, following_id) values (requester_id_input, target) on conflict do nothing;
  return true;
end;
$$;

create or replace function public.decline_follow_request(requester_id_input uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  delete from public.follow_requests where requester_id = requester_id_input and target_id = auth.uid();
  return found;
end;
$$;

create or replace function public.cancel_follow_request(target_id_input uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  delete from public.follow_requests where requester_id = auth.uid() and target_id = target_id_input;
  return found;
end;
$$;

revoke all on function public.request_follow(uuid), public.accept_follow_request(uuid), public.decline_follow_request(uuid), public.cancel_follow_request(uuid) from public;
grant execute on function public.request_follow(uuid), public.accept_follow_request(uuid), public.decline_follow_request(uuid), public.cancel_follow_request(uuid) to authenticated;

create or replace function public.clear_relationships_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.follow_requests
  where (requester_id = new.blocker_id and target_id = new.blocked_id)
     or (requester_id = new.blocked_id and target_id = new.blocker_id);
  return new;
end;
$$;

revoke all on function public.clear_relationships_on_block() from public, anon, authenticated;
drop trigger if exists clear_relationships_on_block on public.user_blocks;
create trigger clear_relationships_on_block
  after insert on public.user_blocks
  for each row execute function public.clear_relationships_on_block();

-- Notifications are written only by triggers so clients cannot forge actors or recipients.
create or replace function public.insert_event_notification(
  recipient_id uuid,
  actor_id uuid,
  event_type text,
  related_post_id uuid default null,
  related_chat_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_name text;
  actor_username text;
  notification_text text;
begin
  if recipient_id is null or actor_id is null or recipient_id = actor_id then
    return;
  end if;
  if not exists (select 1 from public.profiles where id = recipient_id) then
    return;
  end if;

  select p.name, p.username
    into actor_name, actor_username
    from public.profiles p
    where p.id = actor_id;

  actor_name := coalesce(nullif(actor_username, ''), actor_name, 'Someone');
  if left(actor_name, 1) <> '@' then
    actor_name := '@' || actor_name;
  end if;

  case event_type
    when 'like' then notification_text := format('%s liked your post.', actor_name);
    when 'comment' then notification_text := format('%s commented on your post.', actor_name);
    when 'follow' then notification_text := format('%s started following you.', actor_name);
    when 'message' then notification_text := format('%s sent you a message.', actor_name);
    else return;
  end case;

  insert into public.notifications (
    user_id, actor_id, type, content, post_id, chat_id, username
  ) values (
    recipient_id, actor_id, event_type, notification_text,
    related_post_id, related_chat_id, actor_username
  );
end;
$$;

revoke all on function public.insert_event_notification(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.notify_on_post_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recipient_id uuid;
begin
  select p.user_id into recipient_id from public.posts p where p.id = new.post_id;
  perform public.insert_event_notification(recipient_id, new.user_id, 'like', new.post_id);
  return new;
end;
$$;

revoke all on function public.notify_on_post_like() from public, anon, authenticated;

create or replace function public.notify_on_post_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recipient_id uuid;
begin
  select p.user_id into recipient_id from public.posts p where p.id = new.post_id;
  perform public.insert_event_notification(recipient_id, new.user_id, 'comment', new.post_id);
  return new;
end;
$$;

revoke all on function public.notify_on_post_comment() from public, anon, authenticated;

create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.insert_event_notification(new.following_id, new.follower_id, 'follow');
  return new;
end;
$$;

revoke all on function public.notify_on_follow() from public, anon, authenticated;

create or replace function public.notify_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recipient_id uuid;
begin
  for recipient_id in
    select unnest(c.participants) from public.chats c where c.id = new.chat_id
  loop
    perform public.insert_event_notification(recipient_id, new.sender_id, 'message', null, new.chat_id);
  end loop;
  return new;
end;
$$;

revoke all on function public.notify_on_message() from public, anon, authenticated;

drop trigger if exists "notify on post like" on public.post_likes;
create trigger "notify on post like"
  after insert on public.post_likes
  for each row execute function public.notify_on_post_like();

drop trigger if exists "notify on post comment" on public.post_comments;
create trigger "notify on post comment"
  after insert on public.post_comments
  for each row execute function public.notify_on_post_comment();

drop trigger if exists "notify on follow" on public.follows;
create trigger "notify on follow"
  after insert on public.follows
  for each row execute function public.notify_on_follow();

drop trigger if exists "notify on message" on public.messages;
create trigger "notify on message"
  after insert on public.messages
  for each row execute function public.notify_on_message();

-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.follows enable row level security;
alter table public.follow_requests enable row level security;
alter table public.user_blocks enable row level security;
alter table public.reports enable row level security;
alter table public.saved_posts enable row level security;
alter table public.saved_collections enable row level security;
alter table public.stories enable row level security;
alter table public.notes enable row level security;
alter table public.story_highlights enable row level security;
alter table public.story_poll_votes enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.chat_read_states enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles
  for select to authenticated using (auth.uid() = id or public.can_view_profile(id));

drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts
  for select to authenticated using (public.can_view_profile(user_id));

drop policy if exists "posts insert own" on public.posts;
-- Publish through /api/publish, which authenticates the author, runs server-side
-- moderation and writes with the server-only service role. Authenticated clients
-- intentionally have no direct insert policy.

drop policy if exists "posts update own" on public.posts;
create policy "posts update own" on public.posts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "posts delete own" on public.posts;
create policy "posts delete own" on public.posts
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "likes read" on public.post_likes;
create policy "likes read" on public.post_likes
  for select to authenticated using (
    exists (select 1 from public.posts p where p.id = post_id and public.can_view_profile(p.user_id))
  );

drop policy if exists "likes insert own" on public.post_likes;
create policy "likes insert own" on public.post_likes
  for insert to authenticated with check (
    auth.uid() = user_id and exists (select 1 from public.posts p where p.id = post_id and public.can_view_profile(p.user_id))
  );

drop policy if exists "likes delete own" on public.post_likes;
create policy "likes delete own" on public.post_likes
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "comments read" on public.post_comments;
create policy "comments read" on public.post_comments
  for select to authenticated using (
    exists (select 1 from public.posts p where p.id = post_id and public.can_view_profile(p.user_id))
  );

drop policy if exists "comments insert own" on public.post_comments;
create policy "comments insert own" on public.post_comments
  for insert to authenticated with check (
    auth.uid() = user_id and exists (select 1 from public.posts p where p.id = post_id and public.can_view_profile(p.user_id))
  );

drop policy if exists "comments delete own" on public.post_comments;
create policy "comments delete own" on public.post_comments
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "follows read" on public.follows;
create policy "follows read" on public.follows
  for select to authenticated using (true);

drop policy if exists "follows insert own" on public.follows;
create policy "follows insert own" on public.follows
  for insert to authenticated with check (
    auth.uid() = follower_id
    and exists (select 1 from public.profiles p where p.id = following_id and p.account_visibility = 'public')
  );

drop policy if exists "follows delete own" on public.follows;
create policy "follows delete own" on public.follows
  for delete to authenticated using (auth.uid() = follower_id);

drop policy if exists "follow requests read participant" on public.follow_requests;
create policy "follow requests read participant" on public.follow_requests
  for select to authenticated using (auth.uid() = requester_id or auth.uid() = target_id);

drop policy if exists "follow requests insert requester" on public.follow_requests;
create policy "follow requests insert requester" on public.follow_requests
  for insert to authenticated with check (auth.uid() = requester_id);

drop policy if exists "follow requests delete participant" on public.follow_requests;
create policy "follow requests delete participant" on public.follow_requests
  for delete to authenticated using (auth.uid() = requester_id or auth.uid() = target_id);

drop policy if exists "blocks read owner" on public.user_blocks;
create policy "blocks read owner" on public.user_blocks
  for select to authenticated using (auth.uid() = blocker_id);

drop policy if exists "blocks insert owner" on public.user_blocks;
create policy "blocks insert owner" on public.user_blocks
  for insert to authenticated with check (auth.uid() = blocker_id);

drop policy if exists "blocks delete owner" on public.user_blocks;
create policy "blocks delete owner" on public.user_blocks
  for delete to authenticated using (auth.uid() = blocker_id);

drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports
  for insert to authenticated with check (auth.uid() = reporter_id);

drop policy if exists "reports read own" on public.reports;
create policy "reports read own" on public.reports
  for select to authenticated using (auth.uid() = reporter_id);

drop policy if exists "saved posts own" on public.saved_posts;
create policy "saved posts own" on public.saved_posts
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "saved collections own" on public.saved_collections;
create policy "saved collections own" on public.saved_collections
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "stories read" on public.stories;
create policy "stories read" on public.stories
  for select to authenticated using (
    auth.uid() = user_id
    or exists (
      select 1 from public.story_highlights h
      where h.user_id = stories.user_id and stories.id = any(h.story_ids)
        and public.can_view_profile(h.user_id)
    )
    or (
      created_at > now() - interval '24 hours'
      and (
        (visibility = 'public' and public.can_view_profile(user_id))
        or (
          exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = stories.user_id)
          and exists (select 1 from public.follows f where f.following_id = auth.uid() and f.follower_id = stories.user_id)
        )
      )
    )
  );

drop policy if exists "story poll votes read owner or self" on public.story_poll_votes;
create policy "story poll votes read owner or self" on public.story_poll_votes
  for select to authenticated using (
    auth.uid() = user_id
    or exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid())
  );

revoke all on public.story_poll_votes from anon, authenticated;
grant select on public.story_poll_votes to authenticated;

drop policy if exists "story highlights read audience" on public.story_highlights;
create policy "story highlights read audience" on public.story_highlights
  for select to authenticated using (public.can_view_profile(user_id));

-- The highlight write policies verify ownership outside the Story read policy,
-- which also queries Highlights. This keeps those policies from recursing.
create or replace function public.owns_highlight_stories(selected_ids uuid[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.session_meets_mfa()) and not exists (
    select 1 from unnest(selected_ids) as selected(id)
    where not exists (
      select 1 from public.stories s
      where s.id = selected.id and s.user_id = (select auth.uid())
    )
  );
$$;

revoke all on function public.owns_highlight_stories(uuid[]) from public, anon;
grant execute on function public.owns_highlight_stories(uuid[]) to authenticated;

drop policy if exists "story highlights insert own" on public.story_highlights;
create policy "story highlights insert own" on public.story_highlights
  for insert to authenticated with check (
    (select auth.uid()) = user_id and public.owns_highlight_stories(story_ids)
  );

drop policy if exists "story highlights update own" on public.story_highlights;
create policy "story highlights update own" on public.story_highlights
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id and public.owns_highlight_stories(story_ids)
  );

drop policy if exists "story highlights delete own" on public.story_highlights;
create policy "story highlights delete own" on public.story_highlights
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "stories insert own" on public.stories;
-- Stories also publish through /api/publish after server-side moderation.
-- Authenticated clients intentionally have no direct insert policy.

drop policy if exists "stories delete own" on public.stories;
create policy "stories delete own" on public.stories
  for delete to authenticated using (auth.uid() = user_id);

create or replace function public.can_view_note(note_owner uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select (select public.session_meets_mfa()) and (
    auth.uid() = note_owner
    or (
      exists (
      select 1
      from public.follows viewer_follows
      join public.follows owner_follows
        on owner_follows.follower_id = note_owner and owner_follows.following_id = auth.uid()
      where viewer_follows.follower_id = auth.uid() and viewer_follows.following_id = note_owner
      ) and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = note_owner)
         or (b.blocker_id = note_owner and b.blocked_id = auth.uid())
      )
    )
  );
$$;
revoke all on function public.can_view_note(uuid) from public, anon;
grant execute on function public.can_view_note(uuid) to authenticated;

drop policy if exists "notes read mutual followers" on public.notes;
create policy "notes read mutual followers" on public.notes
  for select to authenticated using (expires_at > now() and public.can_view_note(user_id));
drop policy if exists "notes delete own" on public.notes;
create policy "notes delete own" on public.notes
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "chats read participant" on public.chats;
create policy "chats read participant" on public.chats
  for select to authenticated using (public.is_chat_participant(id));

drop policy if exists "chats insert participant" on public.chats;

drop policy if exists "chats update participant" on public.chats;
create policy "chats update participant" on public.chats
  for update to authenticated using (public.is_chat_participant(id))
  with check (public.is_chat_participant(id));

drop policy if exists "messages read participant" on public.messages;
create policy "messages read participant" on public.messages
  for select to authenticated using (public.is_chat_participant(chat_id));

drop policy if exists "messages insert own" on public.messages;
create policy "messages insert own" on public.messages
  for insert to authenticated
  with check (auth.uid() = sender_id and public.is_chat_participant(chat_id));

drop policy if exists "chat read states read participant" on public.chat_read_states;
create policy "chat read states read participant" on public.chat_read_states
  for select to authenticated using (public.is_chat_participant(chat_id));

drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "notifications insert any" on public.notifications;
drop policy if exists "notifications insert as actor" on public.notifications;

drop policy if exists "notifications delete own" on public.notifications;
create policy "notifications delete own" on public.notifications
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------- grants

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on
  public.posts,
  public.post_likes,
  public.post_comments,
  public.follows,
  public.follow_requests,
  public.user_blocks,
  public.reports,
  public.saved_posts,
  public.saved_collections,
  public.stories,
  public.story_highlights,
  public.messages
to authenticated;

grant select, delete on public.notifications to authenticated;
revoke insert, update on public.notifications from authenticated;

grant select, delete on public.notes to authenticated;
revoke insert, update on public.notes from public, anon, authenticated;
grant select, insert, update, delete on public.notes to service_role;

grant select on public.chats to authenticated;
revoke insert on public.chats from anon, authenticated;
revoke update on public.chats from authenticated;
grant update (updated_at) on public.chats to authenticated;
revoke all on public.chat_read_states from anon, authenticated;
grant select on public.chat_read_states to authenticated;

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
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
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
  select id into chat_id
  from public.chats
  where chat_type = 'direct' and participants @> pair and cardinality(participants) = 2
  order by created_at, id
  limit 1;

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
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  all_members uuid[];
  distinct_count integer;
  profile_count integer;
  chat_id uuid;
  normalized_title text := pg_catalog.btrim(coalesce(group_title, ''));
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if caller_id is null then
    raise insufficient_privilege using message = 'Sign in to create a group chat.';
  end if;
  if normalized_title = '' or pg_catalog.char_length(normalized_title) > 60 then
    raise invalid_parameter_value using message = 'Group names must be between 1 and 60 characters.';
  end if;
  if member_ids is null or pg_catalog.cardinality(member_ids) < 2 or pg_catalog.cardinality(member_ids) > 31
    or pg_catalog.array_position(member_ids, null::uuid) is not null then
    raise invalid_parameter_value using message = 'Choose between 2 and 31 other members.';
  end if;
  if caller_id = any(member_ids) then
    raise invalid_parameter_value using message = 'You are already included in the group.';
  end if;

  select count(distinct member_id)::integer into distinct_count
    from pg_catalog.unnest(member_ids) as selected(member_id);
  if distinct_count <> pg_catalog.cardinality(member_ids) then
    raise invalid_parameter_value using message = 'Choose each member only once.';
  end if;
  select count(*)::integer into profile_count
    from public.profiles where id = any(member_ids);
  if profile_count <> pg_catalog.cardinality(member_ids) then
    raise foreign_key_violation using message = 'One or more selected members no longer exist.';
  end if;

  select pg_catalog.array_agg(member_id order by member_id) into all_members
    from pg_catalog.unnest(member_ids || array[caller_id]) as selected(member_id);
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
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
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

  insert into public.chat_read_states (chat_id, user_id, last_read_at, last_delivered_at)
  values (target_chat_id, caller_id, safe_read_through, safe_read_through)
  on conflict (chat_id, user_id) do update
    set last_read_at = greatest(public.chat_read_states.last_read_at, excluded.last_read_at),
        last_delivered_at = greatest(public.chat_read_states.last_delivered_at, excluded.last_delivered_at),
        updated_at = now()
    where public.chat_read_states.last_read_at is null
       or public.chat_read_states.last_read_at < excluded.last_read_at;
end;
$$;

revoke all on function public.mark_chat_read(uuid, timestamptz) from public;
grant execute on function public.mark_chat_read(uuid, timestamptz) to authenticated;

create or replace function public.mark_chat_delivered(target_chat_id uuid, delivered_through timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  latest_incoming timestamptz;
  safe_delivered_through timestamptz;
begin
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
  if caller_id is null then
    raise insufficient_privilege using message = 'Sign in to update delivery status.';
  end if;
  if not public.is_chat_participant(target_chat_id) then
    raise insufficient_privilege using message = 'You are not a member of this chat.';
  end if;

  select max(m.created_at) into latest_incoming
  from public.messages m
  where m.chat_id = target_chat_id and m.sender_id <> caller_id;
  if latest_incoming is null or delivered_through is null then return; end if;
  safe_delivered_through := least(delivered_through, latest_incoming);

  insert into public.chat_read_states (chat_id, user_id, last_delivered_at)
  values (target_chat_id, caller_id, safe_delivered_through)
  on conflict (chat_id, user_id) do update
    set last_delivered_at = greatest(public.chat_read_states.last_delivered_at, excluded.last_delivered_at),
        updated_at = now()
    where public.chat_read_states.last_delivered_at is null
       or public.chat_read_states.last_delivered_at < excluded.last_delivered_at;
end;
$$;

revoke all on function public.mark_chat_delivered(uuid, timestamptz) from public;
grant execute on function public.mark_chat_delivered(uuid, timestamptz) to authenticated;

-- Preserve duplicate protection for privileged inserts; client roles use the RPC only.
create or replace function public.prevent_duplicate_direct_chat()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pair uuid[];
begin
  if auth.uid() = any (new.participants)
     and cardinality(new.participants) = 2
     and new.participants[1] <> new.participants[2] then
    pair := array[least(new.participants[1], new.participants[2]),
                  greatest(new.participants[1], new.participants[2])];
    perform pg_advisory_xact_lock(hashtextextended('direct-chat:' || pair::text, 0));
    if exists (
      select 1 from public.chats
      where participants @> pair and cardinality(participants) = 2
    ) then
      raise unique_violation using message = 'A direct chat already exists for these participants.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_duplicate_direct_chat() from public;
drop trigger if exists prevent_duplicate_direct_chat on public.chats;
create trigger prevent_duplicate_direct_chat
  before insert on public.chats
  for each row execute function public.prevent_duplicate_direct_chat();

grant insert, update, delete on public.profiles to authenticated;
revoke select on public.profiles from anon, authenticated;
grant select (id, name, username, bio, avatar_url, account_visibility, created_at, updated_at)
  on public.profiles to authenticated;

-- ---------------------------------------------------------------- realtime

do $$ begin
  alter publication supabase_realtime add table public.posts;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.post_likes;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.post_comments;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.follows;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.follow_requests;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.stories;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.notes;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.chats;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.chat_read_states;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- storage

insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 52428800)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects
  for select using (bucket_id = 'media');

drop policy if exists "media insert own folder" on storage.objects;
create policy "media insert own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] in ('posts', 'stories', 'avatars')
  );

drop policy if exists "media update own folder" on storage.objects;
create policy "media update own folder" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "media delete own folder" on storage.objects;
create policy "media delete own folder" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-media', 'story-media', false, 52428800, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'
])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "story media read audience" on storage.objects;
drop policy if exists "story media read owner" on storage.objects;
create policy "story media read audience" on storage.objects
  for select to authenticated using (
    bucket_id = 'story-media'
    and exists (
      select 1
      from public.stories s
      where s.file_url = 'story-media:' || storage.objects.name
    )
  );

drop policy if exists "story media upload owner" on storage.objects;
create policy "story media upload owner" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'story-media'
    and storage.foldername(name) = array[auth.uid()::text, 'stories']
  );

drop policy if exists "story media delete owner" on storage.objects;
create policy "story media delete owner" on storage.objects
  for delete to authenticated using (
    bucket_id = 'story-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-media', 'chat-media', false, 52428800)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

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
  select (select public.session_meets_mfa()) and exists (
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
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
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
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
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
  if not public.session_meets_mfa() then
    raise insufficient_privilege using message = 'Complete sign-in verification first.';
  end if;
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

-- Restrictive policies also cover direct database requests and Realtime reads.
do $$
declare
  app_table text;
begin
  foreach app_table in array array[
    'profiles', 'posts', 'post_likes', 'post_comments', 'follows', 'follow_requests',
    'user_blocks', 'reports', 'saved_posts', 'saved_collections', 'stories', 'notes',
    'story_highlights', 'story_poll_votes', 'chats', 'messages', 'chat_read_states',
    'notifications', 'broadcast_channels', 'broadcast_channel_members', 'broadcast_messages'
  ]
  loop
    execute format('drop policy if exists "require verified session" on public.%I', app_table);
    execute format(
      'create policy "require verified session" on public.%I as restrictive
        for all to authenticated using ((select public.session_meets_mfa()))
        with check ((select public.session_meets_mfa()))',
      app_table
    );
  end loop;
end;
$$;

drop policy if exists "require verified session for app media" on storage.objects;
create policy "require verified session for app media" on storage.objects as restrictive
  for all to authenticated
  using (bucket_id not in ('media', 'story-media', 'chat-media') or (select public.session_meets_mfa()))
  with check (bucket_id not in ('media', 'story-media', 'chat-media') or (select public.session_meets_mfa()));

-- Author edits for moderated message text.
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

-- Member-authorized forwarding and committed private attachment copies.
alter table public.messages add column if not exists forwarded boolean not null default false;

drop policy if exists "forwarded messages require the server" on public.messages;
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
drop policy if exists "read only sent forwarded attachments" on storage.objects;
create policy "read only sent forwarded attachments" on storage.objects
  as restrictive for select to authenticated using (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
    or public.can_read_forwarded_attachment(name)
  );

drop policy if exists "forwarded attachment inserts require the server" on storage.objects;
create policy "forwarded attachment inserts require the server" on storage.objects
  as restrictive for insert to authenticated with check (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  );

drop policy if exists "forwarded attachment updates require the server" on storage.objects;
create policy "forwarded attachment updates require the server" on storage.objects
  as restrictive for update to authenticated using (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  ) with check (
    bucket_id <> 'chat-media' or split_part(name, '/', 4) not like 'forwarded-%'
  );

drop policy if exists "forwarded attachment deletes require the server" on storage.objects;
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

-- Unsend and private chat attachment retirement.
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

-- Administrator and member operations for group chats.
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

-- Private group photos.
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

-- Account-scoped in-app notification preferences.
create table if not exists public.muted_notification_types (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in ('like', 'comment', 'follow', 'message')),
  primary key (user_id, event_type)
);

alter table public.muted_notification_types enable row level security;
revoke all on public.muted_notification_types from public, anon, authenticated;
grant select, insert, delete on public.muted_notification_types to authenticated;

create policy "manage own muted notifications" on public.muted_notification_types
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.session_meets_mfa()))
  with check (user_id = (select auth.uid()) and (select public.session_meets_mfa()));

create or replace function public.skip_muted_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.muted_notification_types p where p.user_id = new.user_id and p.event_type = new.type
  ) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.skip_muted_notification() from public, anon, authenticated;

create or replace trigger skip_muted_notification before insert on public.notifications
  for each row execute function public.skip_muted_notification();

-- Device opt-in and private Web Push delivery.
create extension if not exists pg_net with schema extensions;

create table if not exists public.web_push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth_key text not null
);
create index if not exists web_push_subscriptions_user_idx on public.web_push_subscriptions(user_id);

create table if not exists public.web_push_dispatch (
  id boolean primary key default true check (id),
  callback_url text not null
);

create table if not exists public.web_push_jobs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.notifications(id) on delete cascade,
  created_at timestamptz not null default now(),
  dispatch_after timestamptz not null default now(),
  lease_until timestamptz,
  attempts integer not null default 0
);

alter table public.web_push_subscriptions enable row level security;
alter table public.web_push_dispatch enable row level security;
alter table public.web_push_jobs enable row level security;
revoke all on public.web_push_subscriptions, public.web_push_dispatch, public.web_push_jobs from public, anon, authenticated;
grant select, insert, update, delete on public.web_push_subscriptions, public.web_push_jobs to service_role;

create or replace function public.save_web_push_subscription(actor uuid, target text, public_key text, secret text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('web-push:' || actor::text, 0));
  if not exists (select 1 from public.web_push_subscriptions s where s.endpoint = target and s.user_id = actor)
    and (select count(*) from public.web_push_subscriptions where user_id = actor) >= 10 then
    return false;
  end if;
  insert into public.web_push_subscriptions (endpoint, user_id, p256dh, auth_key)
    values (target, actor, public_key, secret)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth_key = excluded.auth_key
    where web_push_subscriptions.user_id = actor or web_push_subscriptions.auth_key = excluded.auth_key;
  return found;
end;
$$;
revoke all on function public.save_web_push_subscription(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.save_web_push_subscription(uuid, text, text, text) to service_role;

-- A random job ID is a short-lived capability. The callback never receives private alert data.
create or replace function public.claim_web_push_job(target uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  with claimed as (
    update public.web_push_jobs j
    set attempts = j.attempts + 1, dispatch_after = now() + interval '1 minute', lease_until = now() + interval '40 seconds'
    where j.id = target and j.attempts < 3 and j.created_at > now() - interval '10 minutes'
      and (j.lease_until is null or j.lease_until <= now())
    returning j.notification_id
  )
  select coalesce((
    select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth_key', s.auth_key))
    from public.notifications n join public.web_push_subscriptions s on s.user_id = n.user_id
    where n.id = c.notification_id and not exists (
      select 1 from public.muted_notification_types m where m.user_id = n.user_id and m.event_type = n.type
    )
  ), '[]'::jsonb) from claimed c;
$$;
revoke all on function public.claim_web_push_job(uuid) from public, anon, authenticated;
grant execute on function public.claim_web_push_job(uuid) to service_role;

create or replace function public.enqueue_web_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  destination text;
  job uuid;
begin
  select callback_url into destination from public.web_push_dispatch where id;
  if destination is null or not exists (select 1 from public.web_push_subscriptions s where s.user_id = new.user_id) then
    return new;
  end if;
  insert into public.web_push_jobs (notification_id, dispatch_after) values (new.id, now() + interval '1 minute') returning id into job;
  begin
    perform net.http_post(destination, jsonb_build_object('job', job), timeout_milliseconds := 12000);
  exception when others then
    -- Keep the queued job available for the retry worker.
    null;
  end;
  return new;
exception when others then
  -- Network queue failures must not roll back the original activity.
  return new;
end;
$$;
revoke all on function public.enqueue_web_push() from public, anon, authenticated;
create or replace trigger enqueue_web_push after insert on public.notifications
  for each row execute function public.enqueue_web_push();

create or replace function public.retry_web_push_jobs()
returns void language plpgsql security definer set search_path = '' as $$
declare
  destination text;
  job uuid;
begin
  delete from public.web_push_jobs where created_at <= now() - interval '10 minutes';
  select callback_url into destination from public.web_push_dispatch where id;
  if destination is null then return; end if;
  for job in select j.id from public.web_push_jobs j where j.attempts < 3 and j.dispatch_after <= now()
    and (j.lease_until is null or j.lease_until <= now())
    order by j.created_at limit 20 for update skip locked
  loop
    update public.web_push_jobs set dispatch_after = now() + interval '1 minute' where id = job;
    perform net.http_post(destination, jsonb_build_object('job', job), timeout_milliseconds := 12000);
  end loop;
end;
$$;
revoke all on function public.retry_web_push_jobs() from public, anon, authenticated;
