create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  text varchar(60) not null check (char_length(btrim(text)) between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (expires_at <= created_at + interval '24 hours')
);
create index if not exists notes_expiration_idx on public.notes (expires_at);

alter table public.notes enable row level security;

create or replace function public.can_view_note(note_owner uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select auth.uid() = note_owner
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

grant select, delete on public.notes to authenticated;
revoke insert, update on public.notes from public, anon, authenticated;
grant select, insert, update, delete on public.notes to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notes'
  ) then
    alter publication supabase_realtime add table public.notes;
  end if;
end
$$;
