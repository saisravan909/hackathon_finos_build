# Event Launch Checklist

Complete this checklist before opening registration or publishing the event
externally. Record owner, timestamp, and evidence for each checked item.

## Ownership and policy

- [ ] Event owner and backup owner are named.
- [ ] Incident channel and escalation contacts are tested.
- [ ] The approved FINOS organization notice is visible.
- [ ] The event name, FINOS identity, approved assets, metadata, legal text, and
      contact information match the centralized branding configuration; unknown
      official details remain `TBD`.
- [ ] Code of conduct, participation, AI-use, privacy, and accessibility
      policies have owners and versioned text.
- [ ] Support contact and response expectations are published.

## Production infrastructure

- [ ] GitHub `main` protection and required CI checks are enabled.
- [ ] Vercel Preview has been reviewed.
- [ ] Production environment variables are set in the correct scope.
- [ ] The centralized branding configuration is confirmed as official FINOS
      branding.
- [ ] Clerk production instance, redirect URLs, and session behavior are
      verified.
- [ ] Neon production database and pooled runtime connection are verified.
- [ ] Backup/restore posture is documented and a restore rehearsal is recorded.
- [ ] Resend sender/domain is verified; delivery and bounce monitoring has an
      owner.
- [ ] Vercel Cron is enabled for `/api/internal/email-reminders`.
- [ ] Monitoring destination, alert thresholds, and on-call ownership are
      configured.

## Release verification

- [ ] `pnpm install --frozen-lockfile`
- [ ] `pnpm run lint`
- [ ] `pnpm run typecheck`
- [ ] `pnpm run test:unit`
- [ ] `pnpm run build`
- [ ] `pnpm run test:smoke` against the intended origin
- [ ] Migration SQL reviewed and applied before dependent code
- [ ] No demo seed or development schema push ran against production
- [ ] Health/readiness and security headers verified
- [ ] Cron unauthenticated request is rejected and authenticated request
      succeeds

## Product and lifecycle

- [ ] Event dates, timezone, format, and location are correct.
- [ ] Registration and CFP flags match the intended event phase.
- [ ] Challenges, tracks, team limits, and mentor coverage are reviewed.
- [ ] Schedule, announcements, resources, and support links are published.
- [ ] Judging roster, conflict process, rubric, and assignment target are
      approved.
- [ ] Submission deadline, extension policy, validation checks, and lock
      behavior are rehearsed.
- [ ] Results review and award confirmation owners are named.
- [ ] Thirty-day contribution follow-up owners are named.

## Accessibility, privacy, and security

- [ ] Keyboard-only navigation completed, including mobile menu focus movement
      and restoration.
- [ ] Screen reader landmarks, form errors, live status updates, and
      icon-only labels checked.
- [ ] 200% zoom and responsive layouts checked without loss of content.
- [ ] Consent/opt-out behavior for analytics is approved.
- [ ] Public member visibility and admin PII minimization are approved.
- [ ] No secrets, private judging data, or real participant exports are in
      logs or repository files.
- [ ] Rate limits, CSP, CSRF, CORS, and protected admin routes are verified.

## Go / no-go

- [ ] All HIGH findings are closed.
- [ ] Remaining MEDIUM conditions have an owner and accepted risk.
- [ ] Event owner signs the launch decision.