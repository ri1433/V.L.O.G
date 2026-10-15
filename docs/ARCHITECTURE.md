# Architecture

## Device-local demo extension

The public `/record` and `/library` routes implement a no-account demo without
calling Supabase or any AI service. Shared capture is still owned by `Recorder`.
IndexedDB v2 adds metadata and Blob stores, committing local library saves and
draft removal atomically. The verified account recorder remains separate from
the demo namespace. Motion supplies the landing page scroll effects with reduced
motion support. See [ADR 0006](adr/0006-device-local-demo-library.md).


Date: 2026-10-14. Status: Phase 1 account access and local recording.

## Implemented boundary

The Next.js App Router application supplies a public landing shell, informational
privacy page, account screens, protected pages, and HTTP boundaries. React renders accessible presentation,
TypeScript runs in strict mode, and Tailwind provides styling. Runtime
configuration is validated before backend use. The public shell can operate
without Supabase configuration; protected behavior fails closed when
configuration or authentication is absent.

`GET /api/health` is a liveness check, not proof of database, authentication,
storage, or deployment readiness. `GET /api/session` demonstrates server-verified
authentication. Account creation, verification, recovery, self-service password
updates, and local-session logout use same-origin JSON routes. Missing/invalid configuration
returns `503`; missing/invalid authentication returns `401`; a verified user
receives only their identifier. Responses are not cached.

Supabase is the initial PostgreSQL and authentication boundary. Versioned SQL
defines private owner-scoped profiles and curated prompts, with explicit grants
and row-level security. Tests exercise migration and authorization behavior
locally, with a separate real-provider integration suite. Neither establishes a
hosted production deployment. See
[database](DATABASE.md) and [security](SECURITY.md).

The data layer uses SQL migrations and typed Supabase access without an ORM.
For the initial schema, another query/migration layer would add coordination
without a demonstrated benefit. Revisit that choice through an ADR when concrete
query or worker requirements warrant it.

Account forms call server-only, same-origin endpoints. `APP_ORIGIN` controls CSRF
validation, callback origins and secure cookies. HTTP-only session cookies are
refreshed by `src/proxy.ts`; protected pages independently verify identity.
Email links use scoped PKCE and fixed destinations in the requesting browser.
Profile creation is idempotent and owner-scoped. See
[ADR 0004](adr/0004-server-only-account-sessions.md).

The protected `/account/record` route supplies a verified identity to the browser
feature in `src/features/recording/`. Native MediaRecorder captures after explicit
permission and start. A controller manages lifecycle/resources; IndexedDB commits
ordered chunks and metadata atomically. A per-account Web Lock prevents duplicate
tabs. Reload restores a pending draft; confirmed discard removes its local bytes.
Preview/download exist, while upload and the remote library remain future work.
Local partitioning is not encryption or server authorization. See
[recording](RECORDING.md) and [ADR 0005](adr/0005-local-recording-drafts.md).

## Boundaries for the next phase

```mermaid
flowchart LR
    Browser[Browser recording] -->|Verified session and upload request| Web[Next.js authorization]
    Web -->|Owner-scoped metadata| DB[(PostgreSQL)]
    Web -->|Temporary upload authorization| Browser
    Browser -->|Direct private upload| Storage[(Private object storage)]
    Web -->|Verify durable completion| Storage
    Web -->|Confirmed upload| Queue[Processing queue]
    Queue --> Worker[Retryable worker]
    Worker --> Storage
    Worker --> DB
```

This diagram is the **planned Phase 1 onward** boundary, not a set of deployed
services. No upload endpoint, storage bucket, worker, or processing queue exists
in this foundation. Original videos belong in private object storage; SQL holds
ownership, object references, lifecycle state, and metadata. Web servers authorize
direct uploads and verify completion rather than proxying whole videos.

A recording must distinguish local, uploading, uploaded, processing, ready, and
failed states. Preserve recoverable local data until durable confirmation where
possible. Completion checks must establish ownership and stored-object identity,
size, and supported media constraints; a client's success claim is insufficient.
Do not enqueue processing or display “Saved” prematurely.

## Background work and derived data

When transcription arrives, use a dedicated queue/worker boundary with explicit
attempt counts, processing versions, idempotency, and retryable failures.
Transcription, language-model, embedding, and storage providers should have
focused interfaces where used. Do not introduce unused providers now.

Original recordings remain authoritative. Transcripts and AI metadata maintain
source links and versions. Search always applies the same owner/delegation
constraints as playback. Cost controls should reuse valid results rather than
recompute unchanged content. See [AI memory](AI_MEMORY.md).

## Trust and lifecycle

The server derives user identity from verified authentication. Client-supplied
identity, roles, ownership, object keys, and access claims are untrusted. RLS adds
database enforcement; it does not replace validation at the HTTP boundary.

Export and deletion must eventually traverse SQL, object storage, transcripts,
thumbnails, vectors, summaries, and extracted claims. Design explicit ownership
and source relationships before creating those resources. Legacy access remains
a later reviewed capability; profile metadata must never implicitly grant access.

## Validation and deployment

The repository defines lint, strict type checks, unit and SQL-policy tests,
browser checks, and a production build. CI exercises these without real
credentials. Synthetic fixtures cannot validate hosted Auth or Storage behavior.
Production deployment, secure provider settings, live cross-user checks, account
recovery, and managed rate limits remain release prerequisites. Vercel is a
reasonable future web host; no deployment is claimed by this repository.
