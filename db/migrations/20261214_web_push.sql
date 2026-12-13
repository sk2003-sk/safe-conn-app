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
