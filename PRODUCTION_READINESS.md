# Production Readiness

This application is prepared for the following split:

| Concern | Production system |
| --- | --- |
| Source control | GitHub, with `main` as the protected production branch |
| Web and API entrypoint | Vercel Node runtime and static output |
| Database | Neon Postgres |
| Authentication | Clerk |
| Transactional email | Resend-compatible transport |
| Development | Local web, API, and component preview workflows |

The event is configured as an official FINOS open-source hackathon initiative.
The current event name is `Open Finance Build Lab`; final official assets,
contact details, legal text, and any other unknown information remain
configurable or `TBD`.

## Deployment shape

The web build is a Vite SPA emitted to
`artifacts/open-finance-build-lab/dist/public`. `vercel.json` installs with the
lockfile, builds that directory, rewrites non-API routes to `index.html`, and
exposes the Express app through `api/[...path].ts`. The local API development
workflow uses `artifacts/api-server/src/index.ts` as a long-running process.

The Vercel function is stateless. Email reminder recovery and scheduling are
therefore invoked by the protected Vercel Cron route
`/api/internal/email-reminders`; they must not depend on an in-process interval.
Set `CRON_SECRET` in Vercel and verify the cron invocation after the first
production deployment.

## Environment variables

Set values separately in Vercel Preview and Production. Never commit values,
paste secrets into issues, or expose server-only values as `VITE_*`.

### Required server variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | server | Neon Postgres connection string. Use a pooled runtime URL where Neon provides one; use a controlled migration connection for releases. |
| `CLERK_PUBLISHABLE_KEY` | server | Clerk key used by the API middleware. |
| `CLERK_SECRET_KEY` | server | Server-only Clerk key for the Clerk proxy. |
| `CRON_SECRET` | server | Secret used to authenticate the Vercel email-reminder cron request. |
| `APP_URL` or `APP_ORIGINS` | server | Exact canonical web origin(s) used by CORS, CSRF, and safe email links. Prefer `APP_URL` for one origin; use comma-separated exact origins for multiple environments. |
| `EMAIL_TRANSPORT` | server | Use `resend` in production; `log` in development; `noop` in tests. |
| `RESEND_API_KEY` | server | Resend server secret when `EMAIL_TRANSPORT=resend`. |
| `EMAIL_FROM` | server | Verified sender address when `EMAIL_TRANSPORT=resend`. |
| `ADMIN_EMAILS` | server | Comma-separated allowlist for initial admin provisioning, if used. |
| `NODE_ENV` | server | `production` for Vercel production and `test` for isolated test runs. |
| `LOG_LEVEL` | server | Keep at `info` or a stricter level in production. |

### Browser/build variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | browser | Public Clerk key embedded in the web bundle. Never put a secret here. |
| `VITE_API_BASE_URL` | browser | Optional absolute API origin for a separately hosted API. Leave unset when Vercel serves `/api` on the same origin. |
| `VITE_ANALYTICS_ENDPOINT` | browser | Optional allowlisted analytics endpoint. Events contain only an allowlisted event name and current pathname. |
| `VITE_ERROR_REPORTING_URL` | browser | Optional error reporting endpoint. Configure its origin in the production CSP. |
| `BASE_PATH` | build | Optional Vite base path; use `/` for the Vercel root domain. |

### Requested OAuth names that are not used

`AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and `AUTH_EMAIL`
configuration are not part of this application. Authentication is handled by
Clerk, so do not add placeholder values or aliases for these names. If a
future GitHub integration is added, document its exact server-only
`GITHUB_*` variables before enabling it; the current public GitHub repository
validation does not require GitHub credentials.

`NEXT_PUBLIC_BASE_URL` is also not read by this Vite app. Use `APP_URL` for
server-side canonical links and `VITE_API_BASE_URL` for the browser API
origin. Do not add unused aliases just to satisfy an environment template.

## Neon and database changes

### Migration workflow

1. Update the Drizzle schema in `lib/db/src/schema`.
2. Generate a migration locally:
   `pnpm --filter @workspace/db run db:generate`.
3. Review the generated SQL in `lib/db/migrations` for lock duration, data
   preservation, indexes, constraints, and rollback implications.
4. Commit the SQL and migration metadata in the same pull request as the
   schema change.
5. Apply it to the release database with:
   `DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm db:migrate`.
6. Deploy the application only after the migration succeeds.

`db:migrate` is forward-only and records applied migrations in Drizzle's
migration table. It does not drop or recreate the database. The old
`push`/`push-force` commands are explicitly development-only and refuse to run
when `NODE_ENV=production`. Never run them from GitHub pull-request CI or a
Vercel build.

### Migration history reconciliation

The migration runner handles a narrowly defined pre-seeded database state: a
database may already contain the committed baseline schema and the compatible
`brand_mode` enum while its Drizzle history table is absent or incomplete. In
that case it verifies the baseline objects and enum labels, records only the
already-provisioned migration history, and then applies any remaining
migrations. If the database is only partially provisioned, has an incompatible
enum, has checksum drift, or contains only some later migration objects, it
stops without changing the schema or guessing which statements ran. Existing
`brand_mode` values are never rewritten.

Use this operator sequence against a controlled migration connection:

```sh
# Take the normal Neon backup/branch first.
DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm db:migrate
DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm db:verify
```

The migration command verifies the complete committed history and the
baseline, notification, and event-availability objects before succeeding.
`db:verify` is a non-mutating repeatable check for release verification and
rerun safety. Clean disposable databases continue through the normal
forward-only Drizzle path; do not use the demo seed as a migration substitute.

For Neon, create a branch for schema testing, run the migration against that
branch, inspect the resulting schema, then migrate the production branch in a
maintenance window appropriate to the change. Prefer additive, backwards-
compatible migrations when an older Vercel deployment may still be serving.

### Backups and seeds

Enable Neon retention/point-in-time recovery according to the project’s plan
and take a verified backup or branch before high-risk releases. Record who
approved the restore plan; a backup recommendation is not a substitute for
testing a restore.

The demo seed is separate from migrations and is blocked unless explicitly
enabled:

```sh
ALLOW_DEMO_SEED=true NODE_ENV=development \
  pnpm --filter @workspace/scripts run seed:open-finance
```

Run it only against a disposable demo/dev database. It must never run against
the production Neon branch. Production data changes require a separately
reviewed, idempotent operational script.

## GitHub workflow

1. Push this repository to GitHub with `main` as the production branch.
2. Use short-lived feature branches and pull requests; do not develop directly
   on `main`.
3. Protect `main` and require the CI status check before merge.
4. Keep GitHub Actions secrets out of repository files.
5. `.github/workflows/ci.yml` runs:
   `pnpm install --frozen-lockfile`, deployment lint, workspace typechecks,
   API unit tests, and production builds.
6. Pull-request CI intentionally has no `DATABASE_URL` and never runs
   migrations, demo seeds, or destructive schema operations.

Before release, run locally:

```sh
pnpm install --frozen-lockfile
pnpm run lint
pnpm run typecheck
pnpm run test:unit
pnpm run build
```

After deployment, run the non-mutating smoke gate:

```sh
SMOKE_BASE_URL=https://production.example \
  pnpm run test:smoke
```

The smoke gate checks the web root, health, database readiness, public event
projection, protected endpoint rejection, and required response headers.

## Vercel setup

1. In Vercel, import the GitHub repository and select the repository root as
   the project root.
2. Keep the default production branch as `main`.
3. Confirm the build settings match `vercel.json`:
   - Install: `pnpm install --frozen-lockfile`
   - Build: `pnpm --filter @workspace/open-finance-build-lab run build`
   - Output: `artifacts/open-finance-build-lab/dist/public`
4. Add Preview variables for a Neon preview branch, Clerk development
   instance, test-safe email transport, and the centralized FINOS branding
   configuration.
5. Add Production variables for the production Neon branch, Clerk production
   instance, exact `APP_URL`, `EMAIL_TRANSPORT=resend`, verified
   `EMAIL_FROM`, `RESEND_API_KEY`, `CRON_SECRET`, and
   the centralized FINOS branding configuration.
6. Enable automatic preview deployments for pull requests. Review the
   preview’s public routes, protected-route rejection, API readiness, and
   Clerk redirect configuration before merging.
7. Configure the custom domain in Vercel. Add the DNS records Vercel provides;
   do not guess or hardcode provider-specific IP addresses.
8. Make the custom domain the canonical `APP_URL`. If an old development or
   temporary domain must redirect, configure a host-based redirect in Vercel
   or the DNS/provider layer; never redirect all environments to production.
9. Confirm the Vercel Cron schedule calls `/api/internal/email-reminders` and
   returns success with the configured `CRON_SECRET`.

If the API is hosted outside Vercel instead, set `VITE_API_BASE_URL` to its
HTTPS origin, add the Vercel origin to `APP_ORIGINS`, and verify cookie/auth
behavior before release. Same-origin Vercel routing is preferred because it
keeps browser requests and Clerk cookies on one origin.

## Final release checklist

- [ ] GitHub `main` is protected and CI is green.
- [ ] Vercel Preview has been reviewed from a pull request.
- [ ] Production environment variables are present in the correct scopes.
- [ ] The centralized branding configuration is official FINOS branding and the
      public organization notice is present.
- [ ] Neon backup/restore posture is confirmed.
- [ ] Migration SQL was reviewed and applied before code deployment.
- [ ] Demo seed was not used on the production branch.
- [ ] `EMAIL_TRANSPORT=resend`, sender verification, and `CRON_SECRET` are
      configured; no real provider delivery is tested by CI.
- [ ] `pnpm install --frozen-lockfile` succeeds from a clean checkout.
- [ ] `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit`, and
      `pnpm run build` succeed.
- [ ] `pnpm run test:smoke` succeeds against the deployed origin.
- [ ] Browser keyboard/focus, 200% zoom, reduced motion, form errors, and
      screen-reader landmarks are manually checked as documented in
      `artifacts/open-finance-build-lab/ACCESSIBILITY.md`.
- [ ] No secrets, demo passwords, private judging data, or raw user data are
      present in logs or repository files.
- [ ] No unprotected admin route is exposed.
- [ ] Only approved FINOS assets and official project names are present; no
      unapproved logo, sponsor, judge, speaker, statistic, policy, or endorsement
      is claimed.
