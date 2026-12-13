# Open Finance Build Lab — Event State Safety and Auditability

**Phase:** Requirements remediation  
**Check:** 2B — Event state safety and auditability  
**Audit date:** 2026-08-29  
**Scope:** Lifecycle transitions, server-side state gates, administrative overrides,
audit coverage, audit immutability, and regression tests.

## Remediation summary

The event lifecycle is centralized in `routes/event-rules.ts` and covers:

`DRAFT → CFP → REGISTRATION → TEAM_FORMATION → PRE_EVENT → LIVE → SUBMISSION → JUDGING → RESULTS → CONTRIBUTION → ARCHIVED`

Normal transitions are limited to the explicit graph, with same-state updates
allowed for configuration edits. Invalid jumps are rejected by the server. An
emergency jump requires the authenticated user to have the `ADMIN` role and a
non-empty reason of at least ten characters. The transition is written as an
`EVENT_STATE_TRANSITION` audit entry with before/after state summaries, reason,
and override metadata.

## Server-side state gates

The following mutation families fail closed outside their permitted phases:

| Mutation family | Permitted phases |
| --- | --- |
| Registration and administrative registration decisions | REGISTRATION, TEAM_FORMATION, PRE_EVENT |
| Challenge proposal create/edit/submit/review | CFP, REGISTRATION, TEAM_FORMATION, PRE_EVENT |
| Team create/update/join/leave/captain/request review | REGISTRATION, TEAM_FORMATION, PRE_EVENT |
| Submission save/validate/submit/withdraw, unlock, relock, extensions | LIVE, SUBMISSION |
| Judging scores, conflicts, score reopen, finalist selection | JUDGING |
| Judging setup and assignment plan changes | PRE_EVENT, JUDGING |
| Award drafts | JUDGING |
| Award publication/confirmation | RESULTS |
| Contribution checkpoints and status changes | CONTRIBUTION |
| Mentoring requests, assignments, statuses, profiles, and onboarding | PRE_EVENT, LIVE, SUBMISSION, JUDGING |

Proposal review requires a submitted proposal. Award confirmation requires a
draft award and cannot be repeated after confirmation. Contribution statuses
use an explicit forward transition policy rather than accepting arbitrary
status rewrites. Submission deadline extensions, unlocks, and relocks require
an administrative reason.

## Audit coverage

Mutation paths now record the authenticated actor, event, action, entity type
and ID, timestamp (database default), and sanitized changes. Before/after
summaries and reasons are included where a state or decision changes.

Covered actions include:

- event state transitions and configuration changes;
- registration submission, approval, rejection, and other decisions;
- challenge proposal creation, edits, submission, review, and publication;
- team creation, updates, joins, leaves, captain changes, and request reviews;
- submission save, validation, submit, withdraw, unlock, relock, and deadline extension;
- judging setup, profiles, role changes, conflict declarations, score reopening,
  finalist decisions, award drafts, and award publication;
- mentoring requests, assignments, statuses, profiles, role changes, and onboarding;
- contribution creation, updates, and status overrides.

Audit records are sanitized before persistence. Audit history is append-only:
the database migration installs a trigger rejecting `UPDATE` and `DELETE` on
`audit_logs`, and the audit event foreign key uses `ON DELETE RESTRICT` so
deleting an event cannot cascade away its history.

## Verification

- Lifecycle unit tests cover every normal edge in the graph and reject
  arbitrary jumps.
- Emergency override tests reject non-admin overrides and short/missing reasons.
- State-restricted operation tests cover registration, proposals, teams,
  submissions, judging, awards, and contributions.
- Contribution status transition tests are represented by the shared lifecycle
  policy.
- The two-event database regression suite continues to verify scoped records,
  composite relationships, and audit-log immutability.
- Workspace typecheck passed.
- API unit suite passed with 39 passing tests and one intentionally opt-in
  database test when no disposable database URL is configured.
- The append-only migration was applied to the development database without
  truncating existing data.

No UI redesign, deployment, or GitHub operation was performed.

CROSS-EVENT INTEGRITY VERIFIED