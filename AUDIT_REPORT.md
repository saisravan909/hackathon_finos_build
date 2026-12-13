# Final Product Audit

**Audit date:** 2026-08-29  
**Product:** Open Finance Build Lab  
**Scope:** public web experience, authenticated participant flows, organizer
operations, judging, email, security, accessibility, deployment, and release
controls.

## Decision

**READY WITH CONDITIONS**

The application has no known unresolved HIGH application-code issue from this
audit. It is not a declaration that the event is ready to open to the public:
the launch conditions in `EVENT_LAUNCH_CHECKLIST.md` must be completed against
the actual Vercel, Neon, Clerk, email, DNS, and monitoring accounts.

## HIGH issues fixed

- **Admin role drift:** the `ADMIN_EMAILS` allowlist now reconciles the
  allowlist-managed `ADMIN` role on authenticated requests. Removing an email
  revokes that role without deleting other roles.
- **Results privacy:** public project list and detail responses are gated to
  `RESULTS`, `CONTRIBUTION`, and `ARCHIVED`, and the project query is not
  performed before that gate.
- **Registration lifecycle:** participant registration writes require both
  `registrationOpen` and an appropriate event phase.
- **Event state changes:** admin configuration rejects invalid state jumps and
  invalid start/end ordering.
- **Team and proposal lifecycle:** team creation and challenge proposal
  mutations require the corresponding feature flag and event phase. Team and
  challenge references are event-scoped and challenge/track consistent.
- **Submission races:** save, validate, submit, and withdraw operations use
  event/status predicates and reject stale concurrent writes. Validation has
  guarded transition points.
- **Judging races:** score and criteria changes occur in one transaction and
  assignment completion is conditional. Reopening a score does not turn a
  `CONFLICT` assignment back into an available assignment.
- **Mobile accessibility:** the viewport no longer disables pinch zoom.

## MEDIUM issues addressed

- Creating an organizer mentor profile now grants the selected user the
  `MENTOR` role in the same transaction.
- Reminder failures are logged and surfaced as a failed cron response instead
  of returning a false success. The long-running development scheduler also logs
  invocation failures.
- Challenge selection cannot be paired with a track from another event or a
  different track.
- Lifecycle and submission policy helpers have regression tests covering
  invalid transitions, terminal phases, and submission gates.

## Remaining MEDIUM conditions

These do not block the application-code decision above, but must be addressed
or explicitly accepted by the event operator:

1. Configure a real error-monitoring destination and alert owner; the server
   currently provides a safe hook but no default third-party alerting.
2. Perform a production restore rehearsal and record the measured RTO/RPO.
3. Run a real browser accessibility pass with keyboard-only navigation,
   screen reader announcements, focus restoration for the mobile menu, and
   200% zoom.
4. Validate load behavior with representative event traffic, especially
   public directories, submission validation, reminder dispatch, and judging
   analytics.
5. Confirm analytics consent/opt-out policy and route identifier minimization
   with the event privacy owner.
6. Review organizer permissions and the privacy minimization of admin exports
   before granting operational access.

## LOW issues documented for backlog

- Route-aware document titles, canonical URLs, sitemap generation, and richer
  social previews are not fully implemented in the SPA shell.
- Some protected frontend modules are eagerly loaded instead of split by
  route.
- Public team/member visibility policy could be more granular per member.
- Audit records would benefit from explicit request metadata and a documented
  retention/deletion schedule.
- Health/readiness checks do not prove external monitoring, cron delivery, or
  database restore capability.
- Automated tests do not replace provider-backed Clerk, Neon, Resend, Vercel,
  or assistive-technology verification.

## Evidence

The release gate was run with:

- `pnpm install --frozen-lockfile`
- `pnpm run lint`
- `pnpm run typecheck`
- `pnpm run test:unit`
- `pnpm run build`
- `pnpm run test:smoke`
- Vercel API bundle/configuration checks
- focused lifecycle, submission-rule, judging-rule, security, email, and
  public projection tests

The checks are repository and preview checks. Production credentials and
provider delivery are intentionally not used in CI.
