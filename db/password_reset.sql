-- Custom Password Reset System for Safe Conn
-- This creates a table to store password reset tokens
-- Run this in Supabase SQL Editor

create table if not exists public.password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour'),
  used boolean not null default false
);

-- Index for faster lookups
create index if not exists password_reset_tokens_token_idx
  on public.password_reset_tokens(token);

create index if not exists password_reset_tokens_email_idx
  on public.password_reset_tokens(email);

-- Enable RLS
alter table public.password_reset_tokens enable row level security;

-- Policy: Anyone can insert (for creating reset requests)
create policy "password_reset_tokens insert"
  on public.password_reset_tokens
  for insert to anon, authenticated
  with check (true);

-- Policy: Anyone can read by token (for validating reset links)
create policy "password_reset_tokens read by token"
  on public.password_reset_tokens
  for select to anon, authenticated
  using (true);

-- Policy: Anyone can update (to mark as used)
create policy "password_reset_tokens update"
  on public.password_reset_tokens
  for update to anon, authenticated
  using (true);

-- Function to clean up expired tokens (run this periodically)
create or replace function public.cleanup_expired_reset_tokens()
returns void
language sql
as $$
  delete from public.password_reset_tokens
  where expires_at < now()
    or used = true;
$$;

-- Grant permissions
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.password_reset_tokens to anon, authenticated;
grant execute on function public.cleanup_expired_reset_tokens() to authenticated;
