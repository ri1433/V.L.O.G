# Local authentication backend

The development backend uses the real Supabase Auth (GoTrue), PostgreSQL 17,
PostgREST, API gateway, and Mailpit email capture through Supabase CLI `2.120.0`.
It runs on the local Docker daemon. It is separate from any hosted project and
requires no hosted Supabase credentials. Storage, realtime, Studio, edge functions,
analytics, and connection pooling are disabled for this authentication slice.

## Start and stop

Use the existing checkout; cloud tasks already have an isolated workspace.
Install repository dependencies with `npm ci` and ensure Docker is running, then:

```sh
node scripts/local-backend.mjs start
npm run dev
```

The helper downloads the pinned CLI with npm and starts the minimal local stack.
On first start, the CLI creates the local database, applies migrations, and seeds
the curated prompts. The helper also applies pending forward migrations using
`migration up --local` on subsequent starts. It never resets data or links,
pushes, or deploys to a hosted project.

It saves only the loopback API URL, modern `sb_publishable_…` public key, and a
default `APP_ORIGIN=http://localhost:3000` to ignored `.env.local`. Existing
unrelated settings and a configured application origin are preserved. A
different existing backend URL or key stops configuration with a clear error;
the helper does not overwrite a developer's hosted configuration. Restart the
Next.js process after environment changes.

```sh
node scripts/local-backend.mjs status
node scripts/local-backend.mjs migrate
node scripts/local-backend.mjs configure
node scripts/local-backend.mjs stop
```

`status` checks real Auth, PostgREST, and Mailpit HTTP endpoints and reports
readiness without printing credentials. `migrate` applies only
pending local migrations. `configure` repeats the guarded public setting update.
`stop` retains Docker volumes and local data for the next startup. There is no
reset command in this helper. Deliberate database erasure requires a separate
explicit operation; do not reset a developer's data as part of routine startup.

## Writable paths and image downloads

The CLI supports `SUPABASE_HOME`; the helper sets it to ignored
`.cache/supabase`, avoiding writes to a read-only user home. It does not change
`HOME`. npm uses the repository's existing `.cache/npm` configuration. The helper
keeps CLI output in private-mode `.cache/supabase/*.log` files because raw CLI
status/start output includes local credentials. Never commit or paste these logs.

The helper also uses its own empty Docker client configuration at
`.cache/supabase/docker/config.json`. This prevents the cloud user's Docker proxy
settings from being injected into local service containers. The slim Auth image's
BusyBox health probe ignores `NO_PROXY` and otherwise sends its loopback request
through that proxy, returning HTTP 403 despite the API being healthy. The user's
Docker configuration and `HOME` are untouched. The normal container health checks
remain enabled; the helper does not ignore failed health checks. This local stack
uses public registry images and local mail capture, so it needs no Docker login
or outbound web proxy inside its containers.

The cloud's default public ECR image endpoint returned HTTP 403, and the standard
PostgreSQL image exhausted image-layer storage while extracting. The helper uses
the CLI-supported `SUPABASE_USE_SLIM_IMAGES=true` option consistently for local
operations. Those official `ghcr.io/supabase/cli` images use the CLI's pinned
SHA256 digests and the same upstream service versions with a smaller filesystem.
For services without a slim image it uses the supported
`SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io` override; an existing registry
override is respected. TLS and artifact checksum verification remain enabled.
First startup requires outbound npm and official container registry access and
downloads several images; later starts reuse them. Docker images and volumes are
runtime state and must be recreated if the cloud environment does not preserve
its Docker daemon.

Validated in this cloud checkout on 2026-10-14: normal startup and a subsequent
stop/start retained the local database, all enabled Docker health checks passed,
and Auth, PostgREST, and Mailpit each returned HTTP 200. Reapplying pending
migrations was a safe no-op. The modern publishable key and local URL were written
to ignored `.env.local` without displaying credentials. These service checks are
separate from the application authentication and cross-user integration tests.

## URLs, email, and limits

| Service | Address |
| --- | --- |
| Supabase API | `http://127.0.0.1:54321` |
| PostgreSQL | `127.0.0.1:54322` |
| Captured email interface/API | `http://127.0.0.1:54324` |
| Development application | `http://localhost:3000` |
| Integration application | `http://localhost:3200` |

Only `/auth/callback` on the two exact application origins above is allowlisted,
with an optional `sb_flow_id` query for the SDK's concurrent PKCE-flow support.
The provider pattern permits that query's value; the application validates one
32-character lowercase hexadecimal value. There are no origin or path wildcards.
Set `APP_ORIGIN` consistently for the application process. Mailpit
captures verification and recovery messages locally and does not deliver them
to real inboxes. Use synthetic `example.test` recipients. Captured message bodies
and links contain authentication tokens; do not log, screenshot, or publish them.

`supabase/config.toml` requires email verification and passwords of at least 12
characters. Refresh tokens rotate, with the provider's 10-second reuse interval.
Email OTPs expire after one hour. Provider throttles are:

| Operation | Configured provider limit |
| --- | --- |
| Signup/sign-in | 30 per 5 minutes per source IP |
| Token verification | 30 per 5 minutes per source IP |
| Token refresh | 150 per 5 minutes per source IP |
| Outgoing email | 30 per hour; applicability follows the provider SMTP configuration |
| Repeat confirmation/recovery email | At least 60 seconds between sends for an identity |

Requests proxied through Next.js share the server's source IP. The application
does not trust forwarded client-IP headers to evade that boundary. These limits
can therefore throttle several local users or repeated integration runs together.
The local captured-email transport is development infrastructure; hosted release
requires a real SMTP configuration and independently reviewed provider/project
limits, delivery, abuse controls, redirects, and deployment security.

The app's recording preview keeps video in browser storage; this backend does not
provide private media storage or upload. Local integration
evidence does not establish hosted availability, email deliverability, backup,
or production readiness. Keep real private stories out of this development stack.
