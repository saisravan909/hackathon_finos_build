# Open Finance Build Lab — Durable Notifications Conformance

**Phase:** Requirements remediation  
**Check:** 2E — Durable in-application notifications  
**Audit date:** 2026-08-30  
**Scope:** Persisted participant notifications, domain-event creation, event and
recipient isolation, unread/read behavior, safe internal links, deduplication,
dashboard presentation, and regression coverage.

## Persistence and domain events

Notifications are stored in a first-class `notifications` table with the
recipient user, trusted event ID, typed domain event, title, message, optional
internal action path, privacy-conscious metadata, timestamps, read/archive
state, and a recipient/event deduplication key. The additive migrations create
the notification enum, table, indexes, and later schedule/announcement event
types without rewriting migration history.

The notification service is intentionally small and synchronous at the
persistence boundary. It validates content, normalizes metadata, rejects
unsafe action paths, and uses a unique `(event_id, recipient_user_id,
dedupe_key)` index with conflict-safe insertion. Team and event-participant
fan-out queries include the trusted event predicate.

Meaningful transitions create in-app notifications for:

- registration submission and organizer decisions;
- team join requests, accepted joins, and challenge proposal decisions;
- mentor assignment;
- submission validation failures and submitted projects;
- judge assignment publication and finalist/result changes;
- schedule updates, published announcements, and contribution checkpoints.

These hooks are separate from email delivery, so an email retry cannot create
duplicate in-app records.

## Authenticated API and IDOR protection

The authenticated API exposes:

- `GET /notifications` with bounded pagination and unread count;
- `PATCH /notifications/{id}/read` for one notification;
- `POST /notifications/read-all` for the current event.

Every read and mutation is constrained by both the authenticated local user and
`EVENT_ID` from trusted server configuration. Request body, query, and path
values cannot select an event. A notification belonging to another user or
event returns the same not-found result as an unknown notification.

Archived records are excluded from participant lists and read-all operations.
Read timestamps are persisted, and unread counts are calculated from durable
rows rather than frontend state.

## Safe links and privacy

Notification action URLs must be application-relative paths beginning with a
single `/`. Absolute URLs, protocol-relative URLs, control characters, and
oversized values are rejected. Notification metadata is bounded and does not
include email addresses, secrets, or arbitrary request payloads.

## Participant dashboard

The participant dashboard now renders a durable notification panel with:

- loading and error states;
- an accessible empty state;
- unread styling and unread count;
- per-item “Mark read” behavior;
- “Mark all read” behavior;
- safe internal action links that also mark an item read.

The initial dashboard response is populated from the same event- and
recipient-scoped store, while the panel refreshes through the dedicated
notifications endpoint.

## Regression evidence

- Pure notification-rule tests cover internal URL enforcement and bounded
  pagination.
- The opt-in two-event database isolation suite now includes persisted
  notifications, event-scoped counts, recipient isolation, and the existing
  cross-event join/foreign-key checks.
- API typecheck passed.
- Web typecheck passed.
- Library and workspace typecheck passed.
- API unit suite passed: 47 passing tests and one intentionally skipped
  database isolation test when no disposable isolation database is configured.
- API and web production builds passed. The web build retains existing
  sourcemap/chunk-size warnings only.
- The development database received the additive notification table and enum
  extensions. The standard migration runner remains blocked by the
  pre-existing `brand_mode` migration-history mismatch; unrelated history was
  not rewritten.
- API and web workflows restarted successfully; public event/home preview
  requests returned successfully and the participant UI rendered without
  runtime errors.

No deployment, external integration, or unrelated UI redesign was performed.

NOTIFICATIONS CONFORMANT