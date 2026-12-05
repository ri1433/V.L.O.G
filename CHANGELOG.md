# Changelog

## Unreleased

### Photo journey and dialogue recovery — 2026-12-05

- Connect four illustrative instant photos to the red Record button with scroll-linked branches. Carry the selected question into the recorder.
- Show a microphone level meter using the existing preview stream.
- Reprocess empty transcripts and normalize quiet audio locally. Explain why a story cannot be searched and offer retry.

### Local dialogue search — 2026-12-05

- Index saved demo videos on device and search spoken words alongside titles.
- Show matching excerpts, playback timestamps, captions and a dialogue view.
- Upgrade IndexedDB to v3, preserve existing recordings and delete derived text with its source.
- Pin Transformers.js and update Next.js, its ESLint config and Zod.


### Owner repository import — 2026-10-15

- Import the complete application from source commit bdbb3e7 into the root of
  ri1433/V.L.O.G, preserving this repository's initial commit.
- Update clone instructions and GitHub delivery guidance to the owner repository.
- Validate the clean locked install, lint, types, production build,
  165 unit/database tests and 38 desktop/mobile browser tests in this checkout.

### Discard confirmation and prompt titles — 2026-10-15

- Replace the off-screen discard panel with a centered native confirmation
  dialog, keyboard focus, cancellation, busy state and retryable failure feedback.
- Confirm successful draft removal before resetting the recorder and title.
  Saved library videos and downloads remain untouched.
- Use the recording prompt for blank or whitespace-only video titles. Persist
  the original prompt with drafts so reload recovery keeps the correct default.
- Add desktop/mobile regressions for discard, retained saved videos, failed
  removal/retry and prompt-based titles after recovery. Lint/types/build,
  165 unit/database tests and all 38 browser tests pass locally.

### Flowing light-thread refinement — 2026-10-14

- Replace the edge progress rail with a measured, curved SVG ray that travels
  across the story as the visitor scrolls and ends at the actual record button.
- Add gentle scroll-driven card drift and illumination, then a warm red halo,
  reveal and shimmer around the red recording button. Respect reduced motion.
- Validate endpoint alignment and reduced-motion behavior on desktop/mobile;
  all 32 browser tests, 163 unit/database tests, lint, types and build pass.

### Local story-library demo — 2026-10-14

- No-sign-up `/record` flow with automatic permission request on entry, explicit
  recording start, review, optional title and atomic device-library save.
- `/library` grid with multiple videos, playback, search, downloads, confirmed
  deletion and reload persistence. v1 drafts survive the IndexedDB v2 upgrade.
- Black-and-white story journey and redesigned promise page with a scroll-linked
  light beam, luminous orbit, layered prompt cards and Motion transitions.
- Responsive studio/library layouts, reduced-motion behavior and keyboard access.
- Bounded recorder lock handoff and retry for competing tabs/development remounts.
- Existing account APIs and account-scoped drafts retained separately. No AI,
  hosted upload, database migration or extra backend setup for this demo.
- Synthetic browser regressions cover library lifecycle, save failure/recovery,
  lock contention, camera denial and v1 upgrade preservation.

### Browser recording preview — 2026-10-14

- Protected recorder with explicit camera/microphone permission, muted preview,
  pause/resume, stop, native review, download and confirmed local discard.
- Atomic IndexedDB chunk retention and account partitioning, duplicate-tab locks,
  reload recovery, navigation warnings, interruption/device cleanup, storage
  failure downloads and ten-minute/approximately 100 MiB preview limits.
- Real desktop/mobile browser checks with synthetic devices and focused limit/failure
  units. Development preview accepts test content; remote saving and library are next.
- Recording guide, ADR 0005 and updated architecture/privacy/current-state handoff.
  No new dependencies, SQL migration or environment variables. Lint/types/builds,
  161 unit/SQL tests, 22 browser tests and account/recording integration pass locally.

### Added — 2026-10-08

- Phase 0 foundation for VLOG using Next.js, React, strict TypeScript, and
  Tailwind, with an accessible landing shell that clearly marks recording as
  unavailable.
- Environment validation, server-verified authentication boundaries, and
  liveness/session routes with safe behavior when backend settings are missing.
- Supabase migrations for private profiles and curated prompts, development
  prompt data, and local SQL authorization tests.
- Linting, type checking, unit/policy tests, browser checks, and CI configuration.
  Browser checks build with backend settings explicitly empty so local Supabase
  configuration cannot change the foundation test behavior.
- Shared agent instructions, current-state tracking, setup documentation,
  security guidance, an ordered roadmap, and architectural decisions.

This establishes development foundations. It does not ship account screens,
recording, storage, transcription, AI features, legacy access, or a verified live
Supabase deployment. See `docs/CURRENT_STATE.md` for validation results.

### Validated — 2026-10-09

- Clean locked installation, lint, strict type checks, 61 unit/database-policy
  tests, a production build, and six desktop/mobile browser tests pass locally.
- Production dependency audit reports no vulnerabilities; an unresolved
  development-only Next.js lint dependency advisory is documented in current state.

### Added — 2026-10-14

- Phase 1 account screens and server APIs for registration, sign-in, email
  verification, recovery, password changes, logout and protected account access.
- HTTP-only session cookies, Proxy refresh, same-origin/CSRF checks, bounded JSON,
  strict schemas, idempotent owner profile creation and schema-aligned API types.
- Shared password validation matching GoTrue's Unicode/72-byte constraints;
  enumeration-resistant throttling responses and pending recovery retry protection.
- Minimal real local Supabase backend with captured mail, supported writable tool
  paths, verified images, enabled health checks and a data-preserving helper.
- Real account/two-user integration suite and CI job; updated security/architecture
  handoff and ADR 0004. Local checks: 149 unit/SQL cases and 22 browser cases pass;
  real account lifecycle and cross-user isolation pass. Hosted release remains open.
- Repository delivery instructions reflecting the user's authorization to commit
  and push validated changes to GitHub.
