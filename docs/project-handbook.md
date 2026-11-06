# Family Table: project, development, and production handbook

This is the guide to understanding this repository, changing the app, running it locally, and operating its Cloudflare deployment from a terminal. It assumes you know basic programming but are new to Workers, D1, and the JavaScript tooling around them.

For local containers and running Cloudflare deployment tools inside Docker, use the companion [Docker guide](docker.md). Docker supplies Node/Bun inside the image, so that workflow does not require installing them on your host.

Written against the repository and installed tools on **2026-11-06**. The repository directory is named `sunscreen`; the actual application and Cloudflare Worker are named **Family Table / `family-table`**. Those names do not have to match.

This document describes configuration in the checkout. It does not establish which code is currently deployed, whether Cloudflare Access is configured correctly, or whether GitHub automatic deployment is connected. Use the production inspection commands below to establish live state.

## Contents

1. [What the application does](#1-what-the-application-does)
2. [The architecture and a complete request](#2-the-architecture-and-a-complete-request)
3. [Every tool and why Node is needed](#3-every-tool-and-why-node-is-needed)
4. [How Workers and D1 run locally](#4-how-workers-and-d1-run-locally)
5. [Repository map](#5-repository-map)
6. [Start, stop, build, and preview](#6-start-stop-build-and-preview)
7. [Frontend internals](#7-frontend-internals)
8. [API internals and endpoint reference](#8-api-internals-and-endpoint-reference)
9. [Database structure and persistence](#9-database-structure-and-persistence)
10. [Authentication, membership, and secrets](#10-authentication-membership-and-secrets)
11. [How to make common changes](#11-how-to-make-common-changes)
12. [Database migrations](#12-database-migrations)
13. [Production control from the terminal](#13-production-control-from-the-terminal)
14. [Releases and GitHub automation](#14-releases-and-github-automation)
15. [Backups, transfers, and recovery](#15-backups-transfers-and-recovery)
16. [Testing and debugging](#16-testing-and-debugging)
17. [Replacing D1 or other architectural choices](#17-replacing-d1-or-other-architectural-choices)
18. [Daily workflows and glossary](#18-daily-workflows-and-glossary)

## 1. What the application does

Family Table is a private, shared recipe book and weekly meal planner with a Ukrainian interface.

Implemented features include:

- Create and edit recipes, ingredients, instructions, tags, preparation time, servings, colors, and emoji.
- Search recipe titles and combine search with tag or shared favorite filters.
- Archive recipes while keeping their existing meal-plan references usable.
- Use a cooking view with temporary ingredient checks and quantity scaling.
- Plan breakfast, lunch, and dinner, with multiple entries per meal.
- Add a recipe or a text-only meal; move, resize servings, or delete a plan entry.
- Copy the previous seven-day period into an empty destination period.
- Export recipes and menus as JSON, including archived recipes.
- Sign in through Google using Cloudflare Access, with application-level approval controlled by the owner.

This is **one shared household**, not a service that creates an independent household for each account. The server uses the fixed household ID `family`. Approved members share the same content and editing permissions. Favorites belong to the household, not individual people.

Photos, shopping lists, offline persistence, JSON import, editable household preferences, and a recipe restore screen are not implemented. There is no email notification service or background membership polling. Planning documents describe possible future work; the source code determines current behavior.

## 2. The architecture and a complete request

### Local development

```text
Browser at http://127.0.0.1:5173
  |
  +-- HTML, CSS, frontend TypeScript/JSX --> Vite development server
  |
  +-- /api/... --> Vite proxy --> Wrangler at http://127.0.0.1:8787
                                   |
                                   +-- Worker runtime executes Hono routes
                                   |
                                   +-- env.DB --> local D1 implementation
                                                    |
                                                    +-- SQLite files in .wrangler/state/
```

### Production

```text
Browser at the app's HTTPS hostname
  |
  +-- Cloudflare Access checks sign-in; Google provides identity
        |
        +-- Static paths --> built frontend assets uploaded from dist/
        |
        +-- /api/... --> deployed Worker / Hono
                           |
                           +-- Verify Access JWT and D1 membership
                           |
                           +-- env.DB --> production Cloudflare D1
```

Production does not run the Vite development server. The uploaded frontend is static HTML, CSS, and JavaScript, which executes in the user's browser. The API executes in the Worker. Persistent data lives in D1.

### Example: opening the application

1. The browser loads the frontend and Solid mounts the app into `#root` from `index.html`.
2. `Shell` starts session initialization through `refreshSession(true)`.
3. `src/client/api.ts` sends `POST /api/session/bootstrap` with a JSON body.
4. Locally, Vite forwards that request to port 8787. In production, the same relative path reaches the deployed Worker directly.
5. Middleware checks request properties and establishes identity.
6. Locally, `DEV_AUTH=true` plus a loopback hostname establishes the development owner. Production requires a verified Cloudflare Access token.
7. The bootstrap route inserts or updates the identity's membership in D1 and returns session details.
8. The frontend displays the appropriate access screen or loads the approved member's recipes and menu.

“Bootstrap” here means “initialize the signed-in person's application membership.” It is not a separate service or a database migration.

### Example: saving a recipe

1. `RecipeEditor` collects fields and validates them with the shared Zod recipe schema.
2. New recipes use `POST /api/recipes`; edits use `PUT /api/recipes/:id` with `{ version, recipe }`.
3. The server authenticates the request, checks approved membership, and validates the data again.
4. SQL writes the recipe into D1 using bound parameters. Updates check the previous `version`.
5. The server returns the saved object. The client refreshes its recipe resource.

Client-side validation improves the form experience. Server-side validation protects the database even when someone bypasses the form.

## 3. Every tool and why Node is needed

| Tool or library | Role in this project                                                               | Where it runs                                                                  |
| --------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| JavaScript      | Executable language produced from the frontend and backend source                  | Browser and Worker; tooling processes too                                      |
| TypeScript      | Adds compile-time types; `.tsx` also contains UI markup                            | Checked/transformed during development and build                               |
| Bun             | Installs dependencies and runs scripts/executables                                 | Developer machine or build system                                              |
| Node.js         | Runtime used by development CLIs and Node-based tests                              | Developer machine or build system                                              |
| Vite            | Frontend development server and production frontend bundler                        | Developer machine or build system                                              |
| Solid           | Reactive UI framework                                                              | Browser                                                                        |
| Solid Router    | Maps `/`, `/recipes`, and `/settings` to UI pages                                  | Browser                                                                        |
| Hono            | Routes HTTP requests and runs middleware                                           | Worker; directly invoked in some tests                                         |
| Wrangler        | Cloudflare CLI: local runtime orchestration, deploys, D1 operations, secrets, logs | Developer machine or build system                                              |
| Miniflare       | Implements and coordinates local Cloudflare services                               | Inside the local Wrangler development stack                                    |
| workerd         | Workers execution runtime                                                          | Locally through Wrangler; Workers uses the corresponding runtime on Cloudflare |
| D1              | Managed SQL database accessed through a Worker binding                             | Cloudflare in production; local SQLite-backed implementation in development    |
| Zod             | Runtime validation of incoming data                                                | Browser and Worker                                                             |
| jose            | Verifies signed Access JWTs                                                        | Worker; tests generate and verify test tokens                                  |
| Vitest          | Test runner                                                                        | Node-based test process                                                        |
| Prettier        | Source formatter                                                                   | Developer machine or build system                                              |
| concurrently    | Runs API and frontend development commands together                                | Developer machine                                                              |
| Python 3        | Runs the optional HTTP integration script                                          | Developer machine                                                              |
| Git             | Tracks source history                                                              | Developer machine; optional remote repository                                  |

### Why both Bun and Node?

`bun run dev` means “ask Bun to execute the `dev` script from `package.json`.” It does not guarantee that every child executable uses the Bun runtime.

For example, the installed Wrangler launcher starts with:

```js
#!/usr/bin/env node
```

That line asks the operating system to run it with `node`. Bun normally respects a package executable's Node shebang. See [Bun's script execution documentation](https://bun.sh/docs/cli/run).

There is also an explicit project dependency on Node's built-in SQLite API: `tests/membership.test.ts` imports `DatabaseSync` from `node:sqlite`. It creates an in-memory SQLite database and adapts it to the subset of D1 used by the server. See [Node SQLite documentation](https://nodejs.org/api/sqlite.html).

The installed Wrangler 4.158.0 declares Node `>=22.0.0`. The existing project setup recommends **Node 22.16+ or a newer supported LTS release**, together with Bun. Dependency upgrades can change these requirements. Check the actual installed package's `engines` field and the [Wrangler installation requirements](https://developers.cloudflare.com/workers/wrangler/install-and-update/).

Useful diagnostics:

```sh
node --version
bun --version
bunx wrangler --version
which node
which bun
node -e "const { DatabaseSync } = require('node:sqlite'); console.log(typeof DatabaseSync)"
```

An experimental warning from a Node version about SQLite is different from a missing-module error. The final command should print `function` on a compatible Node installation.

Forcing everything through `bun --bun` is a runtime change that requires verification; it is not this repository's established workflow.

### Does production need Node installed?

The deployed backend runs as a Cloudflare Worker, not a Node server you manage. Node is needed on the computer/build machine running the tools and tests. Your laptop can be switched off after deployment.

Workers has its own runtime and optional Node compatibility APIs. Enabling Node compatibility does not turn a Worker into a conventional Node server. This project's config currently has no `nodejs_compat` flag. See [Workers Node compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/).

### `bun run`, `bunx`, and the lockfile

- `bun install` installs the packages listed in `package.json` using `bun.lock` to resolve versions.
- `bun run check` executes the script named `check` from `package.json`.
- `bunx wrangler ...` executes Wrangler, using the installed local package when available. Install project dependencies first to use the repository's resolved tool version.
- `bun install --frozen-lockfile` refuses an install that would require changing the lockfile. This is useful for repeatable builds.
- `bun.lock` records resolved dependency versions. A range such as `^4.0.0` in `package.json` is not the same as the actual installed version.

There is no requirement to globally install Wrangler. Using the project's dependency keeps commands aligned with its lockfile.

## 4. How Workers and D1 run locally

### What `wrangler dev` does

Wrangler reads `wrangler.jsonc`, bundles the Worker entry point, starts the local Workers runtime, provides configured bindings, and listens on `127.0.0.1:8787`. Local development uses Miniflare and workerd; the Worker itself is not simply running as a Node HTTP server. See [Cloudflare local development](https://developers.cloudflare.com/workers/local-development/).

You do not install Miniflare or workerd as separate application services here. They come through Wrangler's dependency stack.

### What a binding is

A binding is an object or value Cloudflare supplies to your Worker through its environment. It connects code to a resource without embedding credentials in browser code.

In Hono, the environment is available as `c.env`. This code:

```ts
const row = await c.env.DB.prepare(
  'SELECT * FROM recipes WHERE id = ? AND household_id = ?',
)
  .bind(id, c.get('household'))
  .first();
```

uses the `DB` binding. `.bind(...)` fills SQL value placeholders; it is separate from the Cloudflare concept of a resource binding. `.first()` returns one row or `null`; `.all()` returns a result containing `results`; `.run()` executes a statement without requesting a row object in the same way.

Locally, `DB` points to a local D1 implementation. After deployment, the same application code receives the configured remote D1 database.

### What local D1 really stores

Local D1 uses SQLite-backed persistence below `.wrangler/state/`. In the currently installed stack, D1 files are under:

```text
.wrangler/state/v3/d1/miniflare-D1DatabaseObject/
```

The implementation-generated filenames are not names you should depend on. Wrangler commands are the normal interface for choosing and inspecting the configured local database. See [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/).

The SQLite file is real persisted data, not a fresh fake database created on every HTTP request. Stopping the server and restarting it normally preserves content. Deleting `.wrangler/state/` can delete local content and migration history.

Local state is independent of production. A real production database ID in the config does **not** make ordinary `wrangler dev` use production data in this checkout. Remote development modes/bindings can change that behavior, but none are enabled here.

### Local emulation versus production

| Capability                                         | Local setup                                | Production                                |
| -------------------------------------------------- | ------------------------------------------ | ----------------------------------------- |
| API execution                                      | Local workerd through Wrangler             | Cloudflare Worker                         |
| SQL storage                                        | Local SQLite-backed D1                     | Managed Cloudflare D1                     |
| Frontend during development                        | Vite live development server               | Built static assets                       |
| Frontend during `preview`                          | Built assets through local Wrangler        | Built static assets                       |
| Identity                                           | Synthetic local owner with `DEV_AUTH=true` | Google through Access; verified JWT       |
| Membership decisions                               | Local `members` table                      | Production `members` table                |
| Network                                            | Loopback HTTP                              | Public HTTPS hostname protected by Access |
| Distributed infrastructure, quotas, account policy | Not reproduced in full                     | Actual Cloudflare behavior                |

Local development lets you test the application's Worker API and SQL behavior. It does not prove that Google OAuth callbacks, Access policies, real account permissions, deployment settings, or production performance are correct.

### Interpreting your startup output

```text
[api] $ wrangler dev --ip 127.0.0.1 --port 8787
[web] $ vite --host 127.0.0.1
```

`concurrently` prefixes each child process's output. `[api]` is the local backend; `[web]` is the frontend tool. Vite's “ready” message establishes that its server started, not that the database has tables.

“Using secrets defined in `.dev.vars`” means Wrangler loaded local environment values. The hidden value display is normal. “Mode local” identifies the resources used by this session.

### Why both `DB` and `family_table` appear

The current `wrangler.jsonc` contains **two bindings to the same named database and ID**:

- `DB`: used throughout the application and declares `migrations_dir`.
- `family_table`: a second alias; the application source does not use it.

This does not define two application databases. It gives the same resource two environment names. It is redundant configuration, not a requirement of D1. Keep `DB` unless you deliberately update all references; the unused alias can be removed in a reviewed configuration cleanup. This guide does not change it.

### Why changing the database ID can make local data disappear

Local resource identity is influenced by configuration, including the database ID. Changing that identity can select a different local SQLite database. The old database can still exist on disk while the app now opens an empty one.

In the earlier investigation, one local D1 file had both migrations and application tables; a newer file was empty. That supports a resource-identity mismatch, but the generic request log alone does not prove the exact SQL exception. Inspect the active configured database before treating a 500 as a migration problem.

## 5. Repository map

| Path                            | Purpose / when to edit it                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `package.json`                  | Dependencies and runnable scripts                                                  |
| `bun.lock`                      | Resolved dependency versions; commit alongside intentional dependency changes      |
| `index.html`                    | Frontend HTML entry, metadata, root element, module entry                          |
| `vite.config.ts`                | Solid integration, development proxy, strict port selection, frontend target       |
| `tsconfig.json`                 | Strict typechecking and browser/Worker type definitions                            |
| `vitest.config.ts`              | Node test environment and test file selection                                      |
| `wrangler.jsonc`                | Worker name, entry point, assets, compatibility date, D1 bindings                  |
| `.dev.vars.example`             | Template for local-only settings                                                   |
| `.dev.vars`                     | Your ignored local environment settings                                            |
| `src/client/index.tsx`          | Most UI components, page routes, recipe forms, cooking view, planner, settings     |
| `src/client/styles.css`         | Styling, responsive layout, UI colors and typography                               |
| `src/client/api.ts`             | JSON HTTP client and authentication/error handling                                 |
| `src/client/session.ts`         | Shared session state, loading/error state, bootstrap/refresh                       |
| `src/client/Members.tsx`        | Owner membership administration UI                                                 |
| `src/client/TagSelect.tsx`      | Reusable tag selection UI                                                          |
| `src/server/index.ts`           | Request protection, recipe/menu/export routes, global error handling               |
| `src/server/access.ts`          | Environment types, identity verification, membership queries, owner-only routes    |
| `src/shared/model.ts`           | Recipe/menu schemas, inferred types, filters, date and scaling helpers             |
| `src/shared/access.ts`          | Session/member types and membership statuses                                       |
| `src/shared/i18n.ts`            | Ukrainian strings, formatting helpers, validation messages                         |
| `migrations/0001_initial.sql`   | Recipe/menu tables and indexes                                                     |
| `migrations/0002_members.sql`   | Membership table and index                                                         |
| `scripts/seed.sql`              | Optional local samples using `INSERT OR IGNORE`                                    |
| `scripts/test-api.py`           | HTTP integration checks against a running local API                                |
| `tests/*.test.ts`               | Model, API client, access, and membership tests                                    |
| `dist/`                         | Generated frontend build; rebuild rather than edit                                 |
| `.wrangler/`                    | Generated Wrangler state, local databases, and temporary bundles                   |
| `node_modules/`                 | Installed packages; change dependency declarations rather than editing these files |
| `docs/deployment.md`            | Initial Cloudflare/Google/Access provisioning and deployment                       |
| `docs/redeployment.md`          | Routine releases and optional GitHub integration                                   |
| Other planning files in `docs/` | Product direction and earlier implementation plans                                 |

`.gitignore` excludes local databases, `.wrangler/`, `.dev.vars`, dependencies, builds, and `backups/`. Git tracks source and migrations, not your live database contents.

## 6. Start, stop, build, and preview

Run commands from the repository root.

### First local setup

```sh
bun install
```

If `.dev.vars` does not exist, create it from the example:

```sh
cp .dev.vars.example .dev.vars
```

Keep an existing file instead of replacing it. For this local workflow it should contain `DEV_AUTH=true`.

```sh
bun run db:migrate
bun run db:seed
bun run dev
```

The seed step is optional. Open `http://127.0.0.1:5173` in your browser. Leave the process running. Ctrl+C stops the development session; `concurrently -k` keeps the child processes' lifetimes coordinated.

### All project scripts

| Command                | Exact purpose                                           | Production effect                      |
| ---------------------- | ------------------------------------------------------- | -------------------------------------- |
| `bun run dev`          | Start API and frontend development processes together   | None with current local config         |
| `bun run dev:api`      | Wrangler on port 8787                                   | None with current local config         |
| `bun run dev:web`      | Vite on port 5173                                       | None                                   |
| `bun run check`        | `tsc --noEmit`: typecheck without output files          | None                                   |
| `bun run test`         | `vitest run`: execute automated tests once              | None                                   |
| `bun run build`        | Typecheck, then build frontend into `dist/`             | None                                   |
| `bun run db:migrate`   | Apply pending migrations with `--local`                 | None                                   |
| `bun run db:seed`      | Execute `scripts/seed.sql` with `--local`               | None                                   |
| `bun run preview`      | Build, then serve through local Wrangler on 8787        | None with current local config         |
| `bun run deploy`       | Build, then run `wrangler deploy`                       | Publishes the configured Worker/assets |
| `bun run format`       | Format the configured source/test/root files and README | Changes local files                    |
| `bun run format:check` | Check formatting for those paths                        | None                                   |

The formatting scripts do not currently include `docs/*.md`. To check this guide explicitly, use `bunx prettier --check docs/project-handbook.md`.

### Development versus build versus preview

- **Development:** Vite transforms frontend source on demand and updates the browser as you edit. Wrangler separately reloads backend changes.
- **Build:** `tsc` checks types; Vite generates optimized frontend files. Wrangler bundles the server separately when developing/deploying it. `dist/` is not the compiled API server.
- **Preview:** stop the existing development processes, run `bun run preview`, then open `http://127.0.0.1:8787`. This exercises built assets and API at one local origin, closer to deployment routing. It still uses local D1 and local authentication.

If Vite reports a port conflict, stop the previous session. `strictPort: true` prevents silently changing the frontend port and breaking the assumptions in origin checks.

## 7. Frontend internals

### Pages and state

The router at the bottom of `src/client/index.tsx` defines:

| URL           | Component      |
| ------------- | -------------- |
| `/`           | `WeekPage`     |
| `/recipes`    | `RecipesPage`  |
| `/settings`   | `SettingsPage` |
| Anything else | `NotFound`     |

`Shell` provides the common layout and session gate. `AccessScreen` displays sign-in, pending, rejected, revoked, and configuration/error states.

Solid's `createSignal` stores reactive values, such as a form field or selected recipe. `createResource` loads asynchronous data and exposes refresh/loading behavior. `Show` and `For` render conditions and collections. The shared recipe resource fetches only when the current session is approved and clears its data when access is lost.

Browser state is not the durable source of recipes. Forms, selected filters, cooking checkboxes, and temporary serving changes live in memory. Refreshing a page can discard unsaved state. Saved recipes and menus come back from D1.

### HTTP client

Call `api('/recipes')`, not `api('/api/recipes')`: the wrapper prepends `/api`. A body is JSON-serialized and gets a JSON content type. Errors become `ApiError` values carrying status and optional machine-readable codes.

The client treats redirects and non-JSON responses as authentication problems. That is intentional: an expired Access session may return login HTML instead of the expected JSON API response. Session code clears protected UI data or moves back to the membership gate when access fails.

### Text and dates

Most interface text goes through `t(...)` and helpers in `src/shared/i18n.ts`. English-looking keys in code map to Ukrainian UI strings. Changing those strings does not translate existing recipes in D1.

Date keys are calendar strings such as `2026-11-06`. `dateKey`, `addDays`, and `monday` implement local calendar handling; week calculations start on Monday. Avoid replacing them with UTC slicing without checking timezone behavior. Ingredient quantities use Ukrainian number formatting and at most two fraction digits.

## 8. API internals and endpoint reference

### Request pipeline

`src/server/index.ts` creates a Hono app. Its middleware and `configureAccess()` establish this sequence:

1. Set API response headers, including `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
2. For mutations, check origin, cross-site fetch metadata, JSON content type, and declared body size.
3. Enforce a 65,536-byte body limit.
4. Establish a local or cryptographically verified production identity.
5. Handle session inspection/bootstrap routes before requiring approved membership.
6. For family-data routes, read the current D1 membership and require `approved`.
7. Require owner identity for membership administration.
8. Validate route input, execute SQL scoped to the household, and return JSON.

The API is same-origin by design. There is no general cross-origin CORS setup. Locally, mutation origin checks allow the two explicit development origins on port 5173 when development authentication applies. Missing browser origin headers do not bypass authentication or membership checks.

### Endpoints

Paths below include the full `/api` prefix.

| Method and path                                 | Access                 | Input / behavior                                                                                                        |
| ----------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET /api/session`                              | Authenticated identity | Read session; does not register an identity                                                                             |
| `POST /api/session/bootstrap`                   | Authenticated identity | JSON `{}`; idempotently initialize membership and return session                                                        |
| `GET /api/members`                              | Approved owner         | List household members                                                                                                  |
| `PATCH /api/members/:id`                        | Approved owner         | `{ version, status }`; status is `approved`, `rejected`, or `revoked`                                                   |
| `GET /api/recipes`                              | Approved member        | Up to 1,000 active recipes ordered by title                                                                             |
| `GET /api/recipes/:id`                          | Approved member        | Fetch one recipe, including an archived one                                                                             |
| `POST /api/recipes`                             | Approved member        | Recipe input object; returns saved object with HTTP 201                                                                 |
| `PUT /api/recipes/:id`                          | Approved member        | `{ version, recipe }`; replace editable content of an active recipe                                                     |
| `PATCH /api/recipes/:id`                        | Approved member        | `{ version, favorite? , archived? }`; at least one change required                                                      |
| `GET /api/menu?start=YYYY-MM-DD&end=YYYY-MM-DD` | Approved member        | Inclusive date bounds; validates chronological order and a difference of at most 31 days                                |
| `POST /api/menu`                                | Approved member        | `{ date, meal, recipeId, text, servings }`; returns `{ id }` with HTTP 201                                              |
| `PATCH /api/menu/:id`                           | Approved member        | `{ version, date, meal, servings }`; existing recipe/text association is not editable here                              |
| `DELETE /api/menu/:id`                          | Approved member        | JSON `{ version }`; returns `{ ok: true }`                                                                              |
| `POST /api/menu/copy`                           | Approved member        | `{ start }`; copy the preceding seven days into the seven-day period beginning at `start`, only if destination is empty |
| `GET /api/export`                               | Approved member        | JSON format version 1 with raw household recipe/menu rows                                                               |

There is no implemented `DELETE /api/recipes/:id`. Use archiving. Unknown API routes return a JSON 404 after applicable access checks.

### Input contracts

Recipe input contains `title`, `description`, `servings`, `minutes`, `emoji`, `color`, `tags`, `ingredients`, `steps`, and `source`. Ingredient objects contain `name`, nullable numeric `quantity`, and `unit`.

Key limits in `src/shared/model.ts` include title 120 characters, description 1,000, 1–100 integer servings, 0–1,440 minutes, up to 12 tags, 1–100 ingredients, and 1–60 instructions. Emoji and colors come from fixed enums. A source is empty or begins with HTTP/HTTPS. Read the schema before adding form fields or changing allowed values.

Menu meals are `breakfast`, `lunch`, or `dinner`. An entry needs a recipe ID or nonempty meal text, and servings between 0.25 and 100. A newly selected recipe must exist in the household and be active.

### Errors and version conflicts

| Status | Typical meaning here                                               |
| ------ | ------------------------------------------------------------------ |
| 400    | Validation, malformed JSON, invalid date, unavailable recipe       |
| 401    | Missing, expired, or invalid Access identity                       |
| 403    | Membership required, owner required, or disallowed request origin  |
| 404    | Missing recipe or route                                            |
| 409    | Stale version, owner protection, or copy-week precondition failure |
| 413    | Request body too large                                             |
| 415    | Mutation did not send JSON content type                            |
| 500    | Unexpected server/database failure                                 |
| 503    | Production authentication settings missing or invalid              |

Updates use optimistic concurrency: the client sends the row version it read; SQL updates only if that version still matches and increments it. A stale edit fails instead of silently overwriting another person's save. Refresh the data and reapply the intended change.

## 9. Database structure and persistence

### Tables

| Table           | Important columns                                                                                    | Purpose                                 |
| --------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `recipes`       | `id`, `household_id`, `title`, `data`, `favorite`, `archived_at`, `version`, timestamps              | Recipe content and metadata             |
| `menu_entries`  | `id`, `household_id`, `date`, `meal`, `recipe_id`, `text`, `servings`, `version`                     | Planned meals                           |
| `members`       | `id`, `household_id`, `issuer`, `subject`, `email`, `status`, `version`, decision/request timestamps | Membership and approval                 |
| `d1_migrations` | Wrangler-maintained migration history                                                                | Which migration files have been applied |

Recipe details are serialized JSON in `recipes.data`; `title` is also stored separately for sorting. Changing a title through SQL requires keeping these representations consistent. API updates do that together.

Tags and ingredients are inside recipe JSON, not separate relational tables. There is no ORM or query builder; the backend uses handwritten SQL.

`menu_entries.recipe_id` references `recipes.id`. The API adds household checks to reads and writes. Archiving sets `archived_at` rather than deleting the row, so previous meal plans still resolve their recipe. Meal plans reference the current saved recipe; they do not store an immutable historical recipe snapshot.

Membership is unique by `(household_id, issuer, subject)`. Email is normalized and is used for owner comparison, but identity uniqueness is not based solely on an email string.

### Where things are saved

| Item                               | Storage                                         | Included by ordinary Git commit? |
| ---------------------------------- | ----------------------------------------------- | -------------------------------- |
| App source and migrations          | Repository                                      | Yes, when staged/committed       |
| Installed dependencies             | `node_modules/`                                 | No                               |
| Built frontend                     | `dist/`                                         | No                               |
| Local recipes, menus, members      | `.wrangler/state/` SQLite files                 | No                               |
| Production recipes, menus, members | Cloudflare D1                                   | No                               |
| Local environment values           | `.dev.vars`                                     | No                               |
| Production runtime secrets         | Cloudflare Worker configuration                 | No                               |
| SQL backups                        | Chosen output path, normally ignored `backups/` | No                               |
| Unsaved browser edits              | Browser process memory                          | No                               |

Deploying new code does not copy local content, clear production tables, or apply SQL migrations. These are separate operations.

## 10. Authentication, membership, and secrets

### The two production gates

**Cloudflare Access establishes who you are.** Google authenticates the person; Access protects the hostname and supplies a signed JWT assertion to the backend.

**Family Table decides whether that identity may use the household.** The Worker verifies the assertion, then checks the `members` table. A person can successfully sign in with Google and still be pending or revoked in the app.

The backend uses `jose` to verify an RS256 JWT with the configured Access issuer, audience, and public keys. It checks for a subject and a valid email. It does not trust a user-supplied email field as proof of identity.

The Access application should protect the whole hostname, use the Google login method, and let intended Google users reach the application's membership gate. See [the deployment guide](deployment.md#5-protect-the-entire-app-with-access) for the actual setup sequence.

### Membership lifecycle

- Before bootstrap, an identity can be `unregistered`.
- Bootstrap creates the configured owner's membership as `approved`; other identities begin `pending`.
- The owner can approve, reject, or revoke other members.
- Repeated bootstrap does not reset a rejected or revoked ordinary member to pending/approved.
- Every protected family-data request rereads membership. Revocation affects subsequent requests even if the Access session is still valid.
- The configured owner cannot be revoked through the membership endpoint. Ownership is determined by `OWNER_EMAIL`, not “who signed in first.”

### Local identity

Local authentication requires **both** `DEV_AUTH === 'true'` and a request hostname of `localhost` or `127.0.0.1`. It creates the identity `family@localhost`, issuer `local://development`, subject `local-owner`, with owner privileges. It still needs the local `members` table to persist bootstrap.

Google and Access are not emulated during this workflow. Never configure `DEV_AUTH` on the production Worker; it is a development setting, not a production login mechanism.

### Configuration values

| Value                          | Where to configure                                | Meaning                                                                           |
| ------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `DEV_AUTH`                     | Local `.dev.vars` only                            | Enables the loopback development identity                                         |
| `ACCESS_TEAM_DOMAIN`           | Production Worker secret in the existing workflow | Access team hostname, e.g. `your-team.cloudflareaccess.com`, without a URL scheme |
| `ACCESS_AUD`                   | Production Worker secret                          | Audience of the Access application protecting this app                            |
| `OWNER_EMAIL`                  | Production Worker secret                          | Google email to recognize as household owner                                      |
| Google OAuth client ID/secret  | Cloudflare Access identity-provider settings      | Access's Google integration, not app recipe storage                               |
| Cloudflare CLI login/API token | Local CLI auth or build system                    | Authority to deploy/manage Cloudflare resources                                   |
| D1 database ID                 | `wrangler.jsonc`                                  | Resource identifier, not a database password                                      |

The team domain and AUD are identifiers, though this project stores them through the secrets workflow for consistency. Browser code does not need these runtime settings. Do not put private values into `VITE_*` variables: frontend build variables can be embedded in publicly downloadable JavaScript.

### Understanding `wrangler.jsonc`

- `name: "family-table"` selects the Worker used by deployment and management commands.
- `main: "src/server/index.ts"` selects the server entry point.
- `compatibility_date` selects Workers compatibility behavior; it is not a Node version or deployment timestamp.
- `assets.directory: "./dist"` selects the built frontend upload.
- `assets.binding: "ASSETS"` exposes an asset service binding. This source relies on configured asset routing rather than manually calling `env.ASSETS.fetch()`.
- `not_found_handling: "single-page-application"` lets frontend route URLs fall back to the application HTML.
- `run_worker_first` ensures `/api` and `/api/*` go through the Worker rather than becoming frontend HTML fallbacks.
- `d1_databases` maps environment binding names to database resources.
- `keep_vars: true` preserves dashboard-managed ordinary variables during deployment; secrets have their own lifecycle.

The current config already contains a non-placeholder database ID. That establishes the target configured in this checkout, not proof of live deployment health. The earlier README placeholder statement predates this configuration.

## 11. How to make common changes

### A. Change colors, spacing, typography, or layout

1. Run `bun run dev` and open port 5173.
2. Edit `src/client/styles.css`; inspect the affected component in `src/client/index.tsx` if markup must change.
3. Check phone and desktop widths, dialogs, focus states, and long Ukrainian text.
4. Run `bun run check` and `bun run build`; deploy when ready.

No database migration is required for styling. Change source files, not generated CSS under `dist/`.

### B. Change text or branding

Edit translations/formatting in `src/shared/i18n.ts`, markup in the relevant component, and HTML metadata in `index.html` as appropriate. Search for a visible phrase or its English key with `rg`:

```sh
rg -n 'Our little kitchen|brandMonogram' src index.html
```

UI translations affect rendered text only. Recipe titles/descriptions already saved in D1 remain user data. A display-name change does not require renaming the Worker or database.

### C. Change allowed recipe emoji or colors

Update the enums in `src/shared/model.ts`, corresponding editor options in `RecipeEditor`, art rendering and CSS, and any labels in `i18n.ts`. Keep existing stored enum values supported unless you also plan a data migration.

### D. Add a recipe field: worked example

Suppose you want an optional `notes` text field.

1. In `recipeSchema`, add `notes: z.string().trim().max(2000).default('')`.
2. Add `notes: ''` to the editor's `blank` object.
3. Initialize older recipes with an empty notes value when editing; older saved JSON will not automatically acquire new properties on reads.
4. Add a controlled textarea in `RecipeEditor` and include the value in the object validated/sent on save.
5. Display notes in `RecipeDetail`, handling missing older values as `''`.
6. Update affected test fixtures and check old recipes as well as new ones.

Because recipe input is stored in the JSON `data` column, this particular field can be added without a table migration. A default in the input schema supplies a value when parsing input; it does not rewrite old database rows or prove every old response contains the field. If you need SQL filtering/indexing on the field, consider a column/index migration and update the serializer/query logic deliberately.

### E. Add a backend endpoint

For a household statistics endpoint, add a route in `src/server/index.ts` **before the catch-all API 404 handlers**:

```ts
app.get('/api/stats', async (c) => {
  const result = await c.env.DB.prepare(
    'SELECT count(*) AS total FROM recipes WHERE household_id = ? AND archived_at IS NULL',
  )
    .bind(c.get('household'))
    .first<{ total: number }>();
  return c.json({ activeRecipes: result?.total ?? 0 });
});
```

At that location it inherits the existing identity and approved-membership middleware. Call it from the browser with `api<{ activeRecipes: number }>('/stats')`. For an owner-only operation, add an explicit owner check; hiding the UI button is insufficient authorization.

### F. Add a frontend page

Create a component, register a `<Route>` near the bottom of `index.tsx`, and add navigation through Solid Router's `<A>`. Fetch protected data through `api()`, expose loading/error states, and keep the page under the session gate. No server page renderer is needed for a normal frontend-only route.

### G. Add a table or relational feature

For something like a shopping list, create a new migration, define shared validation/types, add household-scoped server routes, then add UI. Include a concurrency strategy if multiple family members can edit the same item. Follow the migration/release sequence below.

### H. Change a port

Ports are related across files:

- API port: `dev:api` and `preview` scripts, Vite proxy target, and Python integration script base URL.
- Frontend port: Vite server settings and the explicit allowed development origins in `src/server/index.ts`.

Change all relevant references together. The bind address `127.0.0.1` intentionally limits local service exposure. LAN access needs a deliberate authentication/origin setup because the current bypass is loopback-only.

### I. Change dependencies

Edit package versions deliberately, run `bun install`, review `package.json` and `bun.lock`, then run checks and build. Do not delete the lockfile as routine troubleshooting; that can change many packages at once. Use installed tool help after a Wrangler upgrade because command flags and supported Node versions may change.

### J. Change ownership, domain, or household behavior

- Ownership: update `OWNER_EMAIL` through the production secrets workflow; have the new owner sign in/bootstrap. Review and revoke the previous owner's ordinary membership if appropriate. Changing the variable does not automatically erase their approved membership row.
- Public hostname: configure the Worker route/domain and corresponding Access application; ensure its AUD/settings match. A domain change is separate from renaming the Worker.
- Multiple households or private favorites: this is a data/authorization feature, not a text substitution. Replace the fixed `family` mapping with an authenticated household selection/membership model and update all queries, constraints, and tests.

## 12. Database migrations

A migration is a versioned SQL file that changes database structure or transforms existing data. A seed inserts example content. A deployment publishes code. These are three separate tasks.

### Current migrations

1. `0001_initial.sql`: recipes, meal entries, constraints, and indexes.
2. `0002_members.sql`: membership records and index.

Wrangler records applied files in `d1_migrations`. Do not edit an already applied migration expecting Wrangler to run it again. Add a new file. See [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/).

### Create and test a new migration

```sh
bunx wrangler d1 migrations create family-table add_recipe_category
```

Edit the newly created numbered SQL file. For example, an additive column might be:

```sql
ALTER TABLE recipes ADD COLUMN category TEXT NOT NULL DEFAULT '';
```

This is an example, not a feature already added by this handbook. Updating a table does not automatically update the app's API, serializer, forms, or export interpretation.

```sh
bunx wrangler d1 migrations list family-table --local
bun run db:migrate
bun run check
bun run test
bun run build
```

The membership test currently loads **the first two SQL files explicitly** rather than discovering the directory. If new server behavior relies on a third migration, update test database setup to apply it too. Otherwise local integration may pass while isolated tests use an outdated schema, or the reverse.

### Apply to production

Keep new code off the automatic production branch until required schema is ready. First back up the destination database using the backup procedure below, then:

```sh
bunx wrangler d1 migrations list family-table --remote
bunx wrangler d1 migrations apply family-table --remote
```

These target the real configured D1 database. For additive compatible changes, apply the migration while old code still works, then deploy new code. For breaking changes, stage the transition: add new storage, deploy compatible readers/writers, backfill, verify, and remove old storage in a later release. A code rollback cannot reverse a database migration.

## 13. Production control from the terminal

### What is being controlled

Wrangler calls Cloudflare management APIs using your CLI login or API token. There is no VPS here to SSH into and no persistent Node process to restart. You publish Worker versions, change configuration/secrets, inspect logs, and run D1 operations.

The production frontend is static output plus the Worker API and D1 database. Google identity-provider configuration and Access policies are separate account resources; the existing project config does not manage them as infrastructure code. Use the dashboard setup in `deployment.md`, or explicitly develop a Cloudflare API/Terraform workflow if you want those resources managed from code.

### Targeting rules

1. Run from the repository root or pass the intended `--config` file.
2. `name` in `wrangler.jsonc` identifies the Worker. The database binding/ID selects the database.
3. Use explicit `--local` or `--remote` for D1 operations that support them.
4. Worker commands such as `deploy`, `secret put`, and `rollback` affect Cloudflare without a D1-style `--remote` flag.
5. `--env production` means a **named Wrangler environment**, not a generic “use the cloud” switch. This checkout does not define named staging/production environments.

### Identify the account and resources — read-only

```sh
bunx wrangler whoami
bunx wrangler d1 list
bunx wrangler d1 info family-table
bunx wrangler deployments list
bunx wrangler versions list
bunx wrangler secret list
```

These inspect account/resource metadata. `secret list` lists names, not plaintext secret values. If you are not logged in, run `bunx wrangler login` and complete the browser authentication flow. If you have several accounts, confirm the intended one and configure its `account_id` when needed.

For automation, Wrangler supports API-token authentication, commonly `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the build environment. Use a token scoped to the resources/operations the automation needs, stored in the build system's secret storage. This app's `OWNER_EMAIL` is not a Cloudflare deployment credential.

### Inspect production data — read-only SQL

```sh
bunx wrangler d1 execute family-table --remote --command="SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
bunx wrangler d1 execute family-table --remote --command="SELECT count(*) AS total FROM recipes WHERE archived_at IS NULL"
bunx wrangler d1 execute family-table --remote --command="SELECT status, count(*) AS total FROM members GROUP BY status"
bunx wrangler d1 migrations list family-table --remote
```

Use `--local` instead to inspect the development database. SQL through Wrangler is an administrative database operation: it bypasses the application's membership middleware. The logged-in Cloudflare account's permissions authorize it.

Reference: [D1 Wrangler commands](https://developers.cloudflare.com/d1/wrangler-commands/).

### Stream production Worker logs — read-only

```sh
bunx wrangler tail
```

Keep it running while reproducing a request, then Ctrl+C to stop viewing. Stopping `tail` does not stop the deployed application. Local Worker output already appears in the `bun run dev` terminal.

This project's error handler currently logs only `Request failed`, method, and path. A tail may therefore show the generic 500 without its underlying SQL exception. See debugging below. Use the dashboard for request/error/CPU analytics and D1 storage/read/write metrics; this checkout has no custom monitoring dashboard or configured retention pipeline.

### Publish an app update — changes production

```sh
bun run check
bun run test
bun run format:check
bun run deploy
```

`deploy` already invokes `build`. It publishes source from your working directory, including uncommitted edits; it does not require a Git commit. Confirm the files you intend to ship first. It does not run tests or formatting checks automatically and does not apply migrations.

### Change a runtime secret — changes production

```sh
bunx wrangler secret put ACCESS_TEAM_DOMAIN
bunx wrangler secret put ACCESS_AUD
bunx wrangler secret put OWNER_EMAIL
```

Enter each value at Wrangler's prompt. Treat these as live configuration changes; the normal `secret put` workflow updates the deployed Worker configuration. Local `.dev.vars` is not a production secrets upload file.

For an obsolete secret you have deliberately decided to remove:

```sh
bunx wrangler secret delete OBSOLETE_SECRET_NAME
```

Removing a required auth setting can make the API return 503. Review the actual target/name before running it. `ALLOWED_EMAILS` is obsolete in this membership-based version.

### Roll back code — changes production

```sh
bunx wrangler versions list
bunx wrangler rollback PREVIOUS_COMPATIBLE_VERSION_ID
```

Replace the placeholder with an inspected compatible version. A Worker rollback does not roll back D1 data/schema or unrelated Access settings. Configuration/binding compatibility matters too. Do not restore an old authorization model that predates membership enforcement.

If GitHub auto-deployment is enabled, follow the emergency rollback with a source fix/revert so the next automated build does not publish the broken state again.

### Discover exact commands for the installed tool

```sh
bunx wrangler --help
bunx wrangler d1 --help
bunx wrangler d1 execute --help
bunx wrangler d1 export --help
bunx wrangler secret --help
bunx wrangler rollback --help
```

Help commands do not deploy the app. They are the first place to check version-specific flags. The [Wrangler command reference](https://developers.cloudflare.com/workers/wrangler/commands/) provides the broader command index.

## 14. Releases and GitHub automation

### Source changes versus data changes

| Change                               | Needed                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| UI wording, CSS, frontend logic      | Test/build/deploy                                                                  |
| API behavior using existing schema   | Test/build/deploy                                                                  |
| New database column/table/index      | New migration, local verification, backup, production migration, compatible deploy |
| Recipe edited in production UI       | Already saved in production D1; no code deployment                                 |
| Membership approved in production UI | Already saved in production D1; no code deployment                                 |
| Local recipe edited                  | Local data only; no automatic production transfer                                  |
| Production runtime secret changed    | Wrangler secret operation; source rebuild usually not needed for that value        |

### Manual release

```sh
bun install --frozen-lockfile
bun run check
bun run test
bun run format:check
bun run deploy
bunx wrangler deployments list
```

Check the printed app URL in a browser, verify the changed feature and saved data, and inspect errors if needed. An actual production login check requires the configured Google/Access accounts.

### GitHub release

GitHub is optional. A Git push stores source remotely; it deploys only if Cloudflare Workers Builds or another deployment system is connected.

The existing [redeployment guide](redeployment.md#connect-github-once) describes the recommended one-time setup. Its build command installs with the lockfile, checks types/tests/formatting, and builds; its deploy command runs `bunx wrangler deploy`. Migrations remain an explicit production operation.

When connected, the usual flow is: edit on a branch, validate, commit, review/merge into the configured production branch, watch the Cloudflare build/deployment, then check the app. Choose one normal deployment path to keep source and live state understandable.

### Staging is a future configuration task

There is currently no separately configured staging environment. To add one, provide a separate Worker target, D1 database, Access application/configuration, and matching secrets. A frontend preview URL pointing at production D1 is not isolated staging. Protect alternate hostnames and previews as deliberately as the main app.

## 15. Backups, transfers, and recovery

### A code backup is not a data backup

Git history can recover committed source. It cannot recover deleted production recipes. Worker version rollback can restore code. It cannot reverse SQL writes. Keep database exports separately from source history.

### Export production SQL — reads production, writes a local file

```sh
mkdir -p backups
backup_stamp=$(date -u +%Y%m%dT%H%M%SZ)
bunx wrangler d1 export family-table --remote --output="backups/production-${backup_stamp}.sql"
```

Use a fresh filename for each backup. Confirm the command succeeded and the file exists before a risky operation. SQL exports can include private recipes and membership details. `backups/` is ignored by Git; maintain a separate private backup copy if machine loss is in scope.

### Export local data

```sh
local_backup_stamp=$(date -u +%Y%m%dT%H%M%SZ)
bunx wrangler d1 export family-table --local --output="backups/local-${local_backup_stamp}.sql"
```

Create `backups/` first if needed. For a full local snapshot outside Wrangler, stop the local processes before copying SQLite state; copying only a live main SQLite file can omit write-ahead-log changes. Prefer supported exports for normal transfers.

### JSON export versus SQL backup

The app's Settings export includes household recipes and menus in JSON format version 1, with export metadata. It excludes membership and migration history. Recipe rows contain JSON text in their `data` field, reflecting the storage format.

There is no JSON importer. A SQL export is better suited to database recovery; JSON is useful for portability or building a future importer. The two export queries run separately, so the app's JSON export is not a promised single transactional snapshot across concurrent edits.

### Transfer local content to production

Follow [the reviewed transfer sequence](deployment.md#8-optional-copy-existing-local-recipes-and-menus). It backs up production, verifies empty destination recipe/menu tables, exports data-only tables, imports recipes before menus, and checks counts.

Do not transfer local `members` rows or `d1_migrations` as ordinary family content. Development identity records do not establish production Google memberships. Do not point the app at a new database merely to move content unless you are deliberately replacing its resource.

### Recover production data

Two approaches are available:

1. Restore a reviewed SQL backup into a deliberately prepared fresh D1 database, verify schema/content and migrations, then update the configured bindings and deploy compatible code.
2. Use D1 Time Travel if the desired recovery point is available for the database/account. Inspect recovery information before issuing a restore; restoring affects database state for all users.

Start with read-only inspection:

```sh
bunx wrangler d1 time-travel info family-table
bunx wrangler d1 time-travel restore --help
```

Choose a recovery point and restoration procedure based on the incident. Time Travel availability/retention depends on current service terms; verify the [D1 recovery documentation](https://developers.cloudflare.com/d1/reference/time-travel/). Do not blindly execute a full schema export over an occupied database: existing tables/rows can conflict, and an import is not automatically a safe merge.

### Recover local state after a database-ID change

1. Stop local development and preserve `.wrangler/state/` before deleting or renaming anything.
2. Inspect the active database through `wrangler d1 execute ... --local`.
3. Check Git/config history for changes to the database identity or persistence path.
4. If old data is needed, recover/export from the correct old local resource or a backup into a deliberate destination. Inspect counts first.
5. Apply migrations to the active resource and restart.

Simply applying migrations creates the missing schema; it does not bring recipes from an older local file into the newly selected one.

## 16. Testing and debugging

### Verification layers

| Check                                 | What it establishes                                          | What it does not establish                         |
| ------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------- |
| `bun run check`                       | TypeScript consistency                                       | Runtime correctness or valid production settings   |
| `bun run test`                        | Automated model, API client, access, and membership behavior | Real Google integration or deployed infrastructure |
| `bun run build`                       | Typecheck and frontend production bundle succeed             | All backend routes work on production              |
| `bun run format:check`                | Formatting of configured paths                               | Functional correctness                             |
| `python3 scripts/test-api.py`         | HTTP behavior against the actual running local Worker/D1     | Production credentials, Access policy, or quotas   |
| `bun run preview` plus browser checks | Built asset routing, UI and API together locally             | Actual production identity/provider setup          |
| Production browser check and logs     | Behavior of the deployed account/configuration               | A replacement for backups or automated tests       |

Tests run through Vitest in a Node environment. Membership tests use a fresh in-memory SQLite database, load migrations, provide a small D1-shaped adapter, and use locally signed test JWTs. They do not contact Google or modify production D1. There is no Playwright/browser test suite configured here.

### Optional local HTTP integration test

With `bun run dev` or `bun run dev:api` running in another terminal:

```sh
python3 scripts/test-api.py
```

The script targets `127.0.0.1:8787` and verifies it is development before mutations. It creates a temporary recipe, exercises versions, favorites, archive behavior, export, and future-dated meal operations. It removes its meal entries and leaves the temporary recipe archived. It therefore **does mutate local persistent data**, rather than being a read-only health check.

### Diagnose the bootstrap 500

Inspect the configured local schema:

```sh
bunx wrangler d1 execute family-table --local --command="SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
bunx wrangler d1 migrations list family-table --local
```

If `members` is missing, apply migrations:

```sh
bun run db:migrate
```

Then retry bootstrap locally:

```sh
curl -i http://127.0.0.1:8787/api/session/bootstrap \
  -H 'Content-Type: application/json' \
  --data '{}'
```

That POST initializes/updates the local owner membership. It should return JSON with approved owner status when local authentication and schema are correct. It is not a production bootstrap command.

If schema is present and it still fails, inspect the exception rather than repeatedly rerunning migrations. `app.onError` currently suppresses the exception details in its console log. During a focused local investigation, temporarily logging the error object there can reveal the actual SQL/runtime failure. Keep the browser response generic, inspect logs for private content, and remove overly broad logging after diagnosis.

### Troubleshooting map

| Symptom                                   | First checks                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Vite is ready but the page shows an error | Inspect `/api/session/bootstrap` in browser Network tools and backend output                            |
| Local bootstrap is 500                    | Active local schema/migrations; correct database identity; underlying exception                         |
| Local API is 503                          | `.dev.vars` loaded, value exactly `true`, loopback hostname; otherwise production settings are required |
| `node:sqlite` missing                     | Node version and which executable runs Vitest                                                           |
| Port 5173 or 8787 occupied                | Another development process is still running                                                            |
| API returns HTML                          | Wrong route/proxy, asset fallback, or Access login response                                             |
| Mutation is 415                           | Send JSON and the JSON content type, including DELETE bodies                                            |
| Mutation is 403                           | Origin/fetch metadata or membership/owner error code                                                    |
| Update is 409                             | Refresh stale version; inspect copy-week preconditions or owner protection                              |
| Production is empty after deployment      | Local content was never automatically transferred                                                       |
| Production API is 503                     | Required auth settings and deployed target                                                              |
| Google redirects repeatedly / 401         | Access issuer, AUD, hostname, session, and OAuth setup                                                  |
| Approved user still sees pending          | Refresh status/list; verify account and configured production DB                                        |
| User revoked in UI still sees old content | Already rendered browser data can remain visible; subsequent API requests must be denied                |
| UI source edits do not appear in preview  | Rebuild; `preview` serves generated assets                                                              |
| Git push succeeds but app is unchanged    | Check whether Builds is connected and whether deployment succeeded                                      |

For detailed Google/Access setup errors, use [deployment troubleshooting](deployment.md#troubleshooting).

## 17. Replacing D1 or other architectural choices

You can change the stack. The current dependencies are implementation choices, not requirements of a recipe planner. Distinguish a database adapter change from a hosting/runtime change.

### Keep Workers and D1

This is the least code change. Keep local Wrangler/D1 for runtime fidelity, automate or document migration setup, and improve diagnosis of unexpected errors. There is no separate PostgreSQL daemon or Docker container to operate locally.

### Plain SQLite locally, D1 in production

Possible, but not currently configured. You would:

1. Extract a database interface around the methods the application actually needs.
2. Add a Node/Bun HTTP entry point for the Hono app.
3. Supply a persistent SQLite connection through an adapter instead of a D1 binding.
4. Implement compatible prepared-statement/result/error semantics and a migration runner.
5. Provide local replacements for runtime bindings/assets and environment setup.
6. Keep a Wrangler integration path to verify the deployed Worker contract.

The in-memory test adapter is a useful starting example, not a complete production SQLite server. Avoid pointing a separate SQLite process at Wrangler's active internal database files as an unofficial replacement binding.

### Plain SQLite locally and in production

Use a conventional Bun/Node server with a persistent disk or volume. Hono, the frontend, shared schemas, and much SQL can remain useful, but you need a server entry point, database adapter, static hosting/reverse proxy setup, deployment process, backups, and a deliberate identity/access setup.

A Cloudflare Worker does not give this project a conventional durable server disk for its own arbitrary SQLite database file. Moving to plain file-backed SQLite therefore changes the hosting design. It can be an excellent small-app design when a single persistent server is what you want to operate.

### PostgreSQL

Postgres requires a database service plus connection/authentication management. Replace the D1 API calls and revise SQLite-specific SQL: `?` placeholders, `strftime`, SQLite date functions, `randomblob`, JSON handling, and migration details. Preserve concurrency and household authorization checks.

Workers can connect to PostgreSQL through supported drivers and Hyperdrive. That lets you keep Workers, but the database remains a separately provisioned service. See [Cloudflare's PostgreSQL integration](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/).

For this app's present scope, PostgreSQL is an architectural preference rather than a requirement established by the feature set. It will not eliminate schema migrations or the need to distinguish local and production data.

### Other replaceable choices

| Choice                  | Possible change                | Main work involved                                                                          |
| ----------------------- | ------------------------------ | ------------------------------------------------------------------------------------------- |
| Bun as package manager  | npm/pnpm                       | Replace lockfile/workflow deliberately; update scripts/docs/CI                              |
| Handwritten SQL         | ORM/query builder              | Model existing schema, choose migration ownership, preserve SQL behavior                    |
| Solid                   | Another frontend framework     | Rewrite UI/state; API contracts can remain                                                  |
| Access/Google           | Another auth system            | Replace identity verification and login/logout UX while preserving membership authorization |
| One household           | Multiple households            | New membership/ownership model and authorization across every data operation                |
| Shared favorites        | Per-user favorites             | Add user-specific storage and API semantics                                                 |
| No images               | Recipe photos                  | Add object storage/upload rules, metadata, UI, and access checks                            |
| Two development servers | Integrated development tooling | Revise Vite/Worker setup and verify routing, auth, assets, and bindings                     |

## 18. Daily workflows and glossary

### Work on the app locally

```sh
bun install
bun run db:migrate
bun run dev
```

Open port 5173, edit source, and save through the app to test persistence. Re-run migrations when new SQL files arrive. Seed only when you want sample data.

### Finish a change

```sh
bun run check
bun run test
bun run format:check
bun run build
git status
git diff
```

Review changed behavior in the browser. For a docs-only change, check links, commands, and formatting rather than running unrelated application tests.

### Inspect production without changing it

```sh
bunx wrangler whoami
bunx wrangler deployments list
bunx wrangler d1 info family-table
bunx wrangler d1 migrations list family-table --remote
bunx wrangler tail
```

The final command stays running until Ctrl+C. None of these commands is a deployment or database restore.

### Vocabulary

| Term                   | Meaning here                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| Runtime                | The program/environment executing JavaScript, such as browser, Node, Bun, or workerd                       |
| Worker                 | Deployed request-handling backend code on Cloudflare                                                       |
| Serverless             | Cloudflare manages backend execution infrastructure; you still manage code, data, configuration, and usage |
| Binding                | Runtime connection/value supplied to the Worker, e.g. `env.DB`                                             |
| D1                     | Cloudflare's managed SQLite-based database product                                                         |
| SQLite                 | Embedded SQL database engine; local D1 uses SQLite-backed storage                                          |
| Wrangler               | CLI controlling local development and Cloudflare resources                                                 |
| Miniflare              | Local implementation/orchestration of Cloudflare platform services                                         |
| workerd                | Workers runtime used in local execution                                                                    |
| Proxy                  | Forwards a request; Vite sends local `/api` requests to Wrangler                                           |
| Origin                 | Scheme, hostname, and port, such as `http://127.0.0.1:5173`                                                |
| SPA                    | Single-page application; frontend routing happens in the browser                                           |
| Build                  | Generate deployable frontend assets and check/transpile source as appropriate                              |
| Deployment             | Publish a Worker version/assets/configuration to Cloudflare                                                |
| Migration              | Versioned SQL change to database structure/data                                                            |
| Seed                   | Optional example data insertion                                                                            |
| JWT                    | Signed token carrying identity claims; backend verifies signature and expected issuer/audience             |
| AUD                    | Audience identifying the Access application for token validation                                           |
| JWKS                   | Public signing keys used to verify JWT signatures                                                          |
| Membership             | Application authorization record for an authenticated identity                                             |
| Optimistic concurrency | Reject an update if its supplied row version is stale                                                      |
| CI/CD                  | Automated validation and deployment, optionally through Workers Builds                                     |
| Rollback               | Restore a previous code version; database recovery is a separate operation                                 |

For first-time account provisioning, continue with [deployment.md](deployment.md). For a release on an existing deployment, use [redeployment.md](redeployment.md).
