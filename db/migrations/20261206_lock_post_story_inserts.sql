-- Published posts and Stories must pass through the authenticated /api/publish
-- endpoint, which verifies ownership and moderation before using service_role.
-- Keep reads and other table operations unchanged.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('posts', 'stories')
      and cmd in ('INSERT', 'ALL')
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end
$$;

revoke insert on table public.posts, public.stories from public, anon, authenticated;
grant insert on table public.posts, public.stories to service_role;

do $$
begin
  if has_table_privilege('anon', 'public.posts', 'INSERT')
    or has_table_privilege('anon', 'public.stories', 'INSERT')
    or has_table_privilege('authenticated', 'public.posts', 'INSERT')
    or has_table_privilege('authenticated', 'public.stories', 'INSERT') then
    raise exception 'Direct post and Story inserts remain available to client roles';
  end if;

  if not has_table_privilege('service_role', 'public.posts', 'INSERT')
    or not has_table_privilege('service_role', 'public.stories', 'INSERT') then
    raise exception 'The server publishing role must retain post and Story insert access';
  end if;
end
$$;
