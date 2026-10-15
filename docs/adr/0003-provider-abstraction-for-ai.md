# ADR 0003: Isolate future AI providers and preserve evidence

- Date: 2026-10-08
- Status: Accepted architecture; implementation deferred to Phases 3–6

## Context

Transcription, embeddings, and language models evolve independently and have
different cost, privacy, and operational constraints. VLOG must preserve the
person's original words and evidence even as providers and derived data change.

## Decision

When their features are implemented, define focused `TranscriptionProvider`,
`EmbeddingProvider`, and `LanguageModelProvider` interfaces. Keep provider SDKs,
credentials, and transport formats behind those boundaries. Do not ship unused
adapters, select a paid provider, or transmit archive content during Phase 0.

Validate structured responses before persistence. Store source recording,
transcript span/timestamp, and processing version with derived memories. Use
asynchronous idempotent jobs and retain explicit failures. Keep contradictory
claims and human corrections rather than letting a model rewrite history.

## Alternatives considered

- Call a single vendor throughout application code: quick initially, but ties
  domain behavior to vendor-specific formats and complicates future migrations.
- Build a universal AI framework now: adds untested abstractions before concrete
  workflows exist.
- Treat summaries as primary records: loses authenticity and the ability to
  inspect the source of a claim.

## Consequences

Later features need adapters, schema validation, version-aware storage, and
provider failure tests. Retrieval must filter authorized evidence before model
use and return source links. Private content requires explicit data handling and
retention review. No AI feature, provider integration, embedding index, or
conversational representation is implemented by this decision.
