# Open Finance Build Lab — Registration and Judging Conformance

**Phase:** Requirements remediation  
**Check:** 2C — Registration and judging conformance  
**Audit date:** 2026-08-30  
**Scope:** Participant registration lifecycle, policy acknowledgement, organizer
decisions, judge access, conflicts, assignments, scoring, finalists, awards,
and event-scoped database integrity.

## Registration

Participant registration supports the complete required status set:

`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `WAITLISTED`, `REJECTED`,
`CANCELLED`, and `CHECKED_IN`.

The registration record is unique per `(event_id, user_id)` in PostgreSQL.
The participant API resolves the event from trusted server configuration and
scopes reads and writes by both event and authenticated user. Participant
requests can only save `DRAFT` or submit `SUBMITTED`; organizer status changes
use the shared registration transition policy and fail closed for invalid
edges.

The supported status transitions are:

- `DRAFT → SUBMITTED` or `CANCELLED`
- `SUBMITTED → DRAFT`, `UNDER_REVIEW`, or `CANCELLED`
- `UNDER_REVIEW → SUBMITTED`, `APPROVED`, `WAITLISTED`, `REJECTED`, or `CANCELLED`
- `APPROVED → CHECKED_IN` or `CANCELLED`
- `WAITLISTED → APPROVED`, `REJECTED`, or `CANCELLED`
- `REJECTED`, `CANCELLED`, and `CHECKED_IN` are terminal
- Same-state updates are allowed where the route permits an edit

Each persisted registration contains the policy version, acknowledgement map,
acknowledgement timestamp, submission timestamp, and organizer decision metadata:
decision status, decision timestamp, decision actor, and optional decision
reason. Reasons are required for waitlisting, rejection, and cancellation.
Registration submissions, updates, and organizer decisions are written to the
event-scoped append-only audit log. The participant `/me` response and
dashboard expose the current event registration status; admin registration
listing exposes the decision metadata.

## Judging

Judge profiles persist expertise, preferred tracks, employer, declared
conflicts, project/team conflict terms, availability, declaration timestamp,
and active state. Judge and organizer reads are role-protected and event
scoped. A judge assignment lookup requires the authenticated judge's own
profile, the current event, and a published plan, so a judge cannot inspect
another judge's assignment or score.

Scoring requires an assignment belonging to the authenticated judge. It rejects
unassigned, revoked, conflicted, cross-event, and another-judge assignments.
Draft scores can be saved, submitted scores are locked, and only an authorized
organizer can reopen a submitted score with a reason. A judge's dashboard
exposes assignment metadata and score state, not other judges' raw scores.
Organizer analysis reports statistics and outliers without modifying scores.

Finalist selection requires the complete organizer checklist. Award drafts
require finalist or winner eligibility, and publication requires a completed
winner checklist, the `RESULTS` event phase, and a draft award; a confirmed
award cannot be confirmed again.

## Rubric

The server-side rubric is exactly:

| Criterion | Maximum |
| --- | ---: |
| Technical execution | 20 |
| Open-source contribution value | 20 |
| Financial-services relevance | 15 |
| Reusability/interoperability | 15 |
| Governance/security/resilience | 10 |
| Originality | 10 |
| Reproducibility/documentation | 5 |
| Demo clarity | 5 |
| **Total** | **100** |

Every criterion is required exactly once. Scores must be integers between zero
and the criterion maximum. Missing, duplicate, unknown, and out-of-range
criteria, as well as blank overall comments, are rejected before persistence.

## Conflicts and assignment integrity

Conflict detection covers:

- same employer or organization;
- direct membership in the submitted team's active roster;
- declared team or project relationships;
- self-reported absence of a conflict declaration.

The generated assignment algorithm excludes conflicted or inactive judges,
records exclusions, balances workload, and targets the configured reviews per
submission. Duplicate judge/submission pairs are rejected both by the
assignment-generation filter and by a database unique index across the event.

An organizer may add a conflicted assignment only through the explicit
conflict-override path, with an authenticated `ORGANIZER` or `ADMIN` role and a
reason of at least ten characters. The override is recorded with the conflict,
judge, submission, and reason in the append-only audit log. Without that
override, the server rejects the assignment.

## Regression evidence

- Registration policy tests enumerate every supported valid transition and
  representative invalid transitions, including terminal-state protection.
- Judging rule tests verify the exact 100-point rubric, all score bounds,
  employer/team/project/self-report conflict cases, organizer override
  authorization, and duplicate suggestion suppression.
- The database-backed two-event regression test verifies event-scoped
  registrations, one-registration-per-participant/event uniqueness,
  event-scoped judging relationships, duplicate assignment rejection, and
  audit immutability using transaction rollback fixtures.
- API typecheck passed.
- API unit suite passed: 42 passing tests and one intentionally opt-in database
  test when no disposable database URL is configured.
- The opt-in database isolation test passed against the development database.
- API contract generation and library typecheck passed.

No unrelated UI redesign, deployment, or GitHub operation was performed.

REGISTRATION AND JUDGING CONFORMANT