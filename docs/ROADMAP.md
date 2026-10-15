# Roadmap

Build one coherent phase at a time. Do not start AI work before private recording
and retrieval are reliable. This roadmap describes intended behavior;
[CURRENT_STATE.md](CURRENT_STATE.md) records what actually works.

| Phase | Scope | Completion gate |
| --- | --- | --- |
| 0 — Repository foundation | Next.js, strict TypeScript, styling, database/auth boundaries, configuration, tests, docs, CI | App runs and builds; checks pass; limits are documented; deployment separately verified |
| 1 — Core recording | Account creation/login/verification/recovery, browser recording/preview, secure upload, metadata, library, playback, deletion | A person can reliably record, save, revisit, and delete a private story; cross-user denial and failure/recovery paths are tested |
| 2 — Prompts | Curated categories, timezone-aware daily selection, skip/random options, prompt snapshots and history | Selection persists correctly without losing a recording or overwriting historical prompt context |
| 3 — Transcription | Queue/worker, provider boundary, transcript storage/display, explicit processing/retry states | Confirmed uploads process idempotently; failures remain visible and recoverable |
| 4 — Organization | Sourced summaries, people/places/themes/tags, embeddings, keyword/semantic/structured search | Validated output retains provenance; search enforces ownership and links to recordings |
| 5 — Life Graph | Entities, relationships, uncertainty, contradictions, human correction | Claims are inspectable and correctable without destroying original evidence |
| 6 — Ask your archive | Retrieval-based question answering with recording/timestamp sources | Answers respect authorization, show supporting evidence, and identify uncertainty |
| 7 — Legacy access | Consent, scoped trusted contacts, verified release rules, auditability | Dedicated security review and tested permissions; no automatic death detection or release |

## Immediate next work

1. Account access and browser recording/local recovery are locally validated.
   Implement authorized direct upload and durable completion verification, then
   private library/playback/deletion with cross-user integration tests.
2. Check actual devices and Safari/iOS/Firefox capture, playback and interruption
   recovery; Chromium desktop/mobile emulation is already automated.
3. Prepare hosted authentication, delivery, abuse controls, privacy/account controls
   and HTTPS before accepting private stories into a hosted archive.
4. Deliver database-backed daily prompts and preserve prompt text at recording
   time; the foundation schema alone is not a completed prompt system.
5. Reassess production readiness and failure recovery before adding workers or AI.

## Requirements across phases

Accessibility, input validation, server authorization, private defaults,
structured safe logging, and meaningful automated tests are continuous work.
Account export and complete erasure must cover each new form of stored data.
Recording confirmation always requires durable storage, and unsaved stories must
never silently disappear.

Healthy reminders may support reflection; manipulative engagement mechanics do
not belong in VLOG. Timelines, family trees, collections, documentary assembly,
and voice search are later product options, not current commitments.
