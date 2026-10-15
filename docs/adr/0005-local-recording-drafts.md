# ADR 0005: Retain browser drafts before remote storage

- Date: 2026-10-14
- Status: Accepted for the development preview

## Context

Capture needs interruption recovery before private upload exists. A recording
must not depend solely on an in-memory Blob or a future network request.

## Decision

Use native MediaRecorder and explicit permission, preview, recording, paused,
stopping and review states. Commit ordered chunks and metadata atomically in
IndexedDB, partitioned by verified account ID. Serialize writes and hold a Web
Lock per account. Require initial local persistence and stop on later write failure,
preserving an immediate in-memory download. Keep one draft until explicit discard
or future server-confirmed upload; never replace it automatically.

Prefer supported WebM/VP8+Opus, WebM, then MP4. Stop on backgrounding or input loss.
Limit the preview to ten active minutes or approximately 100 MiB. Show a test-content
notice. Upload, storage dependencies and recording SQL arrive in the next slice.

## Alternatives considered

- Memory only loses everything on reload; storing only at stop cannot recover
  interrupted capture.
- Remote storage first still needs local retention for failed uploads and expands
  the milestone before capture is validated.
- A custom tab-lock fallback adds weaker race guarantees. Unsupported browsers
  currently receive an availability message.

## Consequences

Recovery is best effort: abrupt shutdown can lose the tail and leave unplayable
media. Browser storage can be denied, cleared or evicted. Local bytes are not
encrypted; device users and same-origin code may access them. Account partitioning
is a UI safeguard, not server authorization. Logout retains drafts; downloads
require separate cleanup. Private hosted content is outside this preview's scope.

Future upload must derive ownership server-side, use private storage and verify
durable completion before clearing local content. Full account erasure must
include browser drafts and remote/derived content; it is not implemented today.
