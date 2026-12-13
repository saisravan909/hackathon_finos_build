# Incident Response

## Severity

| Severity | Meaning | Initial target |
| --- | --- | --- |
| SEV-1 | active security/privacy exposure, auth bypass, destructive data loss, or event-wide outage | page incident owner immediately |
| SEV-2 | major workflow unavailable, judging/submission integrity risk, or sustained provider failure | acknowledge within 30 minutes |
| SEV-3 | contained defect with workaround and no integrity exposure | next business day |

## First response

1. Record the UTC time, reporter, affected workflow, environment, and request
   IDs. Do not record secrets or unnecessary PII.
2. Name an incident commander and a communications owner.
3. Preserve relevant logs, audit records, deployment information, and provider
   status pages.
4. Decide whether to pause registration, submissions, judging, or public
   publication. Prefer a clear operational pause over silent data changes.
5. Assess confidentiality, integrity, availability, and event fairness
   separately.

## Containment

- **Authentication or authorization:** disable the affected route/role or
  deployment path; rotate exposed credentials through the secret manager;
  review role and audit activity.
- **Privacy exposure:** stop the affected public/admin projection, preserve
  evidence, identify the minimum affected records, and notify the privacy
  owner.
- **Submission integrity:** pause deadline transitions if needed, preserve
  database state, and use audited unlock/review actions only. Do not repair
  rows with ad hoc production SQL during the event.
- **Judging integrity:** pause scoring/results publication, preserve assignment
  and conflict records, and require organizer review before reopening work.
- **Availability:** verify workflow/deployment health, database connectivity,
  email provider status, and recent changes. Roll back only after confirming
  the rollback will not discard valid participant data.

## Communication

The communications owner should publish only verified facts:

- what is affected and when it started;
- whether participant data or judging integrity is involved;
- what participants should or should not do;
- the next update time;
- when normal operation resumes.

Do not expose credentials, private submissions, judge identities, or
speculative root causes.

## Recovery

1. Apply the smallest reversible fix or rollback.
2. Verify health, readiness, authentication, security headers, and the affected
   user journey in Preview before production.
3. Run targeted smoke checks and confirm audit records for any operational
   action.
4. Reconcile queued email and reminder work using dedupe keys.
5. Reopen the paused lifecycle only after the event owner confirms fairness and
   deadline implications.
6. Document affected records, decisions, notifications, and evidence.

## Post-incident review

Within five business days, document:

- timeline and detection source;
- impact and affected environments;
- root cause and contributing conditions;
- containment and recovery decisions;
- participant/privacy communication;
- corrective actions with owners and due dates;
- whether launch gates, tests, monitoring, or runbook steps need updating.

## Contact and evidence template

```text
Incident ID:
Severity:
Incident commander:
Communications owner:
Started (UTC):
Detected by:
Environment:
Affected routes/workflows:
Data or integrity impact:
Containment:
Next update:
Recovery evidence:
Follow-up owner:
```