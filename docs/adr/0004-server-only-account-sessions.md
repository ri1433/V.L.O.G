# 0004 — Server-only account sessions and scoped email verification

Date: 2026-10-14. Status: Accepted.

## Context

Private archives require server authorization. The initial unused browser client
would create a second session state and require JavaScript-readable tokens.
Email flows also need reliable retries without leaking registered addresses.

## Decision

Use same-origin JSON account endpoints and fresh per-request Supabase SSR clients.
Sessions and PKCE verifiers use HTTP-only, SameSite=Lax cookies, Secure on HTTPS.
Protected Server Components independently call verified `getUser()` after Proxy
refreshes request/response cookies. The unused browser authentication factory is
removed intentionally; future direct uploads must use server-authorized access.

Validate mutations against configured `APP_ORIGIN`, bounded JSON, and strict
schemas. Derive profile identity and password-update targets from verified users.
Password changes follow Supabase's verified-session self-service model; they do
not claim recent reauthentication or proof of a fresh recovery email.

Enable the pinned SDK's experimental `appendPkceFlowIdToRedirects` option to keep
independent pending PKCE verifiers. Accept only `code` and an optional single
32-character hexadecimal `sb_flow_id`. Allowlist exact callback origins/paths
with only the corresponding query pattern. Revalidate this behavior on SDK
upgrades; flow selection changes no authorization or arbitrary redirect rights.

GoTrue v2.197.0 creates recovery flow state before applying the email resend
throttle. An immediate retry can invalidate a pending link even with separate
client verifiers. A 60-second HTTP-only browser cooldown, keyed by an email digest,
avoids that repeat provider call. This cookie is a usability safeguard, not an
authorization decision or abuse limiter; forging it only suppresses the same
browser's own request. Direct requests from another browser/provider client can
still supersede pending recovery state. Use the latest email in the requesting
browser; retries after a minute may send a new link.

Provider rate limits remain authoritative. Mask account-specific email throttles
in public signup/recovery responses to avoid enumeration; preserve shared/global
429 failures. Password policy is shared across browser/server: at least 12 Unicode
code points and at most 72 UTF-8 bytes, matching GoTrue's bcrypt ceiling.

## Alternatives considered

- Browser-managed tokens: useful for direct SDK calls but unnecessary for current
  features and increases token exposure to JavaScript.
- A custom unsigned recovery authorization cookie: rejected; it would not prove
  identity or recent recovery. Verified provider identity remains the boundary.
- Legacy single-slot PKCE: loses pending links when another email flow starts.
- An in-memory rate limiter: not shared across production instances and easy to
  mistake for durable abuse protection.

## Consequences

Account forms require JavaScript and same-browser email callbacks. Hosted setup
must reproduce verification, callback, SMTP, and rate-limit policies. Signup and
recovery intentionally return generic responses. Logout clears this browser's
session and revokes its refresh token; previously issued access JWTs may remain
valid until provider expiry. No hosted deployment is implied by local tests.
