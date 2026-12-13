# Contributing

Thanks for helping improve the project. For a substantial change, open a GitHub issue first so the maintainers can discuss the scope.

## Changes

* Keep changes focused and explain the user or operator impact.
* Update the relevant documentation when behavior or setup changes.
* Add or update unit tests for logic that can be checked without external services.
* Do not include credentials, database exports, or private participant data.
* Keep database migrations forward only and review them before applying to a live database.

## Before opening a pull request

Use Node 24 or newer and pnpm 10 or newer. From the repository root, install dependencies and run:

~~~sh
pnpm run test:release
~~~

Include a short summary of the change, the checks you ran, and any service setup needed to review it. Database integration checks require a disposable database and should never use production data.
