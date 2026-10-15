# ADR 0002: Store video in private object storage

- Date: 2026-10-08
- Status: Accepted architecture; implementation deferred to Phase 1

## Context

Recordings are the primary artifact and can be large. SQL should support
ownership, metadata, lifecycle state, and source relationships without carrying
large video payloads. Stories are private, and the user must never receive a
successful-save message before durable storage is confirmed.

## Decision

Use private object storage for originals and derived media. Begin with Supabase
Storage unless Phase 1 evaluation identifies a concrete reliability or cost
constraint. No storage bucket or upload integration is created by this ADR.

The authenticated server authorizes a short-lived direct upload, derives the
owner and permitted object reference, and verifies completion. Clients cannot
grant themselves access by submitting a user ID or object key. Private playback
uses authorized access or short-lived signed URLs. Store provider-independent
object references and metadata in SQL; introduce a focused storage interface
with the implementation so later migration remains practical.

## Alternatives considered

- SQL media blobs: simple transactional linkage but poor fit for media size,
  delivery, and storage operations.
- Public object URLs: simple delivery but incompatible with private defaults.
- S3 or Cloudflare R2: viable future providers; introduce them when operational
  or cost requirements justify additional configuration.
- Proxying all uploads through Next.js: adds bandwidth and request-limit pressure
  when secure direct uploads are available.

## Consequences

SQL and object storage cannot be treated as one transaction. Upload state,
idempotent completion, orphan cleanup, retries, and deletion reconciliation need
explicit implementation and tests. Signed URLs are bearer capabilities: keep
them short-lived and out of logs. Deletion/export must include originals,
thumbnails, transcripts, and other derived objects. Real provider integration
and cross-user authorization tests are required before accepting private media.
