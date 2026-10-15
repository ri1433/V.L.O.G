# ADR 0001: PostgreSQL and Supabase for the foundation

- Date: 2026-10-08
- Status: Accepted

## Context

VLOG is starting from an empty repository and will preserve highly private
personal stories. The first coherent task is a runnable, maintainable Phase 0
foundation. Future recording metadata, ownership, prompt history, provenance,
and deletion require relational constraints and controlled migrations. Building
custom authentication would add unnecessary security work at this stage.

## Decision

Use PostgreSQL managed through Supabase, with Supabase Auth owning account
identity. Version SQL schema, constraints, grants, policies, and triggers under
`supabase/migrations`. Start with minimal owner-only profiles and authenticated
read-only curated prompts. Use the typed Supabase client for application queries;
do not add a separate ORM and migration engine without a demonstrated need.

Enforce authorization with verified server sessions and database row-level
security together. Grant API roles only required table and column operations.
Keep privileged service credentials out of normal user request paths. Keep local
curated prompt seeds separate from user data. No production database is modified
by application builds or tests.

Execute the real migration SQL in PGlite for fast PostgreSQL policy regression
tests. Explicitly label the minimal Auth fixture as a test substitute and require
real Supabase integration validation before collecting private stories.

## Alternatives considered

- Plain PostgreSQL plus a separate identity provider: viable but requires more
  integration and operational setup for an empty repository.
- Prisma or Drizzle: useful for some domain workloads, but initially adds another
  schema/migration surface around Supabase Auth and PostgreSQL RLS without
  resolving a current application requirement.
- SQLite or an in-memory data store: convenient for a prototype but does not
  exercise the PostgreSQL authorization semantics required by the intended
  deployment.

## Consequences

Database rules remain reviewable as SQL and independent of UI trust. A Supabase
project is required for real authentication and database API behavior; the shell
and SQL policy tests can run without one. Application query types must track
migrations, and live integration testing remains essential.

Supabase Auth and its request identity mechanism are an intentional initial
dependency. Keep that dependency behind server authentication/database boundaries
so a future provider migration has an explicit boundary. Large recordings will
live in private object storage rather than SQL; that schema and storage policy
work belongs to the recording phase. Account-wide export and deletion require
future coordination across metadata and stored/derived objects.
