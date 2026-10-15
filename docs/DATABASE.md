# Database foundation

VLOG uses Supabase-managed PostgreSQL, Supabase Auth identities, and versioned
SQL migrations. The typed Supabase client is the initial database interface; no
second ORM or migration system is introduced. See
[ADR 0001](adr/0001-use-supabase-postgresql.md).

## Implemented schema

| Table | Purpose | Client access |
| --- | --- | --- |
| `public.profiles` | Minimal private profile linked to `auth.users.id` by `user_id` | Authenticated owner can select, insert, edit `display_name`, and delete their own row |
| `public.prompts` | Curated storytelling questions with category, stable slug, display order, active state, and timestamps | Authenticated users can read active prompts; clients cannot create, update, or delete prompts |

Every table has UUID identity, `created_at`, and `updated_at`. PostgreSQL sets
timestamps and updates `updated_at` with a trigger. API roles cannot modify
profile ownership or timestamps. Display names may be absent; supplied names
must be 1–80 characters without surrounding spaces or control characters.
Prompt slugs, categories, text length, and display order have database constraints.

The profile deliberately contains only the identity link and optional display
name in Phase 0. Date of birth, timezone, preferences, privacy settings, and
legacy settings need separately reviewed migrations when their features exist.
Signup does not create a profile before email verification. Verified sign-in
and callback handlers derive `user_id` from the provider and upsert with
`ignoreDuplicates`, preserving existing profile fields. Profile deletion does **not** delete the Auth account. Deleting an
Auth account cascades to this minimal profile; complete archive erasure is a
future cross-system workflow, not implemented by this foreign key.

No recordings, storage objects, transcripts, processing jobs, or AI memory tables
are created. No public buckets or client-readable private content are seeded.
Prompt history and daily selection are deferred to the prompt feature phase.

## Authorization boundaries

All application tables enable and force row-level security. Profile policies use
`auth.uid()` for both visibility and writes. An authenticated database role with
no subject sees no profiles or prompts. The migration revokes pre-existing broad
table privileges from `PUBLIC`, `anon`, and `authenticated`, then grants only
the required operations. Column grants additionally prevent identity changes and
client-authored timestamps. Anonymous users cannot read either table.

There is no policy or mutation grant for client prompt curation. Future curation
must use a trusted administrative workflow. Supabase service roles and PostgreSQL
superusers can bypass RLS and must never be exposed to clients or used for normal
user requests. Application handlers must still verify a session server-side and
validate external input; RLS is an additional boundary.

## Migration and seed files

- `supabase/migrations/20261008000000_foundation.sql` creates the schema,
  constraints, timestamp triggers, grants, and policies.
- `supabase/seed.sql` contains six curated questions only, separate from user
  data. Repeating it does not duplicate slugs or overwrite edited questions.
- `supabase/config.toml` defines an optional local Supabase stack using
  PostgreSQL 17. Storage is disabled until private recording storage is built.
  Email confirmations are enabled for later Auth integration work.

Migrations run once in filename order under the Supabase migration ledger. Their
DDL is intentionally not made repeatedly executable with `IF NOT EXISTS`, which
can hide schema drift. To reproduce the schema, replay the migration history in
a clean database. Never edit an already deployed migration or manually modify
production schema. Create a new forward migration for every change, including
grants and policies. Review destructive changes and data backfills separately.

## Local account backend

The public shell and unit SQL tests do not require a running backend. Real
account development requires Docker and the guarded helper:

```sh
node scripts/local-backend.mjs start
node scripts/local-backend.mjs status
node scripts/local-backend.mjs migrate
node scripts/local-backend.mjs stop
```

The helper uses pinned CLI/images, writable tool paths, enabled health checks,
and private CLI logs. It applies pending local migrations without reset and
safely configures ignored `.env.local`; it preserves unrelated settings and local
Docker volumes. It never links or deploys a hosted project. Restart Next.js after
configuration changes. Email is captured locally. See [local backend](LOCAL_BACKEND.md).

The minimal local Auth/PostgreSQL/PostgREST stack has been started and tested.
Hosted schema deployment remains a separately reviewed operation. Do not apply
test Auth fixtures or real private stories to this development stack. Routine
startup must never reset a developer's data.

## Automated policy validation and limits

```sh
npm test -- tests/database/policies.test.ts
```

The tests execute the actual ordered migration files and seed inside PGlite,
which runs PostgreSQL in-process. They switch into PostgreSQL `anon` and
`authenticated` roles and verify owner CRUD, cross-user read/update/delete denial,
forged ownership insertion, absent-subject handling, column permissions, input
constraints, Auth foreign-key lifecycle, active prompt visibility, immutable
client curation, and repeatable seed behavior. The fixture starts with permissive
table defaults to ensure the migration removes inherited API privileges.

`tests/database/fixtures/auth.sql` is **test infrastructure only**. It creates
minimal `auth.users`, roles, and an `auth.uid()` function backed by a test-set
PostgreSQL setting. It does not verify JWTs, implement Supabase Auth, issue
sessions, or reproduce all production grants. Never apply this fixture to a
Supabase project. Migration tests do not substitute for real Supabase Auth,
PostgREST, cookie/session, email, or storage integration tests. Before accepting
private stories, test those boundaries against a configured local or staging
Supabase instance with separate users and unauthenticated clients.

`src/lib/db/database.types.ts` contains schema-aligned API types reviewed
against the migration and exercised by real table queries. These are handwritten,
not claimed as CLI-generated output. Generate types from the deployed schema as
the data layer expands. After schema changes, update the types, add policy tests,
run lint/typecheck/tests/build, and document the migration. Preserve snake_case
PostgreSQL column names with explicit mappings at application boundaries.
