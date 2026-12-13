# Open Finance Build Lab — Requirements Conformance Audit

**Phase:** Post-build verification  
**Check:** 2 — Architecture and Requirements Conformance  
**Audit date:** 2026-08-30  
**Scope:** Public experience, authenticated experience, event lifecycle, core
domains, database integrity, and server-side enforcement.

## Scope and method

This audit compares the completed application with the intended Open Finance
Build Lab architecture and the requirements in the Check 2 brief. Pages were
not counted as implemented unless the corresponding route, API, persistence
model, and server-side behavior were present. The audit used:

- direct inspection of the React routes and page components;
- direct inspection of Express routes, lifecycle guards, and mutation paths;
- direct inspection of Drizzle schemas and migrations;
- existing rule tests and the post-fix unit suite;
- production builds and HTTP smoke checks.

The application remains aligned with the intended production shape of
Vercel + Neon/Postgres + GitHub + Clerk + external email/provider services.

## Narrow fixes made during this check

Four clear, localized HIGH defects were fixed without redesigning the working
platform:

1. Added the public `/tracks` route and changed unknown track slugs to the
   normal not-found page instead of silently showing the first track.
2. Added a participant-facing captain workflow to complete track/challenge
   selection after creating a team with “Choose later.” The existing server
   `PATCH /api/teams/:id` capability is now reachable through the shipped UI,
   and the authenticated response includes the existing `isPublic` value so a
   private team is not accidentally made public.
3. Changed an accepted late submission to persist as `SUBMITTED`, allowing it
   to enter the existing judging and results queries.
4. Corrected the withdrawal guard to evaluate the actual `SUBMITTED` state
   rather than a synthetic `VALID` state.

The broader data-integrity and workflow gaps below were not patched
speculatively. They require coordinated migrations, authorization decisions,
and route-level regression coverage.

## Public experience traceability

| Requirement | Implemented | Partially Implemented | Missing | Evidence | Severity |
| --- | --- | --- | --- | --- | --- |
| Homepage | Yes | — | — | `/` in `artifacts/open-finance-build-lab/src/App.tsx`; `pages/home.tsx`; aggregate `/api/public/home` in `artifacts/api-server/src/routes/public.ts` | None |
| Challenges | Yes | — | — | `/challenges`; searchable/filterable directory in `pages/challenges.tsx`; published challenge filtering in `public.ts` | None |
| Tracks | Yes | — | — | `/tracks` and `/tracks/:slug`; `pages/tracks.tsx`; `/api/public/tracks`. The natural index route and invalid-slug handling were fixed in this check. | None |
| Challenge details | Yes | — | — | `/challenges/:slug`; `pages/challenge-detail.tsx`; `/api/public/challenges/:slug` | None |
| Projects | Yes | — | — | `/projects` and `/projects/:id`; lifecycle-gated public project queries in `public.ts`; project gallery/detail pages | None; intentionally unavailable before RESULTS |
| How it works | Yes | — | — | `/how-it-works`; lifecycle and builder/maintainer expectations in `pages/how-it-works.tsx` | None |
| Schedule | Yes | — | — | `/schedule`; grouped schedule UI and `/api/public/schedule` | HIGH integrity/publication gap documented below |
| Resources | Yes | — | — | `/resources`; `/api/public/resources`; published/non-archived filtering | MEDIUM validation gap documented below |
| Teams | Yes | — | — | `/teams`; public filters and `/api/public/teams` | None |
| Mentors | — | Yes | — | `/mentors`; published mentor directory and `/api/public/mentors` work, but “Connect” is only an alert in `pages/mentors.tsx` | MEDIUM |
| Judging information | Yes | — | — | `/judging`; static rubric and decision-process explanation in `pages/judging.tsx` | None |
| About | Yes | — | — | `/about`; FINOS identity and open-source rationale in `pages/about.tsx` | None |
| FAQ | Yes | — | — | `/faq`; accordion fed by FAQ data in `public.ts` | None |
| Policies | Yes | — | — | `/policies/:slug`; code of conduct, participation, AI usage, and privacy content in `pages/policies.tsx` | None |

### Public-experience gaps

- The mentor directory is useful and public, but its contact action does not
  create a request or message. This is a MEDIUM workflow gap, not a missing
  directory.
- The challenge-directory “Sort by” control is cosmetic and does not change
  ordering. This is LOW.
- Several public pages have loading/empty states without a distinct API error
  state. This is an operability/UX gap, not a missing domain.
- Projects are intentionally withheld before RESULTS and are not treated as
  missing during earlier event phases.

## Authenticated experience traceability

| Requirement | Implemented | Partially Implemented | Missing | Evidence | Severity |
| --- | --- | --- | --- | --- | --- |
| Participant dashboard | Yes | — | — | Protected `/dashboard`; `pages/auth.tsx`; `GET /api/dashboard` returns user, registration, event state, team, challenge, submission, mentor, onboarding, and dashboard status | HIGH notification-state gap affects one dashboard field |
| Registration | Yes | — | — | Registration form and `GET/PUT /api/me/registration`; `registrations.ts`; policy and lifecycle checks in `authenticated.ts` | HIGH uniqueness/lifecycle integrity gap |
| Profile | Yes | — | — | Profile form and `PATCH /api/me/profile`; `users.ts`; `authenticated.ts` | MEDIUM validation/audit gap |
| Teams | Yes | — | — | Create, browse, join, leave, captain transfer, and join-request review routes in `collaboration.ts` | HIGH database-scope/audit gaps |
| Challenge selection | Yes | — | — | Public catalog plus team create/update and new captain UI in `pages/auth.tsx`; server reference validation in `collaboration.ts` | None after this check |
| Mentor requests | Yes | — | — | Participant request workflow in `pages/mentoring.tsx`; GET/POST/PATCH routes in `mentoring.ts` | HIGH duplicate/lifecycle/assignment integrity gaps |
| Submission | Yes | — | — | Submission workspace and `/api/me/submission` save/submit/withdraw routes in `submissions.ts` | HIGH event-scope and database-integrity gaps remain |
| Submission validation | Yes | — | — | Automated checks, validation result persistence, deadline policy, and advisory security checks in `submissions.ts` and `submission-rules.ts` | None for the implemented path |
| Judge dashboard | Yes | — | — | `/judge`; judge profile, assignments, conflicts, scoring, and submit routes in `judging.ts` | CRITICAL/HIGH cross-event and publication-integrity gaps |
| Organizer/admin dashboard | Yes | — | — | `/admin`; overview, users, registrations, config, audit, collaboration, mentoring, submissions, judging, and operations | HIGH audit/config/data-integrity gaps |

### Authenticated fixes verified

- A captain can now select a track and published challenge after team
  creation. The form filters challenges to the chosen track and preserves the
  team’s existing visibility and membership settings.
- An allowed late submission now persists as `SUBMITTED`, which matches the
  existing judging/public-results selection set.
- Withdrawal now checks the actual submitted state and the same editability
  policy used by the server.

## Event lifecycle traceability

| Lifecycle state | Implemented | Partially Implemented | Missing | Evidence | Severity |
| --- | --- | --- | --- | --- | --- |
| DRAFT | Yes | — | — | `events.ts` enum, admin config transition, marketing home mode | HIGH config-flag coupling gap |
| CFP | Yes | — | — | Proposal create/edit/submit and review/publish gates in `event-rules.ts` and `collaboration.ts` | HIGH proposal transition gaps |
| REGISTRATION | Yes | — | — | Registration and team gates in `event-rules.ts`, `authenticated.ts`, and `collaboration.ts` | HIGH registration integrity gap |
| TEAM_FORMATION | Yes | — | — | Team lifecycle gate and team APIs | HIGH membership/database-scope gaps |
| PRE_EVENT | Yes | — | — | Registration, team, proposal, and onboarding gates | HIGH mentorship/role-scope gaps |
| LIVE | Yes | — | — | Submission lifecycle gate and public home mode | HIGH submission integrity gaps |
| SUBMISSION | Yes | — | — | Explicit LIVE → SUBMISSION transition and submission mutation gate | HIGH deadline/extension integrity gaps |
| JUDGING | Yes | — | — | Judge writes require exact JUDGING state | CRITICAL/HIGH judging integrity gaps |
| RESULTS | Yes | — | — | Public projects/results and finalist/award workflow | HIGH award/publish validation gaps |
| CONTRIBUTION | Yes | — | — | Admin contribution tracker and RESULTS → CONTRIBUTION transition | HIGH contribution integrity/workflow gaps |
| ARCHIVED | Yes | — | — | Terminal CONTRIBUTION → ARCHIVED transition and retained public results | None |

The state graph is explicit and server-checked, and ARCHIVED is terminal. The
main lifecycle limitation is not missing enum coverage: several independent
flags, child records, and publication operations are not transactionally
coupled to the event state.

## Core-domain traceability

| Requirement | Implemented | Partially Implemented | Missing | Evidence | Severity |
| --- | --- | --- | --- | --- | --- |
| Identity | — | Yes | — | Clerk provisioning and local users in `middlewares/auth.ts`; `users.ts` | MEDIUM validation and audit gaps |
| Event configuration | — | Yes | — | `events.ts`, admin config route, and event transition rules | HIGH flags can be inconsistent with state |
| Registration | — | Yes | — | `registrations.ts` and participant route | HIGH duplicate and mutable lifecycle records |
| Challenge proposals | — | Yes | — | Proposal schema and participant create/edit/submit routes | HIGH rejected/review transitions are weak |
| Challenge review | — | Yes | — | Admin review route and readiness rubric | HIGH review can target an invalid current state |
| Published challenges | — | Yes | — | Approval-gated publish route and public challenge query | HIGH publish uniqueness/concurrency gaps |
| Teams | — | Yes | — | `teams.ts`, team routes, capacity checks | HIGH captain, bounds, and scoped-FK gaps |
| Team membership | — | Yes | — | Transactional join/leave/captain/request workflows | HIGH global uniqueness scope and missing audit |
| Mentorship | — | Yes | — | Mentor profiles, requests, assignments, and onboarding | HIGH request/lifecycle/assignment integrity |
| Resources | Yes | — | — | Resource admin CRUD and public publication filtering | MEDIUM linked-entity/URL constraints |
| Submission | — | Yes | — | Submission schema and participant/admin routes | HIGH event-scoping and primary/repository uniqueness mismatch |
| Submission validation | Yes | — | — | Automated checks and server-side validation-before-submit | MEDIUM advisory checks are not proof of security/licensing |
| Judging | — | Yes | — | Judge profiles, assignment plans, scoring, finalist review, awards | CRITICAL/HIGH cross-event and publish guards |
| Judge conflicts | — | Yes | — | Conflict arrays, generated matching, manual declaration | HIGH no resolution/reassignment workflow |
| Schedule | — | Yes | — | Admin schedule CRUD and public schedule query | HIGH temporal validation/publication model |
| Announcements | Yes | — | — | Published/time/expiry filtering in `public.ts` | MEDIUM write-side temporal/status validation |
| Awards | — | Yes | — | Finalist checklist and award CRUD in `judging.ts` | HIGH winner cardinality and scoped integrity |
| Contributions | — | Yes | — | Contribution enums, admin CRUD, public project projection | HIGH state transitions and submission scoping |
| Notifications | — | — | Yes | Dashboard currently returns `notifications: []`; only `email-deliveries.ts` outbox exists | CRITICAL/HIGH |
| Audit logging | — | Yes | — | `audit-logs.ts` and selected admin/proposal/judging/resource writes | HIGH coverage, metadata, and immutability gaps |

## Database and server-enforcement findings

### Critical and HIGH gaps

1. **Cross-event relationships are not database-safe.** Child records carry
   `eventId`, but their foreign keys validate only the existence of each
   individual parent. They do not prove that a referenced track, challenge,
   team, submission, judge profile, mentor profile, extension, or contribution
   belongs to the same event. The problem appears across
   `lib/db/src/schema/*` and the initial migration’s single-column foreign keys
   (`lib/db/migrations/0000_lowly_aaron_stack.sql:563-634`). Some participant
   routes compensate with manual checks, but admin and judging paths do not do
   so universally. This can create cross-event judging, submission, mentorship,
   and contribution records.

2. **Registration uniqueness and lifecycle are not enforced.**
   `registrations.ts` has no database unique constraint on `(eventId, userId)`;
   the deterministic application ID only protects the normal insert path.
   The participant route can also rewrite an existing submitted/approved/
   cancelled record back to an earlier status. Evidence:
   `registrations.ts:24-32`, migration `0000_lowly_aaron_stack.sql:163-185`,
   and `authenticated.ts:243-324`.

3. **Role and membership uniqueness are scoped incorrectly.** Roles are global
   to a user even though judge and mentor profiles are event-scoped.
   The active-membership uniqueness index is global to the user, preventing
   legitimate participation in multiple events; there is no database
   uniqueness for `(teamId, userId)` active membership and no captain
   existence/count invariant. Evidence: `user-roles.ts:6-27` and
   `teams.ts:48-72`.

4. **Event flags can contradict lifecycle state.** Admin configuration can
   independently change `registrationOpen` and `cfpOpen` without coupling
   them to the event state. Event dates are nullable and configuration writes
   are not one transaction. Evidence: `authenticated.ts:485-558` and
   `event-rules.ts:3-19`.

5. **Challenge proposal review and publishing need stronger transitions.**
   Review does not require the current proposal state to be `SUBMITTED`.
   Rejected proposals can be edited/resubmitted without a complete review
   transition policy, and publication lacks a transactional one-to-one
   invariant for `publishedChallengeId`. Evidence:
   `collaboration.ts:554-643` and `challenge-proposals.ts:25-63`.

6. **Mentorship requests and assignments lack several authoritative guards.**
   The request path verifies active team membership and event references, but
   does not enforce event phase, registration, duplicate open requests, or
   team/challenge consistency. Assignment checks profile existence but not
   active/published/conflict-free status. Evidence: `mentoring.ts:187-395`.

7. **Submission relationships and constraints are inconsistent.** Primary
   submission uniqueness is by `teamId` rather than `(eventId, teamId)`, while
   repository uniqueness is global even though the API duplicate check is
   event-local. Submission extensions do not consistently prove that their
   submission belongs to the extension event. The application-level late
   dead-end and withdrawal bug were fixed in this check, but the underlying
   integrity gaps remain. Evidence: `submissions.ts:75-114,314-317,385-391`.

8. **Judging can combine records from different events.** Assignment, score,
   review, and award rows use single-column relationships while also carrying
   event IDs. Plan publication does not require judging phase, coverage,
   declared active judges, or conflict-free assignments, and competing plan
   publication is not one transaction. Evidence: `judging.ts:581-645` and
   `judging.ts:767-777`.

9. **Schedule publication and temporal validity are incomplete.** There is no
   `endsAt > startsAt` database/API check, no track-event validation, and no
   publication state. Public schedule listing can expose rows that are not
   explicitly published; cancelled filtering is applied only to current/next
   calculations. Evidence: `schedule.ts:7-34`,
   `event-operations.ts:120-155`, and `public.ts:536-561`.

10. **Awards do not enforce winner cardinality.** Existing checks require
    finalist/winner review and a winner checklist, but the uniqueness rule is
    only `(trackId, submissionId)`. Multiple winners per track and duplicate
    award labels remain possible, and event/track/submission consistency is not
    database-enforced. Evidence: `judging.ts:763-812` and `judging.ts:134-148`.

11. **Contributions have data but not a complete workflow state machine.**
    Admins can jump between contribution statuses and replace the linked
    submission without validating the replacement event. There is no
    participant/team-owner workflow, and checkpoint date remains nullable.
    Evidence: `contributions.ts:36-57` and `event-operations.ts:184-212`.

12. **Persistent notifications are missing.** There is no in-app notification
    table, recipient/read state, preference model, or notification API.
    `GET /api/dashboard` currently hard-codes an empty notifications array.
    Email delivery is an outbox and does not provide durable in-app state,
    read tracking, or user-visible delivery failure state. Evidence:
    `authenticated.ts:351-407` and `email-deliveries.ts:21-45`.

13. **Audit logging is incomplete for significant mutations.** The audit table
    is polymorphic and has no database immutability policy, action enum,
    indexes, request/session/IP metadata, or before/after snapshot. Registration,
    profile, team membership, mentor status, onboarding, and submission
    lifecycle mutations are not consistently audited. Evidence:
    `audit-logs.ts:6-18`, `authenticated.ts:176-324`,
    `collaboration.ts:355-540`, `mentoring.ts:208-295`, and
    `submissions.ts:348-493`.

### Medium and later-phase gaps

- Identity email and profile fields have limited database shape/length
  constraints.
- Schedule and announcement dates lack write-side temporal checks.
- Contribution checkpoint dates, event milestones, and some submission fields
  are nullable or empty-string defaults.
- Resource URLs and linked track/challenge relationships lack stronger
  validation.
- Deadline synchronization is request-triggered rather than guaranteed by a
  scheduled worker.
- The mentor contact action, richer in-app notification preferences, and
  participant contribution workflow are not complete.
- Audit metadata/indexing and authenticated route/integration coverage should
  be expanded in a later verification phase.

## Browser-only business rules

The client correctly hides organizer controls and disables submission actions,
but those controls are not treated as authorization boundaries. The server
repeats the important checks:

- organizer/admin access is enforced by role middleware in
  `middlewares/auth.ts`;
- registration policy acknowledgements are checked in
  `authenticated.ts`;
- team ownership, capacity, lifecycle, and reference checks are performed in
  `collaboration.ts`;
- submission phase, deadline, validation, and team checks are performed in
  `submissions.ts`;
- judge ownership, conflicts, rubric values, and lifecycle checks are
  performed in `judging.ts`.

No direct bypass was found for the client-only route guard or HTML required
fields. The remaining issue is completeness of server-side domain invariants,
not reliance on the browser for the core authorization gates.

## Verification evidence

| Verification | Result |
| --- | --- |
| API code generation after authenticated team contract update | PASS |
| `pnpm run lint` | PASS — deployment lint covered 320 source/config files |
| `pnpm run typecheck` | PASS |
| `pnpm run test:unit` | PASS — 36 tests |
| `pnpm run build` | PASS — API, web, and mockup builds |
| Development host smoke checks | PASS — web root, health, readiness, public event, auth rejection, and security headers |
| Restarted web and API workflows | PASS — both running |
| `/tracks` preview | PASS — renders Build Tracks page; only expected missing favicon request and Clerk development-key warning were observed |

The build continues to report the previously documented non-blocking large
web chunk warning. No deployment or GitHub push was performed.

## Overall result

# NOT CONFORMANT

The application covers the major public, authenticated, and lifecycle
experiences, and the localized HIGH defects found in those paths were fixed.
It cannot yet be treated as fully conformant because persistent notifications
are absent and the database/server model permits cross-event relationship
corruption, duplicate or mutable registrations, incomplete judging integrity,
weak schedule publication controls, and incomplete audit coverage. Those gaps
are explicitly documented above for a dedicated schema and workflow-hardening
phase.
