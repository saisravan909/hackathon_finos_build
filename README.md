# Open Finance Build Lab

An event portal for sharing event information and coordinating participation in an open source financial technology build program.

This repository contains the web interface, API, shared packages, database schema and migrations, and deployment configuration. The interface supports event pages for tracks, challenges, schedules, resources, teams, mentors, projects, judging, and participant workflows.

## Project layout

| Path | Purpose |
| --- | --- |
| artifacts/open-finance-build-lab | React and Vite web interface |
| artifacts/api-server | Express API |
| lib | Shared API, data, and database packages |
| api | Serverless API adapter |
| scripts | Database migration, seed, lint, and smoke check commands |
| docs | Audits, operations guidance, and launch planning |

## Requirements

* Node 24 or newer
* pnpm 10 or newer
* PostgreSQL for the API and event data
* A Clerk development instance for sign in and protected features
* Resend credentials only when you want to send real email

Install dependencies from the repository root:

~~~sh
pnpm install
~~~

The root .env.example file lists common settings. It is a reference only and is not loaded by the API. Export the values in the shell that starts each process or configure them in your deployment environment.

## Run the web interface

The Vite server listens on port 5173 by default and forwards API requests to port 8080. Set a publishable key from your Clerk development instance before starting the web app.

~~~sh
export VITE_CLERK_PUBLISHABLE_KEY="pk_test_your_key"
cd artifacts/open-finance-build-lab
pnpm dev
~~~

Open http://localhost:5173. Public pages request event data from the API, so a running web server alone will not show the populated event content.

## Run the API

Create a local PostgreSQL database, apply the migrations, and start the API in a second terminal. Use keys from your own Clerk instance.

~~~sh
export DATABASE_URL="postgresql://user:password@localhost:5432/open_finance"
export PORT=8080
export CLERK_PUBLISHABLE_KEY="pk_test_your_key"
export CLERK_SECRET_KEY="sk_test_your_key"
pnpm run db:migrate
cd artifacts/api-server
pnpm dev
~~~

The API authentication middleware needs both Clerk keys, including in local development. To populate a disposable local database with sample event content, run this command from the repository root:

~~~sh
ALLOW_DEMO_SEED=true pnpm run seed:open-finance
~~~

The sample seed is blocked in production. Never run it against a production database.

For local development, the API permits local web origins. For a hosted deployment, configure the allowed origins and service keys in the deployment environment.

## Configuration

| Variable | Use |
| --- | --- |
| DATABASE_URL | Required connection string for PostgreSQL |
| PORT | Required API port; the local web proxy expects 8080 by default |
| CLERK_PUBLISHABLE_KEY | API authentication configuration |
| VITE_CLERK_PUBLISHABLE_KEY | Browser authentication configuration |
| CLERK_SECRET_KEY | Required server side authentication key; also used by the production authentication proxy |
| APP_URL and APP_ORIGINS | Allowed application origins |
| EVENT_ID | Optional event context; defaults to open-finance-build-lab |
| ADMIN_EMAILS | Optional comma separated administrator email allowlist |
| EMAIL_TRANSPORT | Email mode: log, noop, or resend |
| RESEND_API_KEY and EMAIL_FROM | Required when EMAIL_TRANSPORT is resend |
| CRON_SECRET | Secret used to protect the scheduled email route |
| API_PROXY_TARGET | Optional API address for the Vite development proxy |
| VITE_API_BASE_URL | Optional API address used by the browser |
| VITE_ANALYTICS_ENDPOINT and VITE_ERROR_REPORTING_URL | Optional telemetry endpoints |

Keep credentials in your local environment or deployment secret store. Never commit real keys, database URLs, or participant data.

## Checks

Run the same checks used by continuous integration:

~~~sh
pnpm run test:release
~~~

This runs deployment lint, type checks, unit tests, and production builds. The event isolation test needs a separate disposable database and is skipped unless that database is configured.

## Deployment

The repository includes a Vercel configuration for the web build, API adapter, and scheduled email route. A working deployment also needs PostgreSQL, Clerk, allowed origin settings, and email credentials if email delivery is enabled. Review the operations and production readiness documents before changing a production database or enabling live email.

## License

The project declares the MIT license in its root package manifest. See LICENSE for the license text.
