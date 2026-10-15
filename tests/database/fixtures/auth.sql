-- Test-only substitute for Supabase infrastructure. This is NOT a migration.
-- No JWT is validated here: the test explicitly chooses a database role and UID.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);

create function auth.uid()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- Emulate permissive API defaults so migration tests catch missing REVOKEs.
alter default privileges in schema public
grant all on tables to public, anon, authenticated;
