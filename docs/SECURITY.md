# Security boundaries

VLOG is intended to hold private autobiographical video and derived text. This
Phase 1 development preview records only in the current browser; it does not
upload, transcribe, search, or process stories remotely. Use test content.
Synthetic integration accounts exist only in the local backend; there are no
fallback authenticated users or private story fixtures.

## Current threat model

The relevant actors are an unauthenticated visitor, an authenticated account trying
to access another account's data, malicious client code, and a misconfigured
deployment. Browser requests, cookies, user metadata, claimed user IDs, and request
bodies are untrusted. Authentication-provider responses are verified server-side;
database row-level policies separately enforce ownership. Neither TypeScript types
nor UI visibility grant access. A compromised provider, hosting platform, or
administrator credential remains outside this foundation's protection boundary.

## Implemented authentication boundary

- `GET /api/session` creates a server Supabase client from request cookies and calls
  `auth.getUser()`. It never authorizes from `getSession()`, a supplied user ID, or
  user-editable metadata. Success returns only `{ "user": { "id": "…" } }`.
- Missing, partial, or malformed backend configuration returns a generic `503`.
  Invalid, missing, or expired credentials return `401`. Provider/network failures
  fail closed; unexpected endpoint errors use a generic `500`. Every session
  response is private and explicitly forbids caching.
- `GET /api/health` reports process liveness only. Its `200` does not establish
  authentication, database, storage, or production readiness.
- Account creation, sign-in, recovery, self-service password updates and logout
  use JSON POST endpoints with exact `APP_ORIGIN` checks, cross-site Fetch Metadata
  rejection, strict schemas and an actual streamed 8 KiB limit. Host/forwarded
  headers cannot choose callback destinations. No CORS grants are provided.
- New passwords use a shared 12-Unicode-character minimum and 72-UTF-8-byte maximum
  matching GoTrue's bcrypt ceiling, without trimming or normalization.
- Email verification/recovery uses PKCE with fixed destinations and an optional
  validated opaque `sb_flow_id`. Provider-verified email is required for account
  access. Profile upserts derive identity from the verified session and preserve
  existing fields. Client IDs, roles and redirect destinations are rejected.
- Session/PKCE cookies are HTTP-only, SameSite=Lax and Secure on HTTPS. Browser
  JavaScript receives no raw tokens. Proxy refreshes request/response cookies;
  protected pages independently verify identity. Unsupported cookie writes during
  read-only rendering fail closed. Responses cannot be cached.
- Password changes target only the verified session's user. Normal verified
  sessions may change their own password; this does not claim recent email
  recovery or current-password reauthentication. Logout clears browser cookies and
  revokes its refresh session; access JWTs still follow provider expiry.
- Public signup/recovery responses conceal account existence and per-address
  resend throttles. Shared provider throttles retain safe 429 failures. A
  60-second browser recovery cooldown protects a pending link from an upstream
  retry issue; it grants no authorization and is not an abuse limiter. See
  [ADR 0004](adr/0004-server-only-account-sessions.md).

## Configuration and logging

Use `.env.example` as a list of names; put actual local values in ignored
`.env.local` or secure hosting configuration. `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are public browser configuration, never
secret storage. Both may be absent for the landing page. Remote service origins
must use HTTPS; HTTP is accepted only for loopback development. Configuration
accepts modern `sb_publishable_…` keys and rejects secret/service-role and legacy
JWT keys. A publishable key identifies a project; authentication and RLS provide
authorization. No service-role key is needed for application runtime.

`APP_ORIGIN` controls account request origins, callback URLs and cookie transport
policy. HTTPS is required remotely; HTTP is supported only on loopback. The local
helper configures ignored `.env.local` without printing keys.

Application error logs use an allowlist of event name, error code, severity,
HTTP status, and a server-generated request ID. API responses expose that ID in
`X-Request-ID` for support correlation; client-supplied IDs are not trusted.
Logs never receive tokens, cookies, passwords, story content,
transcripts, raw provider responses, stack traces, or personal identifiers.
Returned configuration errors exclude input values, including accidentally
misplaced secrets. Hosting, proxy, and provider logging still need a separate
production review. Do not add request-body logging or session-replay recording to
private screens.

Next.js development request/function/browser forwarding logs are disabled to
avoid printing callback authorization codes. Production hosting must separately
redact sensitive query strings and avoid body/cookie logging.

## Data and future storage

The recorder independently verifies the account server-side and checks that the
same account remains signed in before capture. IndexedDB drafts are partitioned
by that identity, with a Web Lock against duplicate tabs and no automatic draft
replacement. This prevents accidental cross-account display; local bytes are not
encrypted and remain accessible to device users, same-origin code or developer
tools. Logout retains drafts; confirmed discard removes chunks/metadata, while
downloads remain separate files. Browser storage is not a backup. No recording
content is logged or transmitted. See [recording](RECORDING.md) for failure and
browser limitations. Hosted content, erasure and privacy controls remain release
prerequisites.

Database migrations enable RLS for profiles and curated prompts. Profiles are
owner-scoped; authenticated clients can read active curated prompts. Apply and
validate migrations in an isolated project before using hosted data. Database
owners and service-role credentials can bypass RLS and must never reach browsers.

Future story storage must be private by default. Use verified ownership for every
upload, read, processing job, export, and deletion. Object paths alone are not
authorization. Issue short-lived authorized playback/upload access; validate
declared and observed file size/type and upload completion. Do not introduce
public buckets or store long-lived signed URLs. Raw recordings, transcripts,
embeddings, and derived graph data all need the same account ownership and
deletion rules. Treat any future model output as untrusted data.

## Validation and production prerequisites

Unit tests cover missing/partial/unsafe configuration, missing and invalid
credentials, provider outages, identity minimization, exclusion of local session
claims, safe endpoint errors, redacted logs, and no-store responses. Providers are
mocked in unit tests. The separate local integration suite exercises real Auth,
captured email, PostgREST and PostgreSQL, with remote URLs forbidden and no retained
traces, videos or screenshots. It does not establish hosted email delivery. The
test-only `server-only` alias has no effect on Next.js production compilation.

Before accepting real stories, verify hosted authentication and deployed RLS using
two separate users; verify deployed expiry/rotation and abuse controls; configure
real email delivery and redirect allowlists; review
hosting security headers and logs; implement private storage policies and storage
cross-user tests; and test retention, backup, export, and account erasure. No
credentials or production migrations are supplied or applied by this task.

Report a suspected vulnerability privately to the repository maintainers. Exclude
live secrets and private recordings from issues, logs, and reproduction files.
