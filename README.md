# VLOG

## Local demo — no account or Docker needed

Run `npm ci` and `npm run dev`, then open
`http://localhost:3000`. Follow the story to **Record a story**, allow camera and
microphone access, and choose **Start recording**. Stop, review, optionally name
your story, and choose **Save to library**. A blank title uses the recording prompt. `/library` supports multiple videos,
playback, search by title or spoken words, downloads, and confirmed deletion across reloads.

Keep the library open to transcribe existing and newly saved stories on this
device. First use downloads a public speech model. Search a word or phrase
and select a dialogue match to play from the indicated time. See
[dialogue search](docs/adr/0007-local-dialogue-search.md) for limits and privacy.

The black-and-white landing and promise pages use Motion for the scrolling light
trail and transitions. Reduced-motion preferences are respected. No AI key is
needed. Videos stay in this browser profile at this origin; download copies to
keep them beyond the demo. Clearing browser data can remove them.

The account/backend instructions below apply only to the retained authenticated
features; they are not prerequisites for the demo. See [ADR 0006](docs/adr/0006-device-local-demo-library.md).


**Virtual Library Overlapping Generations.** A private place to preserve your
stories, voice, and memories for the people who will someday miss you.

VLOG is in **Phase 1: browser recording and local recovery**. The application provides
a calm landing page, account creation, sign-in, email verification, password
recovery, protected account pages, and a testable local recorder. Sign in and
choose **Try the recorder** to preview, record, pause/resume, review, download and
recover a local draft. The development preview is for test recordings; video stays
in this browser and is not uploaded or backed up. Secure saving and the private
library are next. See [recording behavior and limits](docs/RECORDING.md).

See [the current state](docs/CURRENT_STATE.md) for implementation and validation
evidence and [the roadmap](docs/ROADMAP.md) for the next milestones. A local build
does not establish a production deployment or a verified hosted Supabase setup.

## Run locally

Install Git, Node.js matching `.nvmrc`, and the npm version declared in
`package.json`. This repository uses the existing checkout; cloud tasks already
have an isolated workspace.

```sh
git clone https://github.com/ri1433/V.L.O.G.git
cd V.L.O.G
npm ci
npm run dev
```

Open `http://localhost:3000`. `npm install` is also supported when intentionally
updating dependencies; use `npm ci` to reproduce the committed lockfile. npm uses
the ignored repository-local `.cache/npm` directory so its cache stays writable
in the cloud workspace.

The public pages and `GET /api/health` work without backend credentials. For a
real local account backend, install Docker and run:

```sh
node scripts/local-backend.mjs start
npm run dev
```

The helper starts local PostgreSQL, Auth, PostgREST and captured email, applies
local migrations, and safely configures ignored `.env.local`. It preserves data
and does not connect to a hosted project. See [local backend setup](docs/LOCAL_BACKEND.md).

For a separately managed development project, copy `.env.example` to `.env.local`
and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
and `APP_ORIGIN`. The canonical origin is used for callbacks and CSRF protection;
use `http://localhost:3000` locally and HTTPS remotely. Never commit
`.env.local` or paste credentials into documentation. Missing or invalid backend
configuration returns a safe service-unavailable response from `/api/session`;
it does not create a demonstration user. See [security](docs/SECURITY.md) for
the authenticated session boundary and [database setup](docs/DATABASE.md) for
applying migrations to a development Supabase project.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Check strict TypeScript types |
| `npm test` | Run unit and database-policy tests |
| `npm run test:e2e` | Build an isolated no-backend app and run browser checks |
| `npm run test:integration` | Build against the local backend and exercise real accounts and cross-user access |
| `npm run build` | Create a production build |
| `npm start` | Serve a completed production build |
| `npm run check` | Run lint, type checking, unit tests, and production build |

For browser checks on a clean machine:

```sh
npx playwright install --with-deps chromium
npm run test:e2e
```

Playwright builds the app with both Supabase public settings explicitly empty,
then starts its own production server on `127.0.0.1:3100`. This isolates the
foundation checks even when `.env.local` configures a backend. The test build
replaces local `.next` output; run `npm run build` again before using `npm start`
with your normal backend configuration.

Installing Linux system libraries may require administrator access. In this
cloud workspace, use the available browser with
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e`.

Unit SQL-policy tests execute migrations in PGlite with a test-only authentication
fixture. The separate live suite requires the real local backend:

```sh
node scripts/local-backend.mjs start
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:integration
```

On other machines, omit the executable override after installing Chromium.
The integration suite refuses hosted URLs, uses `example.test` accounts and
captured local email, and retains no auth traces, videos, or screenshots.
Synthetic accounts/mail remain in the local database for diagnosis. It builds
its own app on port 3200; do not run it alongside other builds. Rebuild afterward
for your normal application settings. Hosted delivery, deployment, and private
video storage require separate validation before accepting private stories.
Integration checks also exercise actual MediaRecorder and IndexedDB with synthetic
desktop/mobile devices, recovery, permission/storage failures and local account
partitioning. Test downloads are deleted. A Pixel 7 viewport is not a native
mobile hardware test.

## Architecture and collaboration

Next.js App Router, React, strict TypeScript, and Tailwind CSS provide the web
application. Supabase supplies the PostgreSQL/Auth boundary. SQL migrations and
typed Supabase access keep the initial data layer small. Transformers.js runs local speech recognition in a browser worker. Versions are pinned in the package manifest and lockfile.

- [AGENTS.md](AGENTS.md): instructions for every coding agent.
- [Architecture](docs/ARCHITECTURE.md): implemented boundaries and planned systems.
- [Database](docs/DATABASE.md): schema, row policies, migrations, and local tests.
- [Security](docs/SECURITY.md): trust boundaries and limitations.
- [AI memory](docs/AI_MEMORY.md): future source attribution and retrieval rules.
- [Roadmap](docs/ROADMAP.md): ordered milestones and completion gates.
- [Decisions](docs/adr/): rationale for architectural choices.
- [Changelog](CHANGELOG.md): meaningful changes.

Read these before changing the system. Keep each change coherent, retain private
defaults, and report failed or unavailable checks explicitly. Record meaningful
changes in the changelog and keep the current-state document accurate.
