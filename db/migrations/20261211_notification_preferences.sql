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
