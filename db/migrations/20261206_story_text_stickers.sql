-- Add moderation-checked text stickers to new and existing Stories.
alter table public.stories
  add column if not exists stickers jsonb not null default '[]'::jsonb;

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
