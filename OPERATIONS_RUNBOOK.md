# Operations Runbook

## Operating principles

- Keep the centralized branding configuration aligned with the approved FINOS event identity. Do not add unapproved logos, sponsors, claims, or contact details; leave unknown official details as `TBD`.
- Treat Clerk as the authentication authority.
- Never run demo seed, development schema push, or destructive database commands
  against production.
- Apply committed forward-only migrations before deploying code that depends on
  them.
- Prefer same-origin `/api` routing on Vercel.
- Do not paste secrets into chat, issues, logs, or source control.

## Release procedure

1. Merge only through protected `main` after CI is green.
2. Review the Vercel Preview and complete the launch checklist relevant to the
   change.
3. Confirm Production environment variables are present in the Production
   scope, including `DATABASE_URL`, Clerk keys, `CRON_SECRET`, email transport
   settings, `APP_URL`/`APP_ORIGINS`, and the centralized FINOS branding configuration.
4. Review and apply the committed migration SQL with the controlled migration
   connection. Record the migration result.
5. Deploy the Vercel web/API artifact.
6. Run smoke checks against the published origin:
   root, health, readiness, public event, protected-route rejection, security
   headers, and cron authentication.
7. Verify the reminder cron receives an authenticated response and inspect
   email queue/provider telemetry.
8. Announce the release only after the event operator signs the checklist.

## Event lifecycle operations

Use the admin event configuration only for the next valid lifecycle transition.
The application rejects jumps over phases and prevents edits after
`ARCHIVED`. Confirm feature flags before opening registration or CFP.

| Phase | Operator checks |
| --- | --- |
| CFP | challenge briefs, tracks, review ownership, FINOS organization notice |
| REGISTRATION | policy text/version, support contact, registration form, privacy |
| TEAM_FORMATION | team limits, challenge/track options, mentor coverage |
| PRE_EVENT | schedule, communications, onboarding, judging roster |
| LIVE | incident channel, announcements, office hours, status owner |
| SUBMISSION | deadline timezone, extensions, validation capacity, lock policy |
| JUDGING | conflicts, published plan, rubric, completion monitoring |
| RESULTS | finalist checklist, award confirmation, publication review |
| CONTRIBUTION | 30-day owners, contribution disposition, follow-up communications |
| ARCHIVED | read-only posture, retention, export, and backup records |

## Routine checks

- **Daily while open:** review readiness/health, error rate, email failures,
  pending mentor requests, unresolved validation failures, and audit log
  anomalies.
- **Before submission close:** verify effective deadline and all extensions;
  confirm `syncDeadlineState` has transitioned records as expected.
- **During judging:** monitor assignment completion and conflict counts; never
  manually edit score rows outside audited application actions.
- **Before results:** require every finalist checklist item and confirm awards
  are explicitly confirmed.
- **After results:** verify public projects/results visibility and contribution
  owners.

## Common incidents

### Preview or API is blank

1. Confirm the managed web and API workflows are running.
2. Restart the relevant workflow once.
3. Inspect fresh workflow and browser logs.
4. Check same-origin `/api` requests and Vite/proxy host configuration.
5. If production only, use deployment logs and the published origin; do not
   infer production behavior from localhost.

### Cron returns 401

Confirm `CRON_SECRET` is configured in the same Vercel Production scope as the
function and that the scheduler sends `Authorization: Bearer <secret>`.
Rotate the secret through the workspace secret/environment flow if exposure is
suspected.

### Cron returns 503

Inspect server logs and email-provider telemetry. The route deliberately
returns failure so Vercel can retry. Check database connectivity, duplicate
dedupe keys, and provider availability before replaying.

### Submission is unexpectedly locked

Check the effective deadline, latest extension, lock policy, and audit log.
Use the audited admin unlock flow only when the event policy permits it; never
change the status directly in SQL during a live event.

### Judge cannot score

Confirm the plan is published, the assignment is still `ASSIGNED`, the judge
has declared conflicts, and no conflict/recusal is present. Reopening a score
does not resolve a conflict; resolve the conflict through the organizer
process first.

## Data and privacy

- Export only the minimum data needed for an operational task.
- Avoid sending participant PII to chat, tickets, or logs.
- Keep audit records for the documented event retention period.
- Use the production database skill/process for read-only investigation and
  approved migrations only.