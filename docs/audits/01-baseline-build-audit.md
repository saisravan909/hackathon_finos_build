# Open Finance Build Lab — Baseline Build Audit

**Audit phase:** Post-build verification, Check 1  
**Audit date:** 2026-08-29  
**Repository state:** Clean at the start of the audit  
**Initial audit status:** PASS WITH WARNINGS

## Scope and method

This was a verification pass on the completed application. No product redesign,
architecture change, deployment, or GitHub operation was performed. The initial
inventory and baseline commands were run before source or dependency changes.

## 1. Application baseline

### Framework and tool versions

| Area | Current baseline |
| --- | --- |
| Runtime | Node.js `v24.13.0`; package requirement `>=24` |
| Package manager | pnpm `10.26.1`; package requirement `>=10` |
| Language | TypeScript `5.9.3` |
| Web framework | React `19.1.0` with Vite `7.3.6` |
| API framework | Express `5.2.1` |
| Database ORM/tooling | Drizzle ORM `0.45.2`; Drizzle Kit `0.31.10` |
| Styling | Tailwind CSS `4.3.3` |
| Authentication | Clerk React `6.14.7`; Clerk Express `2.1.63` |
| API contract generation | Orval `8.23.0` |

The versions are resolved from `package.json`, `pnpm-workspace.yaml`,
`pnpm-lock.yaml`, and the installed workspace package graph. There is no
`.nvmrc`, `.node-version`, or `.tool-versions`; the root `engines` declaration
is the runtime requirement.

### Package manager and dependency posture

- The repository is a private pnpm workspace with nine workspace packages.
- `pnpm-lock.yaml` is present and was accepted by
  `pnpm install --frozen-lockfile`.
- `pnpm-workspace.yaml` enforces a 1,440-minute minimum package release age.
- The repository has no production-only audit findings.
- The full dependency audit initially reported four HIGH and one LOW advisory.

### Repository structure

| Path | Responsibility |
| --- | --- |
| `artifacts/open-finance-build-lab` | Vite/React public and authenticated web app |
| `artifacts/api-server` | Express API, security middleware, Clerk mapping, email |
| `artifacts/mockup-sandbox` | Isolated component-preview artifact |
| `lib/db` | Drizzle/PostgreSQL schema and migrations |
| `lib/api-spec` | OpenAPI source and Orval generation |
| `lib/api-zod` | Generated Zod validation/contracts |
| `lib/api-client-react` | Generated React API client |
| `scripts` | Lint, migration, seed, and smoke scripts |
| `api/[...path].ts` | Vercel API function entrypoint |
| `vercel.json` | Vercel install, build, rewrite, headers, and cron configuration |

### Environment variable requirements

Production/server configuration is documented in `PRODUCTION_READINESS.md` and
consumed by the API/web code as follows:

- Required server values: `DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`,
  `CLERK_SECRET_KEY`, `APP_URL` or `APP_ORIGINS`, and the appropriate email
  settings (`EMAIL_TRANSPORT`, `EMAIL_FROM`, and `RESEND_API_KEY` when using
  Resend).
- Required scheduled-operation value: `CRON_SECRET`.
- Optional access/observability values: `ADMIN_EMAILS`, `LOG_LEVEL`,
  `VITE_ANALYTICS_ENDPOINT`, and `VITE_ERROR_REPORTING_URL`.
- Browser/build values: `VITE_CLERK_PUBLISHABLE_KEY`, optional
  `VITE_API_BASE_URL`, and optional `BASE_PATH`.
- Runtime/development values: `NODE_ENV`, `PORT`, `API_PROXY_TARGET`, and
  `EMAIL_REMINDER_INTERVAL_MS`.

Secrets are referenced by name only and were not printed or inspected.

### Database configuration

- Database dialect is PostgreSQL through `drizzle-orm/node-postgres`.
- `DATABASE_URL` is required by both the runtime database package and Drizzle
  Kit.
- Schema source is `lib/db/src/schema/index.ts`.
- Migration output is `lib/db/migrations`.
- Production guidance uses reviewed forward-only Drizzle migrations against
  Neon PostgreSQL. Development database synchronization is separate from
  production migration execution.

### Authentication configuration

- The API uses `@clerk/express` middleware and Clerk session claims.
- The web app uses `@clerk/react`.
- Local users and roles are mapped from Clerk identity into PostgreSQL.
- Role checks are implemented in API middleware for participant, mentor, judge,
  organizer, challenge-owner, and administrator boundaries.
- The API includes the Clerk proxy route used by the Vercel/web deployment
  shape.

### Test configuration

- Unit/policy tests use Node's built-in test runner with
  `--experimental-strip-types`.
- The configured unit command runs API route and library tests matching
  `src/routes/*.test.ts` and `src/lib/*.test.ts`.
- Eight test files are present, including API policy tests and a web analytics
  test file.
- No Vitest, Jest, Playwright, Cypress, or other integration-test configuration
  is currently present.
- A configured smoke script performs HTTP health, readiness, public-event,
  protected-route, and security-header checks against a running deployment.

### Build configuration

- Root `pnpm run build` performs project-reference typechecking and recursively
  builds workspace artifacts.
- The web artifact uses Vite and emits
  `artifacts/open-finance-build-lab/dist/public`.
- The API artifact bundles with esbuild to
  `artifacts/api-server/dist/index.mjs`.
- Vercel installs with `pnpm install --frozen-lockfile`, builds the web artifact,
  rewrites non-API routes to `index.html`, and exposes the API function.
- The development workflows use separate web, API, and component-preview
  processes; no deployment was performed during this audit.

## 2. Commands executed and initial results

| Command | Initial result |
| --- | --- |
| `node --version` | PASS — `v24.13.0` |
| `pnpm --version` | PASS — `10.26.1` |
| `pnpm install --frozen-lockfile` | PASS — lockfile current; dependencies installed |
| `pnpm audit --audit-level high` | FAIL — four HIGH and one LOW advisories |
| `pnpm audit --prod --audit-level low` | PASS — no production vulnerabilities |
| `pnpm run lint` | PASS — deployment lint passed for 320 files |
| `pnpm run typecheck` | PASS |
| `pnpm run test:unit` | PASS — 35 tests passed |
| `pnpm run build` | PASS — API, web, and mockup builds completed |
| Development host smoke checks | PASS — all six smoke checks passed |
| Integration-test command | INFORMATIONAL — no integration suite is configured |

## 3. Initial findings

### HIGH — transitive development dependencies failed the audit

**Root cause:** The lockfile resolved vulnerable versions in tooling-only
dependency paths. These packages are not present in the production-only audit,
but they remain part of the repository's development and build dependency graph.

| Package | Resolved version | Affected path | Patched version |
| --- | ---: | --- | ---: |
| `fast-uri` | `3.1.4` | `@workspace/api-spec > orval > @scalar/openapi-parser > ajv > fast-uri` | `>=3.1.5` |
| `brace-expansion` | `5.0.8` | `@workspace/api-spec > orval > typedoc > minimatch > brace-expansion` | `>=5.0.9` |
| `js-yaml` | `4.3.0` | `@workspace/api-spec > orval > js-yaml` | `>=4.3.1` |
| `nanoid` | `3.3.16` | `Vite > postcss > nanoid` in the web/mockup artifacts | `>=3.3.18` |

**Classification:** HIGH dependency-health finding.  
**Affected modules:** `lib/api-spec` and the Vite build dependency graph.  
**Defect type:** Dependency configuration, not application implementation.  
**Action:** Remediated with narrow package-manager overrides and lockfile
refresh; no application code or architecture was changed.

### LOW — esbuild development-server advisory

**Root cause:** `artifacts/api-server` pins `esbuild` `0.27.3`; the advisory
affects the Windows development server and is not applicable to the deployed
Linux/Vercel runtime path.

**Classification:** LOW.  
**Affected module:** `artifacts/api-server` development/build tooling.  
**Defect type:** Dependency configuration.  
**Action:** Unresolved in this pass because the workspace has an explicit
esbuild compatibility override and the advisory is limited to the Windows
development server. It remains documented as a warning and is not present in
the production-only audit.

### MEDIUM — Clerk peer range mismatch

**Root cause:** Clerk `6.14.7` declares support for React `~19.1.4` but the
workspace initially pinned React and React DOM to `19.1.0`.

**Classification:** MEDIUM dependency-compatibility finding.  
**Affected module:** `artifacts/open-finance-build-lab`.  
**Defect type:** Dependency configuration, not application implementation.  
**Action:** Fixed by aligning the workspace React and React DOM catalog entries
to the compatible `19.1.4` patch release. The install no longer reports this
peer mismatch.

### INFORMATIONAL — build chunk-size warning

The production web build reports a chunk larger than 500 kB after minification.
The build succeeds and this is a performance optimization opportunity, not a
failed release gate. No unrelated code-splitting refactor was made.

### INFORMATIONAL — Clerk development-key warning

The local browser preview warns that development Clerk keys are in use. This is
expected for the development environment; production readiness documentation
requires production Clerk credentials in the production scope. Secret values
were not accessed or displayed.

### INFORMATIONAL — package-install warnings

The final install reports `recharts@2.15.4` as deprecated and reports an
ignored build script for transitive `@clerk/shared@3.47.8`. The deprecated
package is development-only and the build script is intentionally not
allowlisted by the repository's dependency-install policy. Neither affects the
successful build or production-only audit; neither was suppressed.

## 4. Changes made after the baseline

- Added narrow pnpm overrides for the four HIGH transitive advisories:
  `fast-uri`, `brace-expansion`, `js-yaml`, and `nanoid`.
- Aligned React and React DOM from `19.1.0` to compatible patch release
  `19.1.4`, resolving the Clerk peer warning.
- Refreshed and then verified the lockfile with the actual package manager using
  `pnpm install` followed by `pnpm install --frozen-lockfile`.
- Did not modify application behavior, UI design, architecture, deployment
  settings, database data, or GitHub state.

## 5. Final results after fixes

| Command | Final result |
| --- | --- |
| `pnpm install --frozen-lockfile` | PASS with documented non-blocking warnings |
| `pnpm audit --audit-level high` | PASS — no HIGH advisories; one LOW remains |
| `pnpm audit --prod --audit-level low` | PASS — no production vulnerabilities |
| `pnpm run lint` | PASS |
| `pnpm run typecheck` | PASS |
| `pnpm run test:unit` | PASS — 35 tests passed |
| `pnpm run build` | PASS |
| Development host smoke checks | PASS |

## 6. Unresolved issues

1. The LOW `esbuild` advisory remains in the development dependency graph. It
   affects the Windows development server only and does not appear in the
   production-only audit.
2. The web build still emits a non-blocking chunk-size warning.
3. `recharts@2.15.4` is deprecated in the development dependency graph.
4. pnpm reports an ignored build script for transitive
   `@clerk/shared@3.47.8`; it is not allowlisted by the repository's install
   policy.
5. No integration-test suite is configured; the smoke script is the available
   runtime verification in this repository.
6. Production verification still requires production-scoped environment values
   and a deployed origin; this audit intentionally did not deploy or inspect
   secrets.

## Original baseline status

# PASS WITH WARNINGS

## Follow-up Dependency and Warning Validation

**Follow-up scope:** Check 1B
**Follow-up date:** 2026-08-30
**Repository changes in this follow-up:** No application, architecture, or
deployment changes.

### Dependency overrides

| Override | Top-level dependency | Original vulnerable version/range | Patched override | Compatibility verification |
| --- | --- | --- | --- | --- |
| `fast-uri` | `orval` in `lib/api-spec` → `@scalar/openapi-parser` → `ajv` | `3.1.4` (`>=3.0.0 <3.1.5`) | `3.1.5` | `ajv@8.20.0` requests `^3.0.1`; `3.1.5` satisfies it |
| `brace-expansion` | `orval` in `lib/api-spec` → `typedoc` → `minimatch` | `5.0.8` (`>=4.0.0 <5.0.9`) | `5.0.9` | `minimatch@10.2.5` requests `^5.0.5`; `5.0.9` satisfies it |
| `js-yaml` | `orval` in `lib/api-spec` | `4.3.0` (`>=4.0.0 <4.3.1`) | `4.3.1` | `orval@8.23.0` pins `4.3.0`; the override is the patched patch release in the same major/minor line and passed code generation/build verification |
| `nanoid` | `vite` in the web and mockup artifacts → `postcss` | `3.3.16` (`<3.3.18`) | `3.3.18` | `postcss@8.5.23` requests `^3.3.16`; `3.3.18` satisfies it |

**Dependency overrides: PASS.** The resolved lockfile contains exactly the
patched versions above; no override selected a new major version. The
overrides are preferable to upgrading the parent packages in this phase
because the vulnerable packages are transitive development/build tooling,
their requesting ranges are already compatible with the patched versions, and
parent upgrades could change OpenAPI generation or the Vite/PostCSS toolchain.
The `js-yaml` parent pin is replaced only by its directly patched patch release.

No peer dependency or runtime compatibility problems were caused by the
overrides. Frozen installation, lint, typecheck, unit tests, production builds,
and smoke checks all passed after the refresh.

### React compatibility

| Consumer area | Result |
| --- | --- |
| Next.js | Not applicable — no `next` package or Next.js configuration is present; `next-themes` is only a theme utility |
| Clerk | PASS — Clerk `6.14.7` declares `~19.1.4` support and both React and React DOM resolve to `19.1.4` |
| Testing libraries | PASS — no React testing library is configured; the Node built-in test runner continues to pass all 35 tests |
| UI/component libraries | PASS — Radix, Framer Motion, React Hook Form, React Day Picker, Recharts, and related UI packages build successfully with React `19.1.4` and no peer warning remains |

**React compatibility: PASS.** The previous Clerk/React peer warning is
**RESOLVED**. No additional packages were upgraded.

### Remaining security warnings

The only remaining advisory is:

- **Package/version:** `esbuild@0.27.3`
- **Dependency path:** `artifacts/api-server > esbuild`
- **Affected functionality:** Windows esbuild development server can be abused
  for arbitrary file reads through backslash path traversal.
- **Scope:** Development/build tooling only; it is not a production dependency.
- **Production impact:** `pnpm audit --prod --audit-level low` reports no known
  vulnerabilities, and the deployed Linux/Vercel runtime does not run the
  Windows development server.
- **Available remediation:** Upgrade to `esbuild >=0.28.1`.
- **Disposition:** DEFERRED. The repository has an explicit esbuild compatibility
  override used by the API build and related tooling. Updating it is outside
  this narrow validation pass and requires a separate compatibility review.
  Deferral is acceptable for the current Linux/Vercel production path, but the
  warning should be revisited before supporting Windows development-server use.

**Production vulnerabilities HIGH or CRITICAL: 0**
**Remaining MEDIUM vulnerabilities: 0**
**Remaining LOW vulnerabilities: 1**

### Other warnings

| Warning | Status | Validation |
| --- | --- | --- |
| Deprecated `recharts@2.15.4` | DEFERRED | It is a development/build dependency used by the client bundle, but no security advisory or build failure is present. Upgrade later with a UI regression review; no speculative upgrade was made here. |
| Ignored transitive build script for `@clerk/shared@3.47.8` | EXPECTED | The script is an install-time telemetry notice/local config write. The package is prebuilt, `@clerk/themes` is not imported by the app, and build/runtime smoke checks pass. Ignoring it is ACCEPTABLE for current correctness and security posture. |
| Clerk development keys | EXPECTED | No `pk_*`/`sk_*` values or literal key assignments were found in source. The app reads `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_PUBLISHABLE_KEY` from environment configuration; production uses production-scoped values. |
| Large web bundle chunk | DEFERRED | The main web chunk remains approximately 635 kB after minification. The build succeeds; performance analysis and code splitting are explicitly deferred to a later phase. |

**Development keys in source: NO**
**Ignored build script risk: ACCEPTABLE**

### Integration test status

No Next.js, Vitest, Jest, Playwright, Cypress, or Testing Library integration
configuration is present. The repository has Node built-in unit/policy tests and
the HTTP smoke script only. This is a planned verification gap for later
workflow-specific and end-to-end audit phases; no integration suite was added in
this check.

### Final verification

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | PASS; lockfile verified. The only install warning is the documented ignored transitive script |
| `pnpm audit --audit-level high` | PASS; 0 HIGH/CRITICAL, 1 LOW remaining |
| `pnpm audit --prod --audit-level low` | PASS; no production vulnerabilities |
| `pnpm run lint` | PASS |
| `pnpm run typecheck` | PASS |
| `pnpm run test:unit` | PASS; 35 tests passed |
| `pnpm run build` | PASS; API, web, and mockup builds completed |
| Development host smoke checks | PASS; all six smoke checks passed |

## Follow-up overall result

# BASELINE VERIFIED
