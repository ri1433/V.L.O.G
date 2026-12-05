# ADR 0007 — On-device dialogue search

Accepted 2026-12-05 for the public demo.

## Context

People may remember a phrase but forget which story contains it. Existing
recordings must remain playable. The demo has no cloud media store, and
recognition must work without an API key. Live speech recognition would miss
old recordings. Hosted recognition would require uploading audio.

## Decision

While the library is open, process saved stories one at a time under a Web Lock
for the demo owner. Decode locally with Web Audio and resample to 16 kHz mono.
A worker runs the pinned Whisper Tiny q8 model through Transformers.js and
ONNX Runtime Web. Development and build scripts copy runtime assets from the
lockfile installation. First use downloads model files from Hugging Face, which
can see ordinary download requests. Audio, transcripts and queries stay local.

IndexedDB v3 adds a transcripts store to the existing database. Zod validates
worker output and stored records. Each successful record links the owner and
source video to the model revision, extraction version, text and timed segments.
Reuse completed work after reload. Pausing stops the current worker for this
tab. Returning to the library or resuming starts unfinished work again.
Failed items have a retry action. Titles and original video remain available.

Rank title and transcript matches using normalized terms and phrases. Show the
best segment and use its start for playback. Generate captions locally.
Deleting a video removes its transcript in the same transaction. Completion of
a job checks that the source and owner still match before writing.

## Limits

Extraction v2 retains nonempty v1 results. An empty success fails validation,
so the next visit reprocesses its source. Normalize only the working audio
buffer, with capped gain. An effectively silent stream and an empty model
result have distinct retryable failure states. For short clips, retry empty
recognition without timestamp tokens. Words recovered that way are searchable
and displayed as plain text. Playback starts at the beginning when there is
no source timestamp. Amplification can also boost background noise. Always
check the original recording.

Automatic transcription can miss or invent words. Timing is approximate.
Search does not infer synonyms or related concepts. Processing requires browser
codec support, Web Locks, workers, WebAssembly and sufficient memory. Long
recordings can be slow. A missing model cache requires another download.

The demo owner is a shared browser namespace. Other people using the same
profile and origin can access videos and dialogue. Localhost and a deployed
domain have separate libraries. Clearing site storage can erase both media and
text. A video download contains only the original media. No cloud backup is
provided. Older app builds that request schema v2 cannot open an upgraded
database. Keep schema v3 support when rolling back the UI.

## Deployment check

Use the Next.js preset and run `npm run build` so the prebuild script
installs the same-origin speech runtime. Test on the usual production domain
with a disposable recording. Search a phrase absent from its title and check
the playback time after reloading. A preview URL has its own browser storage.
