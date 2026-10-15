-- Phase 0: profiles and curated prompts. Supabase owns auth.users and auth.uid().
-- Applied once by the Supabase migration ledger; do not rerun manually.

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.statement_timestamp();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_valid check (
    display_name is null or (
      char_length(display_name) between 1 and 80
      and display_name = btrim(display_name)
      and display_name !~ '[[:cntrl:]]'
    )
  )
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Supabase projects may grant API roles broad default privileges. Replace those
-- privileges on these tables explicitly; RLS remains a separate boundary.
revoke all on table public.profiles from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select, delete on table public.profiles to authenticated;
grant insert (user_id, display_name) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
for select to authenticated
using ((select auth.uid()) = user_id);

create policy profiles_insert_own on public.profiles
for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy profiles_update_own on public.profiles
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy profiles_delete_own on public.profiles
for delete to authenticated
using ((select auth.uid()) = user_id);

create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null,
  prompt_text text not null,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prompts_slug_valid check (
    char_length(slug) between 1 and 100
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint prompts_category_valid check (
    char_length(category) between 1 and 64
    and category = btrim(category)
    and category !~ '[[:cntrl:]]'
  ),
  constraint prompts_text_valid check (
    char_length(prompt_text) between 1 and 1000
    and prompt_text = btrim(prompt_text)
    and prompt_text !~ '[[:cntrl:]]'
  ),
  constraint prompts_display_order_valid check (display_order >= 0)
);

create trigger prompts_set_updated_at
before update on public.prompts
for each row execute function public.set_updated_at();

alter table public.prompts enable row level security;
alter table public.prompts force row level security;

revoke all on table public.prompts from public, anon, authenticated;
grant select on table public.prompts to authenticated;

create policy prompts_read_active on public.prompts
for select to authenticated
using (is_active and (select auth.uid()) is not null);

comment on table public.profiles is
  'Minimal private profile. Deleting this row does not delete the Auth account.';
comment on table public.prompts is
  'Curated prompts; only trusted administration may mutate this table.';
