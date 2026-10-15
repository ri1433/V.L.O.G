# ADR 0006: No-account demo and device-local video library

- Date: 2026-10-14
- Status: Accepted for the demo branch at the user's request

## Context

The initial demonstration must work without account onboarding, Docker, hosted
storage, or AI credentials. Visitors need an engaging introduction and a working
record/save/watch/delete flow. A draft-only recorder cannot keep multiple stories.

## Decision

Expose `/record` and `/library` as explicitly device-local experiences using a
constant demo namespace. This ID never authenticates a server request. Retain the
verified `/account/record` path and server account boundaries. Public navigation
leads to the demo, and `/record` requests camera/microphone permission on entry.
Capture itself begins only after Start recording. The landing page never requests
media access. A recovered draft takes precedence over opening a camera.

Upgrade IndexedDB `vlog-local-recordings-v1` to schema version 2, preserving v1
stores. Add `library` metadata (indexed by local owner) and a separate `media`
Blob store. Saving writes metadata and original video while deleting the draft
and chunks in one transaction. Failure retains the review and original draft;
success means saved on this device only. Delete metadata and media together.
Load metadata for the grid, lazily load visible video thumbnails, and release
object URLs when components are removed. Titles are optional, not AI-generated.

Use a bounded 1.5-second queued Web Lock acquisition instead of an immediate
`ifAvailable` rejection. This accommodates React development effect cleanup and
remount, while preventing simultaneous draft writers across tabs. Abort pending
requests on disposal; offer Retry when another tab holds the lock.

Use pinned Motion for scroll-linked light, restrained entrance transitions, and
an animated orbit, with reduced-motion support. Keep the existing Next.js/Tailwind
stack. No external images, fonts, analytics, AI calls, or media uploads are added.

## Alternatives

- Removing locks: risks competing writers and draft loss.
- Browser localStorage for video: unsuitable for large binary content.
- A server filesystem library: needs a running backend, upload validation, and
  identity/security decisions outside this portable browser demo.
- Replacing the full UI framework with Material UI: unnecessary for the specific
  scroll-animation requirement; Motion supplies those effects directly.

## Consequences

All demo visitors sharing a browser profile and origin share its demo library.
This is not an account archive, encrypted isolation, or backup. Clearing browser
data or eviction can remove videos. Downloads survive separately. Use test content;
automatic captions/transcripts are absent. Safari/iOS and real device capture need
separate validation. A deployed demo would require HTTPS for camera access.

Authenticated account drafts remain partitioned and use verified sessions; their
screen retains review/download/discard and does not save into the public demo
library. AI and durable cloud storage remain later work.
