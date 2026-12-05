# Current state

## Photo journey and dialogue recovery — 2026-12-05

The home and promise pages share an interactive album with generated family
snapshots. Selecting a photo chooses a question. The final Record link carries
only the prompt number in a URL fragment. Camera access begins on the recorder
page. Its level meter observes the existing stream without speaker playback.

Empty transcript recovery uses the same v3 database and preserves all media.
See [ADR 0007](adr/0007-local-dialogue-search.md). Lint, type checking, build,
179 unit/database tests and 42 Chromium browser checks passed. Local tests
with real Whisper used simulated devices and a separate quiet WebM with a
previously empty transcript. Both returned a spoken phrase missing from the
title and sought to its segment. Private recordings were outside these checks.

## Dialogue search — 2026-12-05

The demo library automatically transcribes existing and new recordings locally.
[ADR 0007](adr/0007-local-dialogue-search.md) covers the v3 IndexedDB upgrade,
source-linked search, limits and privacy. No backend variables or SQL changes
are required. Sections below describe earlier releases.

Lint, type checking, 177 unit/database tests, a production build and 40
desktop/mobile Chromium tests passed. The browser suite uses a simulated model
for deterministic retries and timing. In separate Chrome checks of the local
development and production builds, real Whisper transcribed synthesized speech
in a MediaRecorder WebM. Searching “blue bakery” opened the matching segment
at 5.44 seconds. No upload requests were observed. Physical mobile devices,
other browsers, long recordings and hosted deployment were outside these tests.
The production dependency audit reported zero vulnerabilities.

## Demo branch — 2026-10-14

The requested no-onboarding demo is implemented on `demo/local-video-library`.
`/` and `/privacy` have a responsive animated story journey, scroll-linked light,
promise panels and a final record CTA. `/record` opens camera permission without
Supabase configuration; `/library` stores multiple local stories with playback,
search, download and confirmed deletion. Save is explicit after review and only
reports success after the IndexedDB transaction commits.

Schema v2 retains previous v1 drafts. Failed save preserves the draft. Web Locks
now allow a bounded handoff and offer retry. Existing account pages/APIs remain
protected; `/account/record` retains the account-scoped draft experience. The
public demo bypasses onboarding through its own local routes, not guest server
sessions. No cloud storage, AI, new SQL migrations or backend variables were added.

Validation for this branch is recorded in the demo handoff below; the earlier
account/backend results in this document are historical, not rerun claims.
See [ADR 0006](adr/0006-device-local-demo-library.md).


## Initial inspection — 2026-10-08

The repository began at commit `daca9fa7288bbf8a019d381736c59bb48672f2e5`
with only a six-byte `README.md` (`# vlog`). There were no application files,
agent instructions, dependencies, workflows, database schema, or tests. The
checkout was clean and matched the remote `main` revision. There was no app,
lint, type check, test suite, or build command to execute.

## Current phase — 2026-10-14

**Phase 1: account access and local browser recording are implemented and locally
validated.** Phase 0 is complete locally. Next implement private upload with
durable server confirmation; library/playback and deletion follow before Phase 1
is done. The recorder is a development preview for test content.

## Current architecture and implemented behavior

- Next.js App Router, React, strict TypeScript and Tailwind provide the landing,
  privacy, sign-in, sign-up, recovery, password-update and protected account pages.
  `/account/record` provides explicit camera/microphone access, preview, capture,
  pause/resume, stop, local playback/download and confirmed discard.
- IndexedDB retains ordered chunks atomically, partitioned by verified account.
  A Web Lock prevents duplicate recorder tabs, and the verified session must match
  before capture starts. Reload, navigation, input loss and full-storage cases
  preserve recoverable bytes where possible. No media is uploaded or reported as
  saved to an archive. See [recording behavior and limits](RECORDING.md).
- Local bytes are not encrypted, can be accessed by device users, are retained
  after logout and can be cleared/evicted. Downloads need separate cleanup.
- Same-origin JSON account routes validate canonical `APP_ORIGIN`, Fetch Metadata,
  strict input schemas and actual streamed body size. Identity comes from
  provider-verified `getUser()` and confirmed email, never client IDs or roles.
- Supabase SSR clients store sessions/PKCE in HTTP-only SameSite=Lax cookies,
  Secure on HTTPS. Proxy carries refreshes to rendering and the response; pages
  independently authorize. Logout clears the current browser's session.
- Profile creation after verified login/callback is idempotent and preserves names.
  The existing SQL migration protects profiles and curated prompts with explicit
  grants, constraints and RLS. No additional schema migration was needed for the
  account flow. Schema-aligned TypeScript API types are checked in.
- Verification/recovery uses fixed callback destinations and scoped PKCE flow
  selectors. Shared browser/server new-password policy matches GoTrue's 72-byte
  limit with a 12-character minimum. No password normalization is performed.
- Signup/recovery replies conceal account existence, including per-address resend
  limits. A browser-local 60-second cooldown prevents a duplicate recovery request
  from invalidating an in-flight link upstream. It is not an abuse-rate limiter.
- Real local PostgreSQL 17, GoTrue, PostgREST, gateway and Mailpit run through the
  pinned Supabase CLI helper. Health checks stay enabled, local migrations apply
  without reset, and local email never reaches a real inbox. Configuration/logs
  are ignored and private. See [local backend](LOCAL_BACKEND.md).
- CI defines lint/types/unit/browser checks and a separate real local-account job.
  Documentation includes security boundaries, roadmap, five ADRs and agent rules.

## Validation evidence

Executed in this checkout on 2026-10-14:

| Check | Result |
| --- | --- |
| Lint | Passed, zero warnings |
| Strict type check | Passed |
| Unit and PostgreSQL policy tests | 161 passed, no skipped tests |
| Production builds | Passed for isolated browser and real local integration configurations |
| Desktop/mobile browser suite | 22 passed, no skipped tests |
| Live account lifecycle | Passed: registration, unverified denial, captured email confirmation, login, recovery/retry, password change, logout and callback replay denial |
| Real PostgreSQL/PostgREST isolation | Passed: two verified users, ASCII/Unicode password byte boundaries, owner profile initialization/update, cross-user read/update/delete denial, forged insert denial and anonymous denial |
| Local backend startup/restart | Passed with retained data, normal container health checks and Auth/PostgREST/Mailpit HTTP requests |
| Recording integration | Passed on desktop/mobile Chromium: actual MediaRecorder/IndexedDB with synthetic inputs; pause/resume, playable review, nonempty download, completed/interrupted reloads, navigation cancellation, hidden-page interruption, denied permission, failed storage, duplicate tabs, discard and two-account UI partitioning |
| Recording failure/limit units | Passed: duration/byte limits, clock-zero boundary, changed identity denial, initial persistence failure, device loss, final-event ordering, disk failure and late permission cleanup |
| Production dependency audit | Zero reported vulnerabilities |

The live suite uses unique synthetic `example.test` accounts, locally captured
mail and loopback-only endpoints. It refuses hosted backends and retains no
screenshots, traces or videos. Synthetic users and captured messages remain in
the local backend for diagnosis; test downloads are deleted. Unit provider calls are mocked; live integration
uses the real provider and SQL policies. GitHub-hosted CI and hosted deployment
are distinct from these local results and are not claimed as completed here.

## Missing systems and limitations

Private upload, recording metadata/library,
remote playback/deletion, daily prompt selection/history, workers, transcription, search,
AI enrichment, Life Graph, complete account export/erasure and legacy delegation
remain future work. Curated prompts exist in SQL but are not yet presented daily.

Local recovery is best effort: abrupt exit can lose final bytes or leave an
unplayable container. Limits are ten active minutes or approximately 100 MiB;
browser timers can lag. Back/mobile termination may bypass warnings; committed
chunks provide recovery. Actual hardware, Safari/iOS and Firefox are unverified;
Chromium viewport checks do not establish native mobile compatibility. Automatic
captions/transcripts and full account erasure are unimplemented. Capture added no
database migrations, dependencies or environment variables.

Hosted SMTP/delivery, abuse controls, HTTPS deployment, provider settings,
production token expiry/rotation and cross-user validation still need review.
Password updates use the normal verified-session model, not fresh recovery proof.
PKCE email links must open in the requesting browser. Use the latest link; a
request from another browser/provider client can supersede recovery state. Logout
revokes refresh access but previously issued JWTs follow provider expiry.

The SDK's scoped PKCE redirect option is experimental and pinned; changes require
revalidation. The local retry cookie cannot grant authorization. Managed provider
limits remain enforced, but proxied account requests share the Next server's IP;
hosted edge/provider abuse configuration must account for that shared limit.

The development lint chain previously reported GHSA-vfj7-8cjw-p6xm (`braces` via
Next's lint plugin). The production audit is clean. Do not force-downgrade the
Next lint config to silence the development advisory. ESLint 9 remains pinned
because the installed plugin set does not declare ESLint 10 compatibility.

Browser suites replace `.next` output. Do not run builds concurrently, and rebuild
before serving a differently configured production instance. See
[ADR 0004](adr/0004-server-only-account-sessions.md) for the account design.

## Next five development tasks

1. Add recording metadata migrations, private object storage and owner-authorized
   direct upload with retries/resume and server-confirmed durable completion.
2. Build the private library, signed playback and recording deletion, with complete
   record/save/watch/delete and two-user denial tests before further phases.
3. Validate actual hardware and Safari/iOS/Firefox capture, playback and recovery.
4. Prepare hosted SMTP, HTTPS, privacy/account controls, abuse limits and two-user
   production validation before accepting private stories into a hosted archive.
5. Add database-backed daily prompts, skip/random selection, timezone handling,
   prompt snapshots and history; recheck core reliability before transcription.

## Demo validation handoff — 2026-10-14

- `npm run check` passed on Node 24.19.0/npm 11.9.0: zero lint warnings,
  strict type check, 163 unit/database-policy tests, and production build.
- `npm run test:e2e` passed 30/30 tests using installed Chrome with synthetic
  camera/audio, across desktop and Pixel 7 viewport projects. The bundled
  Playwright browser was not installed; the executable override was used.
- The four local-library browser regressions also passed against the existing
  Next development server, exercising effect remounts and lock handoff.
- Desktop/mobile landing, recorder and empty-library screenshots were inspected;
  the development preview produced no browser page errors in the visual check.
- `npm audit --omit=dev` reported zero vulnerabilities. The development lint
  dependency advisory remains; no forced dependency downgrade was performed.
- Docker-backed real-auth integration was not rerun for this demo. Its recording
  test selectors/version access were updated for the retained account UI.
  Physical devices, Safari/iOS, Firefox, hosted deployment and cloud durability
  remain unverified. No private media was used in testing.

### Light-thread refinement — 2026-10-14

The landing and promise pages now use a continuous curved ray across the content,
not an edge progress rail. ResizeObserver measures the sections and recording
button, and scroll position follows the path's arc. Cards drift and illuminate;
the ray warms into a red halo/shimmer at the red recording CTA. Reduced motion
renders a static path and removes the moving head, drift and shimmer.

Lint, types, production build and 163 unit/database tests passed. The expanded
32-test desktop/mobile browser suite passed, including endpoint geometry and
reduced-motion assertions. Desktop/mobile visual previews had no page errors.
No recording, storage or authentication behavior changed in this refinement.

### Discard and default-title fix — 2026-10-15

Discard previously displayed an inline confirmation below the recorder, often
outside the visible viewport. It now opens a native modal immediately, focuses
Keep recording, supports Escape/cancel, blocks duplicate removal while pending,
and reports failures without losing the draft. Successful deletion returns
focus to Enable camera and clears the optional title. Library videos are not
part of the draft-removal transaction.

New drafts retain their recording prompt as optional metadata. Blank or
whitespace-only titles use that original prompt, including after reload recovery;
existing drafts remain readable without a database-version change. Old drafts
without a prompt use the current default question when no title is entered.

Validation: lint, strict types, production build, 165 unit/database-policy tests
and 38 desktop/mobile browser tests pass locally using synthetic media. The new
discard-visibility regression failed before the fix and passed afterward.

### Owner repository — 2026-10-15

The complete application from source commit bdbb3e7 is imported at the root of
`ri1433/V.L.O.G`. The owner repository retains its own initial commit and uses its
own origin/main. Only tracked application files were copied; local environment
files, browser videos, dependencies, build output and previous Git metadata were
excluded. The previous checkout is retained beside this checkout.

A fresh locked install, lint, strict types, production build, 165 unit/database
checks and all 38 desktop/mobile browser checks passed from the owner checkout.
The application implementation is unchanged by the import. Source repository
history described above remains provenance rather than owner-repository history.
