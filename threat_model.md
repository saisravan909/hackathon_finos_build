# Threat Model

## Project Overview

Open Finance Build Lab is an official FINOS open-source hackathon platform for challenge
proposals, team formation, mentoring, submissions, judging, public results, and post-event
contributions.
It uses a React/Vite web artifact, an Express API artifact, PostgreSQL through Drizzle, and
Clerk for authentication. Participants, team captains, mentors, judges, challenge owners,
organizers, and administrators have different access boundaries.

## Assets

- **Clerk sessions and account identity** — session cookies and claims authorize access to
  participant, judge, organizer, and administrator data.
- **Participant and submission data** — names, email addresses, accessibility notes, team
  membership, source repositories, project descriptions, scores, and review notes.
- **Judging and operational data** — assignments, conflicts, scores, finalist reviews, awards,
  announcements, schedule data, and contribution checkpoints.
- **Application and integration secrets** — database credentials, Clerk keys, email provider
  credentials, and any future monitoring credentials must never enter responses or logs.
- **Audit and operational records** — high-impact mutations need actor and timestamp context
  without copying secrets or sensitive form contents into the audit trail.

## Trust Boundaries

- **Browser to API** — the browser is untrusted; Clerk authenticates requests and the API
  performs all ownership and role checks. State-changing cookie-backed requests also pass
  origin checks.
- **Public to authenticated** — public browsing exposes only sanitized event, project, and
  result projections; participant, judge, mentor, organizer, and admin routes require a
  validated Clerk session.
- **Authenticated to admin** — organizer/admin middleware protects operational mutations,
  while judging internals and raw scores remain private.
- **API to PostgreSQL** — all user-controlled values must remain parameterized and route
  schemas must whitelist writable fields.
- **API to GitHub and email providers** — outbound calls use constrained URLs, short
  timeouts where applicable, provider-neutral boundaries, and must not expose credentials.
- **Production edge to application** — forwarded host/protocol headers are trusted only
  through the configured proxy boundary; CORS and CSP allowlists must remain explicit.

## Scan Anchors

- Production entry points: `artifacts/api-server/src/index.ts`, `artifacts/api-server/src/app.ts`,
  and the Vite web artifact.
- Highest-risk areas: authenticated route modules, submission validation/GitHub calls, judging
  projections, email outbox/transport, and admin audit mutations.
- Public surfaces are under `/api/public`; authenticated participant surfaces use `/api/me`;
  organizer/admin surfaces use `/api/admin`.
- Dev-only concerns include Vite HMR and the development API proxy; they are not production
  application routes.

## Threat Categories

### Spoofing

Every non-public API route must require a Clerk-authenticated request, and application roles
must be resolved server-side. Local user identity must be keyed to the verified Clerk user,
not an arbitrary writable request field. Sessions and provider secrets must never be logged.

### Tampering

Request bodies are bounded and validated through the generated schemas. Mutation handlers must
update only allowlisted fields and verify event, team, submission, mentor, assignment, and
resource ownership before writing. Database uniqueness and existing duplicate checks protect
registration, membership, and repository reuse; rate limits reduce replay and abuse.

### Repudiation

Admin and organizer mutations record the authenticated actor, entity, action, and timestamp.
Audit payloads are sanitized and truncated so they retain useful operational context without
capturing credentials, cookies, contact details, GitHub credentials, or free-form sensitive
notes.

### Information Disclosure

Public result and project projections must not include judge assignments, raw scores, private
comments, private mentor contact data, or participant-only fields. Production errors return a
generic server message, browser fallbacks omit raw error text, and structured logging redacts
authorization headers, cookies, and set-cookie responses. CSP blocks object/plugin content,
untrusted frames, unsafe script sources, and non-allowlisted connections.

### Denial of Service

JSON and URL-encoded bodies have explicit limits. State-changing requests are rate limited by
client address with bounded in-memory buckets and return `429` plus `Retry-After`. Expensive
submission validation is authenticated, tied to the user’s active team, and outbound GitHub
requests use constrained repository paths and timeouts where implemented.

### Elevation of Privilege

Role middleware is enforced on the API, not only in the frontend. Participant routes scope
reads and writes to the authenticated user or active team; judges see only assigned work;
organizer/admin mutations validate referenced event entities. Mass-assignment is prevented by
schema parsing and explicit database update objects. CSRF/origin checks protect browser
cookie sessions while originless native/API clients remain supported.

## Required Production Decisions

- Set `APP_URL` or `APP_ORIGINS` to the exact browser origins; do not restore wildcard CORS.
- Use HTTPS in production and configure `EMAIL_TRANSPORT`, provider secrets, and sender values
  through managed environment configuration only.
- Keep `VITE_ERROR_REPORTING_URL` unset until an approved monitor is configured with a CSP
  `connect-src` entry; the adapter intentionally sends only an error name and route.
- Review the in-memory rate limiter for multi-instance deployments and move counters to a
  shared store before horizontal scaling.
- The platform does not fetch arbitrary user URLs server-side; if future features do, add an
  SSRF-safe hostname/IP policy and egress timeout before enabling them.