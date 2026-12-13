# Open Finance Build Lab — Schedule, Awards, and Contributions Conformance

**Phase:** Requirements remediation  
**Check:** 2D — Schedule, awards, public results, and post-event contributions  
**Audit date:** 2026-08-30  
**Scope:** Event schedule items, structurally related announcements, award
drafting and confirmation, public result projections, contribution checkpoints,
and event-scoped database integrity.

## Schedule and announcements

Schedule inputs retain the required title, description, start and end
timestamps, timezone, location, room, type, optional event track, speaker,
livestream URL, and status fields. The API rejects an end timestamp that is not
strictly after the start timestamp and rejects invalid or unsafe timezone names.
Timezone validation uses the runtime's IANA timezone database rather than
accepting arbitrary text.

An optional schedule track is looked up using both its ID and the configured
event ID. The database also enforces the composite `(event_id, track_id)`
relationship, so a cross-event track cannot be attached through a direct
database write. Schedule status changes use an explicit transition policy;
cancelled and complete items are terminal, while same-state updates remain
available for organizer edits.

Announcements are event scoped on every admin read and write and every
publication change is audited. An announcement expiry must be later than its
publish time. Publication status changes use an explicit policy and archived
announcements cannot be republished. Public announcement queries require
`PUBLISHED`, a publish time no later than the current time, and an unexpired
window.

## Awards and public results

Finalist review remains a separate operation from award drafting. Award drafts
may only reference a finalist or winner review whose submission and track both
belong to the configured event. The database has composite event-aware
foreign keys for both relationships and prevents duplicate event/track/project
award assignments.

Award confirmation is a distinct, audited transition. It is available only in
the `RESULTS` event phase, requires a complete winner checklist, and accepts
only a draft award. The API and database enforce the applicable one-winner
policy: at most one confirmed award may exist for a track in an event.
Confirmed awards are the only awards included in public projections.

Public projects are withheld until the event reaches `RESULTS`, `CONTRIBUTION`,
or `ARCHIVED`. The result query includes every primary submission in the
eligible `VALID`, `SUBMITTED`, or `LOCKED` set, not only finalists or winners,
and scopes submission, team, track, challenge, review, award, and contribution
joins to the same event. Non-finalist review statuses are exposed only as the
safe public `VALID` result status; only confirmed award labels are exposed.

## Post-event contributions

Contribution records support all required dispositions:
`PR_EXISTING_PROJECT`, `ISSUE_EXISTING_PROJECT`, `SPEC_CONTRIBUTION`,
`TECHNICAL_INCUBATION`, `REFERENCE_IMPLEMENTATION`, `DOCUMENTATION`,
`RESEARCH`, and `ARCHIVED`.

They support every required status:
`NOT_STARTED`, `PLANNED`, `IN_PROGRESS`, `PR_OPEN`, `UNDER_REVIEW`, `MERGED`,
`COMPLETED`, and `ARCHIVED`. The shared transition policy prevents reopening
completed or archived work while allowing an explicit archive transition.
Checkpoint periods are exactly `30_DAY`, `60_DAY`, and `90_DAY`, with one
checkpoint per period for an event/project pair.

Contribution records retain owner, target project, GitHub issue and pull
request links, milestone, notes, checkpoint date, status, disposition, and
the event/project relationship. Admin create and update operations require the
`CONTRIBUTION` event phase, verify the submission belongs to the configured
event, validate GitHub issue/PR links, and write sanitized audit records.
Composite database foreign keys reject cross-event submissions even when an
API boundary is bypassed.

## Regression evidence

- Pure rule tests cover schedule timestamp ordering, IANA timezone validation,
  schedule terminal states, announcement windows and archive behavior, every
  contribution disposition/status/checkpoint value, and contribution archive
  transitions.
- The opt-in database-backed two-event regression test verifies schedule,
  announcement, submission, award, and contribution event separation. It also
  verifies cross-event foreign-key rejection, invalid announcement and schedule
  database checks, duplicate award protection, and append-only audit behavior
  using transaction rollback fixtures.
- API typecheck passed.
- API unit suite passed: 45 passing tests and no failures; the database
  isolation test is opt-in when no disposable database URL is configured.
- The opt-in database isolation test passed against the development database
  after the additive Check 2D safeguards were applied.
- Library typecheck passed.
- API and web workflows restarted successfully. Health, readiness, public event,
  and public home requests returned successfully.
- The standard migration runner remains blocked by the pre-existing
  `brand_mode` migration-history mismatch; that unrelated history was not
  changed. The Check 2D migration SQL was applied successfully to development.

No unrelated UI redesign, deployment, or GitHub operation was performed.

SCHEDULE AWARDS CONTRIBUTIONS CONFORMANT