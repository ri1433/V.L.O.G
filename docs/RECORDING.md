# Browser recording preview

## Device-local demo — 2026-10-14

For the current demo, start only `npm run dev` and visit `/record` from the landing
page. The route requests camera and microphone permission; **Start recording**
starts capture. A recovered draft is shown first. After Stop and review, use
**Save to library** to commit a local copy. Leave the title blank to use the
original recording prompt, which is retained across draft recovery. Discard
opens a centered confirmation dialog; failed removal retains the draft for retry.
Play/download/delete saved videos at
`/library`. No registration, Docker or AI credentials are required. `/account/record`
remains a separate verified-account draft flow for compatibility.

The database name remains `vlog-local-recordings-v1`, with schema version 2 adding
`library` metadata and `media` Blob stores. Saving inserts the library copy and
removes the draft/chunks in a single transaction; an abort preserves the draft.
A 1.5-second lock handoff tolerates development remounts and offers retry on a
real competing tab. The local library uses the demo namespace, shared by everyone
using the same browser profile/origin. It is not encrypted or backed up.

The earlier account recording behavior below still describes the protected route.
See [ADR 0006](adr/0006-device-local-demo-library.md) for the demo differences.


Implemented on 2026-10-14 as the local capture/recovery milestone in Phase 1.
Secure upload and the private archive follow next. Use test content until hosted
privacy, authentication, storage and deletion requirements are complete.

## Try it

Start the backend and app using the README. Register, confirm the locally captured
email in the requesting browser, and choose **Try the recorder** on `/account`.
`/account/record` independently verifies the account and inherits refresh and
private/no-store headers from the account Proxy.

1. Read the device-storage notice and enable the camera and microphone. Entering
   the page never requests permission automatically. Both inputs are required.
2. Check the muted preview, then start recording. The example question is fixed;
   daily prompt selection remains future work.
3. Pause/resume or stop and review. Pausing excludes paused time but leaves both
   devices on; stopping releases them.
4. Review the original with native controls and download WebM or MP4, depending
   on browser support. Automatic captions and transcripts are not yet available.
5. Reload to recover the draft, or confirm discarding it before recording another.
   Downloading does not remove the draft. Downloaded files need separate cleanup.

## Durability and privacy

`src/features/recording/recorder.ts` owns capture, resources and serialized writes.
`draft-store.ts` uses IndexedDB database `vlog-local-recordings-v1`: `drafts` holds
one row per account; `chunks` uses `[ownerId, sequence]`. Each approximately
one-second chunk and updated metadata commit atomically. Normal stop waits for
the final event and writes before review. No media leaves the browser or is
reported as saved to an archive.

The verified page identity selects local data. A fresh session check must match
before capture starts. A Web Lock permits one recorder tab per account. Existing
drafts are never silently replaced. Missing support, blocked storage, corrupted
metadata or another tab fail without resetting data. Discard deletes the account's
metadata and chunks atomically.

Account partitioning prevents accidental display in the UI; it is not encryption
or protection from someone with device access, same-origin code or developer tools.
Logout retains drafts for recovery. Do not use private stories or shared devices.
Browser site-data controls can clear all drafts. No content logging or analytics
is added to the recorder. Full account erasure is not implemented.

## Failures and limits

- Permission denial, missing inputs and startup errors provide retry guidance.
- Device loss, recorder errors, page hiding, navigation and unmount stop capture
  and preserve available chunks. Late permission grants after unmount are closed.
- A storage write failure stops capture and retains an in-memory download; only
  committed chunks survive reload. Initial persistence is required before capture.
- Limits are ten active recording minutes or approximately 100 MiB. Browser
  timers/timeslices can be delayed; one chunk can exceed the threshold. These are
  preview limits, not an upload validator.
- Native reload/close warnings depend on browser support; in-app links ask for
  confirmation. Back navigation, mobile termination or a crash can bypass warnings.
  Previously committed chunks provide recovery, rather than unload callbacks.
- Abrupt exit may lose the tail. Incomplete WebM/MP4 can lack indexes/duration or
  be unplayable. Review warns about this and permits downloading the remaining bytes.
- Storage can be denied, cleared or evicted. It is not a backup. Recovery requires
  the same browser profile, origin, device and account.

Secure-context media APIs, MediaRecorder, IndexedDB and Web Locks are required.
Remote capture requires HTTPS. Chromium is automated on desktop and a Pixel 7
viewport with synthetic inputs. Actual hardware, Safari/iOS and Firefox need
separate checks; viewport emulation does not establish native mobile support.

## Validation and next work

`npm run test:integration -- recording.spec.ts` runs real local Auth, Chromium
MediaRecorder and IndexedDB. It checks playback/download, pause/resume, completed
and interrupted reloads, navigation cancellation, background interruption, tab
locking, denied permission, storage failures, confirmed discard and two-account
UI partitioning. Downloads are deleted; traces, screenshots and videos are disabled.
Unit checks cover time/size limits, changed identity, initial persistence failure,
device loss, final-event ordering, disk errors and late permission cleanup.

Run full integration checks after changing session behavior. Browser commands
build the app; do not run builds concurrently. Future upload must preserve local
content until server-confirmed durable completion, then support owner-only
library/playback/deletion and cross-user denial. See
[ADR 0005](adr/0005-local-recording-drafts.md).
