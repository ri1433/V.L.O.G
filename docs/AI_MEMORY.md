# AI memory design

Status: **planned, not implemented**. No transcription, language-model,
embedding, retrieval, or conversational provider is shipped in Phase 0. These
rules guide later phases after recording and private retrieval are reliable.

## Source hierarchy

| Layer | Purpose |
| --- | --- |
| Original recording | Authoritative evidence of what the person said |
| Transcript | Searchable words with timestamp/span alignment |
| Recording summary | A versioned description linked to one recording |
| Extracted entities | People, places, dates, relationships, and themes |
| Episodic memories | Stories and events linked to supporting evidence |
| Life summary | A derived, correctable account of known context |
| Retrieval | Relevant authorized evidence for the current request |

Retain each layer separately. A summary never replaces original evidence, and a
generated claim is not automatically a historical fact. Do not send an entire
archive in one prompt; retrieve only relevant, authorized material.

## Provenance and correction

Every persisted AI claim must reference its owner, source recording, transcript
version, relevant transcript span or timestamp, and extractor/model version.
Store confidence or uncertainty where it has a meaningful interpretation.
Derived summaries may have several sources; each must remain inspectable.

Preserve contradictory claims rather than choosing a convenient answer. “Moved
in 1998” and “moved around 1999” remain separate sourced claims until a person
clarifies them. Human corrections override model assumptions while retaining
original evidence and correction history. Merging people or relationships must
be reversible and attributable.

## Provider and processing boundaries

Introduce separate `TranscriptionProvider`, `EmbeddingProvider`, and
`LanguageModelProvider` interfaces when implementing their features. Business
logic must not depend on one vendor's transport format. Keep credentials on the
server and avoid private content in logs.

Require constrained structured responses where supported and validate them with
runtime schemas before persistence. Reject malformed, ungrounded, or
unauthorized output. Treat transcripts and model output as untrusted data, not
instructions to invoke tools or change access policies.

Jobs must be idempotent and retryable, with explicit stage, attempts, failure
category, content/version identifiers, and provider status. Track transcription,
summary, extraction, and embedding versions so later upgrades are deliberate.
Do not duplicate claims or repeatedly charge for unchanged successful work.

## Privacy and retrieval

Authorization applies before retrieving evidence and again before presenting
sources. Private vectors, summaries, and prompts require the same protection as
original media. Provider selection must account for data retention, consent,
cost, and export/deletion requirements. Never use private content for model
training without explicit user authorization.

Deletion must remove or invalidate every dependent index and derived record.
Exports should include original media and portable transcript, metadata, and
claim formats with source references. Neither workflow is implemented yet.

## Future conversational experience

Identify the system as an AI retrieving and synthesizing an archive. Answers
should cite recordings and relevant timestamps, distinguish quotations from
inferences, and say when evidence is missing or conflicting. Never claim to be
the deceased person or send autonomous messages as that person. Legacy access
requires separate consent and authorization before any archive conversation.

Test structured schemas, evidence requirements, authorization, malformed output,
retries, contradiction handling, and graceful failure. Do not assert exact model
wording as the correctness criterion.
