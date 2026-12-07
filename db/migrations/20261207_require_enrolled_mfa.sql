begin;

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

-- Wrap the installed definitions so hosted policy fixes stay in place.
-- Only these known authenticated definer RPCs are changed. The transaction
-- fails if any routine is missing or has an unexpected type or language.
do $migration$
declare
  item record;
  routine record;
  routine_oid oid;
  definition text;
  old_body text;
  inner_body text;
  guarded_body text;
begin
  for item in select * from (values
    ('reserve_username(text)', 'action'),
    ('get_my_profile()', 'rows'),
    ('is_chat_participant(uuid)', 'boolean'),
    ('can_view_profile(uuid)', 'boolean'),
    ('can_view_story(uuid)', 'boolean'),
    ('vote_story_poll(uuid,integer,integer)', 'action'),
    ('story_poll_results(uuid,integer)', 'action'),
    ('request_follow(uuid)', 'action'),
    ('accept_follow_request(uuid)', 'action'),
    ('decline_follow_request(uuid)', 'action'),
    ('cancel_follow_request(uuid)', 'action'),
    ('can_view_note(uuid)', 'boolean'),
    ('get_or_create_direct_chat(uuid)', 'action'),
    ('create_group_chat(text,uuid[])', 'action'),
    ('mark_chat_read(uuid,timestamptz)', 'action'),
    ('mark_chat_delivered(uuid,timestamptz)', 'action'),
    ('is_broadcast_member(uuid)', 'boolean'),
    ('create_broadcast_channel(text,text)', 'action'),
    ('join_broadcast_channel(uuid)', 'action'),
    ('leave_broadcast_channel(uuid)', 'action')
  ) as target(signature, kind)
  loop
    routine_oid := to_regprocedure('public.' || item.signature);
    select p.prosrc, p.prosecdef, p.proretset, p.prorettype, l.lanname
      into routine
      from pg_proc p join pg_language l on l.oid = p.prolang
      where p.oid = routine_oid;
    if not found or not routine.prosecdef
      or (item.kind = 'action' and routine.lanname <> 'plpgsql')
      or (item.kind <> 'action' and routine.lanname <> 'sql')
      or (item.kind = 'boolean' and (routine.proretset or routine.prorettype <> 'boolean'::regtype))
      or (item.kind = 'rows' and (not routine.proretset or routine.prorettype <> 'public.profiles'::regtype))
    then
      raise exception 'Unexpected definition for public.%', item.signature;
    end if;

    old_body := routine.prosrc;
    if position('public.session_meets_mfa()' in old_body) > 0 then
      continue;
    end if;
    definition := pg_get_functiondef(routine_oid);

    if item.kind = 'action' then
      -- A nested block preserves the original declarations, returns and handlers.
      inner_body := rtrim(old_body, E' \t\r\n');
      if right(inner_body, 1) <> ';' then
        inner_body := inner_body || ';';
      end if;
      guarded_body := E'\nbegin\n'
        || E'  if not public.session_meets_mfa() then\n'
        || E'    raise insufficient_privilege using message = ''Complete sign-in verification first.'';\n'
        || E'  end if;\n'
        || inner_body || E'\nend;\n';
    else
      inner_body := regexp_replace(trim(old_body, E' \t\r\n'), ';[[:space:]]*$', '');
      if inner_body !~* '^select[[:space:](]' then
        raise exception 'Expected a SELECT body for public.%', item.signature;
      end if;
      if item.kind = 'boolean' then
        guarded_body := E'\n  select case when public.session_meets_mfa() then (\n'
          || inner_body || E'\n  ) else false end;\n';
      else
        guarded_body := E'\n  select result.* from (\n'
          || inner_body || E'\n  ) as result where (select public.session_meets_mfa());\n';
      end if;
    end if;

    if position(old_body in definition) = 0 then
      raise exception 'Could not preserve the body of public.%', item.signature;
    end if;
    execute replace(definition, old_body, guarded_body);
  end loop;
end;
$migration$;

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

notify pgrst, 'reload schema';

commit;
