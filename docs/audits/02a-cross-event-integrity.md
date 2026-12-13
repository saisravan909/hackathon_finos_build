# Open Finance Build Lab — Cross-Event Integrity Audit

**Audit date:** 2026-08-30  
**Scope:** Event-owned reads, writes, relationships, notifications, reminders,
and database constraints.

## Result

**CROSS-EVENT INTEGRITY VERIFIED**

The server uses a trusted configured `EVENT_ID`; request parameters cannot select
another event. Event-owned queries include the configured event predicate, and
relationships that combine event-owned records are enforced with composite
foreign keys where practical.

## Verified protections

- Registrations are unique per participant and event.
- Teams, memberships, join requests, challenges, proposals, mentors, mentor
  requests, submissions, judging records, awards, contributions, schedules,
  announcements, resources, and notifications carry event ownership.
- Composite event relationships reject cross-event team, challenge, submission,
  judge, award, contribution, schedule, and onboarding references.
- Participant, mentor, judge, organizer, and admin reads are scoped to the
  configured event and authenticated subject/role.
- Notification fan-out and scheduled reminders use the configured event.
- Notification reads and mutations require both the configured event and the
  authenticated recipient.
- Audit rows are event-scoped and append-only.

## Regression evidence

The rollback-based two-event database suite was run with:

`RUN_EVENT_ISOLATION_TESTS=1 EVENT_ISOLATION_DATABASE_URL="$DATABASE_URL"`

It passed all 50 tests with zero skips, covering read isolation, mutation
isolation, cross-event foreign-key rejection, per-event uniqueness,
notification recipient scoping, and audit immutability.

Database migration verification also passed after the additive mentor-request
integrity migration was applied.