# VLOG Agent Instructions

## Demo branch scope — 2026-10-14

The user explicitly requested a no-onboarding local demo before hosted upload.
Public navigation uses `/record` and `/library`; keep the account API and protected
account recorder boundaries intact. The demo ID is a browser namespace only.
IndexedDB schema v2 adds an atomic local library; preserve older drafts on upgrade.
“Saved to your library on this device” describes a committed local transaction,
never cloud durability. This demo is an intentional exception to the roadmap's
upload-before-library order. Read ADR 0006 before changing demo persistence.


## Demo dialogue search

Read ADR 0007 before changing browser transcription or retrieval. The demo
includes on-device speech recognition ahead of cloud upload. Retain v1 and v2
data during the v3 upgrade. Keep media and transcripts out of network requests
and logs. Preserve atomic deletion and the source check before saving dialogue.

## Mission

VLOG means **Virtual Library Overlapping Generations**. Help people preserve
their stories, voice, memories, and personality for future generations. The
original recording is the authoritative artifact; derived AI metadata is not a
replacement. Favor safety, reliability, and simplicity over novelty.

## Start every task

1. Read `README.md`, this file, `docs/CURRENT_STATE.md`, and relevant documents
   and ADRs before editing. Inspect the existing implementation and Git status.
2. Establish the current phase, incomplete behavior, and highest-priority
   coherent task. Run available relevant checks before replacing existing code.
3. Search for existing utilities and conventions. Check current package versions
   and compatibility before adding dependencies.
4. Use the existing checkout. Each cloud task already runs in an isolated
   environment; do not create a Git worktree unless the user explicitly asks.

## Architecture and stack

Current foundation: Next.js App Router, React, strict TypeScript, Tailwind CSS,
Supabase PostgreSQL/Auth boundaries, SQL migrations, Vitest, and Playwright.
Use the Node/npm pins and lockfile. There is no ORM initially: typed Supabase
access and SQL are sufficient for the current schema. Add a new abstraction
only when a concrete boundary or requirement justifies it, with an ADR for
significant changes.

The public shell runs without backend configuration. Protected behavior must
fail closed. Account screens, server-only session handling and local browser
recording/recovery are implemented; remote storage and server-side AI remain future work. See current state for
the distinction between local validation and a hosted release.

| Location | Responsibility |
| --- | --- |
| `src/app/` | Routes, layouts, HTTP boundaries |
| `src/components/` | Reusable accessible presentation |
| `src/features/recording/` | Browser capture lifecycle, local drafts, review/download |
| `src/lib/` | Configuration, authentication, validation, and shared boundaries |
| `supabase/` | Versioned SQL migrations and curated development prompt data |
| `tests/` | Behavior, authorization, SQL policy, and browser checks |
| `docs/` | Current state, architecture, security, roadmap, and ADRs |

Introduce feature directories and worker modules when their implementation
exists. Avoid empty framework scaffolding for the whole roadmap.

## Coding and product conventions

- Make the smallest coherent change. Preserve unrelated work, established
  patterns, and compatibility; document intentional migrations.
- Use strong TypeScript types and runtime validation for every external input,
  including provider/model responses. Handle failures explicitly.
- Keep files focused and reuse existing helpers. Avoid broad rewrites and
  speculative dependencies.
- Use black, white, grayscale, and recording red. Keep screens calm and simple,
  with large targets, high contrast, keyboard access, visible focus, clear labels,
  and screen-reader support. Never convey state by color alone. Support captions
  when media playback ships.
- Use ordinary product language such as “Saving your story.” Do not expose
  infrastructure or AI terminology in consumer flows.
- Avoid public feeds, follower counts, strangers' comments, manipulative streaks,
  excessive animation, and forced metadata forms.

## Security and privacy requirements

- Assume hostile clients. Derive identity from verified server authentication;
  never trust a submitted `userId`, role, object key, or legacy-access claim.
- Enforce ownership at each server boundary and with row-level security. Validate
  identifiers and payloads before use. Never make authorization depend only on UI.
- Keep content private by default. Use private object storage and short-lived
  authorized upload/download access; never store large media blobs in SQL.
- Never expose service credentials to browsers or commit secrets. Use environment
  configuration and maintain `.env.example` with placeholders only.
- Never log passwords, tokens, private videos, full transcripts, or entire
  archive prompts. Prefer structured request/job IDs, stage, duration, failure
  category, retry count, and safe provider status codes.
- Rate-limit sensitive endpoints when implementing them. Complete email
  verification, recovery, and session handling before calling authentication done.
- Export and erasure must cover original media, SQL metadata, derived files,
  transcripts, embeddings, extracted facts, and retained copies. Document any
  retention exception. Do not claim account deletion is complete prematurely.
- Do not use private archive content for model training without explicit consent.
- Legacy access requires explicit consent, scoped permissions, auditability, and
  security review. Never implement automatic death detection or automatic release.

## Recording and processing rules

Distinguish local recording, uploading, uploaded, processing, ready, and failure.
Retain recoverable local content until durable upload confirmation where feasible;
handle permission denial, interruption, retries, duplicate submissions, and
unsaved navigation. Never show “Saved” before the server verifies durable storage.
Prefer authorized direct uploads over proxying large media through web servers.

Background jobs must be idempotent, retryable, observable, and explicit about
failure. Track processing/provider versions and reuse valid results to control
cost. Do not move to AI work before reliable recording and retrieval exist.

## Database migrations

- Every schema change needs a versioned migration. Never manually mutate
  production schema or rewrite a migration that might have been deployed.
- Use forward migrations and document compatibility, backfill, and rollout needs.
- Use UUIDs, timestamps, ownership constraints, and appropriate deletion semantics.
- Enable and test row policies and least-privilege grants for protected tables.
- Keep curated prompt seeds separate from user content. Never seed real private
  stories or apply development fixtures to a hosted environment.
- Run migration/policy tests; hosted authentication and storage require separate
  integration validation. The local auth fixture is not production auth.

## AI architecture rules

Read `docs/AI_MEMORY.md` before implementing AI. Provider interfaces for
transcription, embeddings, and language models should isolate vendors when those
features ship; none is implemented today. Validate structured model output before
persisting it. Every derived memory must retain source recording, transcript
span/timestamp, and extraction version; record uncertainty when useful.

Preserve contradictory source claims. Human corrections override model
assumptions without erasing historical evidence. Keep original recordings,
transcripts, summaries, entities, episodic memories, profile summaries, and
retrieval distinct. Retrieve relevant evidence rather than sending whole archives.
Future conversational features must identify themselves as archive synthesis,
cite sources, and never impersonate a deceased person or send autonomous messages
pretending to be that person.

## How to add and finish a feature

1. Define behavior, failure states, ownership checks, data/configuration changes,
   and a completion gate within the current phase.
2. Implement a focused vertical slice with runtime validation and appropriate
   migrations. Preserve prior behavior and user changes.
3. Add meaningful behavior tests. Prioritize cross-user access denial, mutation
   denial, signed-access authorization, recording durability, and scoped legacy
   access as those capabilities are introduced. For AI, test schemas, provenance,
   malformed output, retries, and failure handling rather than exact prose.
4. Run `npm run lint`, `npm run typecheck`, relevant tests, and `npm run build`.
   Run browser tests when UI or route behavior changes. Do not deploy known
   failing builds. Never claim an unavailable check passed.
5. Update relevant documentation, `docs/CURRENT_STATE.md`, and `CHANGELOG.md` for
   meaningful work. Update this file for material architecture changes. Add an ADR
   with date, status, context, decision, alternatives, and consequences as needed.
6. Handoff: describe what changed, why, files affected, migrations, environment
   requirements, validation evidence, limitations, and the next task. Do not leave
   the repository knowingly broken or call UI alone a finished feature.

## GitHub delivery

The user has authorized committing and pushing coherent, validated changes to
`ri1433/V.L.O.G`. Push completed work after the required checks; use a normal
fast-forward update, preserve remote work, and never force-push. Report the
actual branch/commit and any rejected operation. Never commit `.env.local`,
local service logs, credentials, captured email, or test artifacts.

## Current priorities and known debt

The Phase 0 foundation, Phase 1 account access and local recording/recovery are
implemented. The recorder is a test-content preview with no upload. Never describe
browser storage as an archive or encrypted account isolation. Read
`docs/RECORDING.md` and ADR 0005 before changing its lifecycle or persistence.
Next complete private upload with server-confirmed durability, library/playback
and deletion. A configured hosted Supabase
project and a reviewed deployment remain
necessary before accepting private content. See `docs/CURRENT_STATE.md` for the
current evidence, the development lint dependency advisory, and next five tasks;
`docs/ROADMAP.md` governs feature order.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
