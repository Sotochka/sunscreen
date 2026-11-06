# Сімейний стіл · Family Table

A private family recipe book and weekly planner built with Solid, TypeScript, Vite, Hono, Cloudflare Workers, and D1. Ukrainian interface, light theme, Google login through Cloudflare Access, and owner-approved membership. No SDD tooling.

For a detailed explanation of the architecture, local Workers/D1 emulation, Bun and Node, source changes, database migrations, and production terminal operations, read the **[project handbook](docs/project-handbook.md)**.

To run the app locally without installing Node/Bun on your host, use `docker compose up --build -d`, then open [http://127.0.0.1:8787](http://127.0.0.1:8787). The **[Docker guide](docs/docker.md)** covers persistent local data and using a separate deployment image to publish to Cloudflare Workers.

## Run locally

Use Bun and a current Node LTS version (22.16+). The test suite uses Node's built-in SQLite support.

```sh
bun install
cp .dev.vars.example .dev.vars
bun run db:migrate
bun run db:seed
bun run dev
```

If `.dev.vars` already exists, keep it rather than replacing it. For an existing checkout after this update, run `bun install` and `bun run db:migrate`, then restart your dev server.

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) yourself. The frontend proxies `/api` to the local Worker on port 8787. Leave the terminal running; Ctrl+C stops both servers. Stop an earlier dev session before starting another. Vite now reports a port conflict instead of silently switching ports.

`db:seed` is optional. It adds Ukrainian samples without overwriting existing recipes, including older English examples or your edits. Recipes and menus persist in `.wrangler/state/`. The membership migration is additive. Local development automatically initializes a loopback-only owner session; Google sign-in is not needed locally. Never configure `DEV_AUTH` on the deployed Worker.

## Features

- Recipe editing, ingredients/instructions, search by title, tags, household favorites, and archiving.
- Cooking view with ingredient checkboxes and temporary servings scaling.
- Weekly breakfast/lunch/dinner planning, text-only meals, multiple dishes, moving/removing entries, and copying into an empty week.
- Archived recipes remain available through existing meal plans.
- Household JSON export; JSON import is not implemented.
- Ukrainian UI, dates, validation/errors, and numeric quantities; fixed light styling.
- Owner membership administration in Settings; pending, rejected, and revoked accounts have no family-data access.
- Cloudflare Access verifies Google identities; the backend validates JWTs and checks D1 membership on every data request.

## Checks

```sh
bun run check
bun run test
bun run build
bun run format:check
```

With your local Worker running:

```sh
python3 scripts/test-api.py
```

The integration script verifies local development before initializing its session. It uses isolated future dates, removes its test menu entries, and archives its temporary recipe. Automated membership tests use in-memory SQLite and real signed test JWTs with a local test signing key; they do not contact Google or create real accounts.

To serve the production frontend build through local Worker static-asset routing, stop the dev server and run:

```sh
bun run preview
```

Then open [http://127.0.0.1:8787](http://127.0.0.1:8787). Browser testing is left to you.

## Deployment

See **[the deployment guide](docs/deployment.md)** for Cloudflare/D1 provisioning, Google and Access configuration, owner setup, optional local-data transfer, backups, recovery, and troubleshooting.

GitHub is **not required**. You can deploy with Wrangler from your computer; a private repository is useful for source backup and optional CI/CD. `wrangler.jsonc` contains a configured production database ID; verify the intended Cloudflare account and resource before running production commands. Local configuration alone does not establish the live deployment's status.

The previous `ALLOWED_EMAILS` authorization has been replaced. Production now requires `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and `OWNER_EMAIL`, plus the membership migration. A valid Google identity starts pending unless it matches the configured owner. Missing production settings fail closed.

## Update the deployed app

See **[the redeployment guide](docs/redeployment.md)** for terminal releases and automatic deployments from a private GitHub repository. Once connected to Cloudflare Workers Builds, pushing to `main` can test, build, and deploy the app. Database migrations remain a separate, backed-up production operation.

## Architecture and remaining scope

One Worker serves static Vite output and `/api/*`, with D1 holding recipe JSON, relational menu entries, and memberships. Recipe edits are atomic single-row updates; parameterized SQL scopes every data operation to one shared household. The database does not require a separate server or GitHub hosting.

Dates remain local calendar dates with Monday-start weeks. Existing user-authored content is preserved rather than automatically translated. All approved members can edit family recipes and menus; favorites are shared. Only the configured owner manages access.

Photos, shopping lists, offline editing, editable household preferences, a recipe restore UI, and JSON import remain future work. See [the implemented improvements plan](docs/improvements-plan.md) and [the broader app plan](docs/app-plan.md).
