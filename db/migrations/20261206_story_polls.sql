-- Story poll votes are private, audience-scoped, and writable only through RPC.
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

alter table public.story_poll_votes enable row level security;
drop policy if exists "story poll votes read owner or self" on public.story_poll_votes;
create policy "story poll votes read owner or self" on public.story_poll_votes
  for select to authenticated using (
    auth.uid() = user_id
    or exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid())
  );
revoke all on public.story_poll_votes from anon, authenticated;
grant select on public.story_poll_votes to authenticated;

create or replace function public.can_view_story(story_id_input uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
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
