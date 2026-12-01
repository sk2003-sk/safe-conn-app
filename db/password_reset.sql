-- Password Reset Tokens Table for Safe Conn
-- This table stores secure tokens for password reset functionality

-- Create the password reset tokens table
create table if not exists public.password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  token text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Create index for faster token lookups
create index if not exists password_reset_tokens_token_idx
  on public.password_reset_tokens (token);

create index if not exists password_reset_tokens_user_idx
  on public.password_reset_tokens (user_id);

create index if not exists password_reset_tokens_expires_idx
  on public.password_reset_tokens (expires_at);

-- Enable row level security
alter table public.password_reset_tokens enable row level security;

-- Policy: Users can only see their own tokens
create policy "users can view own tokens" on public.password_reset_tokens
  for select to authenticated using (auth.uid() = user_id);

-- Policy: Service role can insert tokens (for the API route)
create policy "service role can insert" on public.password_reset_tokens
  for insert to anon with check (true);

-- Policy: Service role can update tokens (for marking as used)
create policy "service role can update" on public.password_reset_tokens
  for update to anon with check (true);

-- Grant permissions
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.password_reset_tokens to anon, authenticated;

-- Function to clean up expired tokens (optional - can be run periodically)
create or replace function public.cleanup_expired_tokens()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.password_reset_tokens
  where expires_at < now()
    or (used_at is not null and used_at < now() - interval '1 hour');
$$;

-- Grant execute on cleanup function
revoke all on function public.cleanup_expired_tokens() from public;
grant execute on function public.cleanup_expired_tokens() to authenticated;
