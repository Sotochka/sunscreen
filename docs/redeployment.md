# Redeploy after making changes

After the first deployment, you update the **same Worker and D1 database**. Keep the existing Worker name (`family-table`), production database ID, Access application, and secrets. You do not create a new database or repeat Google login setup for every release.

Two workflows are available:

- **Terminal:** test locally, then run `bun run deploy`.
- **GitHub + Cloudflare Workers Builds:** push to the connected `main` branch; Cloudflare tests, builds, and deploys it.

Pushing to GitHub alone does not deploy anything until you connect the repository to Cloudflare. Setting up GitHub or automatic deployments has not been done for you.

## What kind of change did you make?

| Change                                                                 | Required action                                                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Text, styles, Solid components, or Hono behavior using existing tables | Test and deploy code.                                                                                               |
| Dependencies                                                           | Run `bun install`, test, and commit both `package.json` and `bun.lock` before deploying.                            |
| New tables/columns/indexes                                             | Add a new SQL migration, test locally, back up production, apply the remote migration, then deploy compatible code. |
| Recipes, comments, tags, meals, or membership changed through the app  | No deployment. Those changes are already saved in production D1.                                                    |
| Worker secrets                                                         | Update with `wrangler secret put`; do not put secret values in Git.                                                 |

Redeploying code does not clear recipes, meals, members, or tags. Running a seed/import or a destructive migration is a separate operation. Local D1 is never uploaded automatically.

## Redeploy from your terminal

Use this for code-only changes when GitHub automatic deployment is not enabled:

```sh
bun install --frozen-lockfile
bun run check
bun run test
bun run format:check
bun run deploy
```

`bun run deploy` already runs the production build before uploading. If you intentionally changed dependencies and the frozen install fails, run `bun install` to update the lockfile, then review the dependency changes.

Once Wrangler reports a successful deployment:

1. Open the existing production URL yourself and refresh it.
2. Check the behavior you changed and confirm saved recipes still load.
3. If needed, inspect Cloudflare's deployment status and Worker logs:

   ```sh
   bunx wrangler deployments list
   bunx wrangler tail
   ```

If Wrangler asks you to authenticate again, use `bunx wrangler login`. Confirm the intended Cloudflare account with `bunx wrangler whoami`.

## Connect GitHub once

Start with the [private-repository setup in the deployment guide](deployment.md#do-i-need-github). Commit source files, migrations, `bun.lock`, and `wrangler.jsonc` with the **real existing production database ID**. That ID is configuration, not a database password. Do not commit `.dev.vars`, OAuth secrets, backups, or database files.

Then, in Cloudflare:

1. Open **Workers & Pages → your existing `family-table` Worker → Settings → Builds** and connect its Git repository. Dashboard labels may change; use the existing Worker's repository/build settings rather than creating a second app.
2. Connect GitHub and grant the integration access to the private repository you want to deploy.
3. Set the production branch to **`main`** and the root directory to the repository root (`/`).
4. Set the **build command** to:

   ```sh
   bun install --frozen-lockfile && bun run check && bun run test && bun run format:check && bun run build
   ```

5. Set the **deploy command** to:

   ```sh
   bunx wrangler deploy
   ```

6. Use a build environment with Bun and a supported Node version (22.16+; the membership tests need Node's SQLite module). Check the build-image settings if a build reports missing Bun or `node:sqlite`.
7. Leave non-production branch builds/deployments disabled initially. Preview environments need their own database and access configuration before use; do not expose development versions that can modify production D1.
8. Confirm the connected Worker's name matches `name` in `wrangler.jsonc`, and its binding still targets your existing production D1 database. Keep runtime secrets on that same Worker; do not copy `OWNER_EMAIL` or other runtime settings into frontend build variables.
9. If the dashboard requests a deployment API token, use its supported setup for the intended account/Worker. Do not paste the token into source files. No GitHub Actions workflow is needed for Workers Builds.
10. Run the first build from Cloudflare and verify its logs, deployment status, and production URL.

The build command validates the project and produces `dist/`; the deploy command uploads that output and the Worker. Using `bun run deploy` as the deploy command would build a second time, so use the command shown above.

Cloudflare documents [connecting Git repositories](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/), [build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), and [build-image tools](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/).

## Your usual GitHub update workflow

For a code-only update, make your edits, then:

```sh
bun run check
bun run test
bun run format:check
bun run build
git status
git add .
git diff --cached
```

Review what is staged, then:

```sh
git commit -m "Describe the change"
git push origin main
```

Cloudflare automatically builds and deploys that commit. Watch **Builds / Deployments** in the Worker dashboard; a successful Git push is not proof that deployment succeeded. Once the deployment is successful, refresh the existing app URL and check the change.

With this integration enabled, **you normally do not also run `bun run deploy`**. Doing both publishes twice and can let an older commit overwrite a newer manual deployment. Choose the GitHub flow as your normal source of releases. A failing check/build/deploy does not constitute a successful update; inspect the failed step and push a fix.

For branch/PR work, replace the direct push to `main` with a feature branch and merge it into `main` after review. Only the merge to the configured production branch should publish production.

## When you change the database schema

Automatic code deployment does not apply this project's SQL migrations. `bun run db:migrate` is **local only**. Production migration remains an explicit action so you can back up and review it first.

1. Add a new numbered `.sql` file under `migrations/`. Do not edit previously deployed migrations.
2. Apply and test it locally:

   ```sh
   bun run db:migrate
   bun run check
   bun run test
   bun run build
   ```

3. Keep the code on a feature branch until production D1 is ready. With automatic deployment enabled, do not push/merge the new code to `main` before applying its required schema changes.
4. Make a uniquely named production backup, then apply only pending migrations:

   ```sh
   mkdir -p backups
   ```

   Choose a fresh filename for this release, replacing `release-name`:

   ```sh
   bunx wrangler d1 export family-table --remote --output=backups/before-release-name.sql
   bunx wrangler d1 migrations apply family-table --remote
   ```

5. For additive, backward-compatible schema changes, the old code can keep running while you apply the migration. Then merge/push the tested feature to `main` to deploy its code, or use the terminal workflow if GitHub deployment is disabled.
6. Check the changed feature, saved data, sign-in, and Worker errors after release.

For renaming/removing columns or changing existing data contracts, use staged compatible changes: add the new schema, deploy code that can work during the transition, backfill/verify data, and only remove the old schema in a later release. A migration that breaks the currently running code cannot safely be applied first; plan a maintenance window if a compatible sequence is impossible.

Do not add a blanket `migrations apply --remote` to the automatic build command. Preview builds and concurrent pushes should not be able to mutate production schema accidentally. If you adopt Drizzle later, choose one migration-generation/application workflow and baseline the existing schema before using it; changing ORMs does not require creating a new D1 database.

## If an update goes wrong

- Check Cloudflare's build/deployment logs and `bunx wrangler tail` first.
- For code-only problems with an unchanged compatible schema, reverting the commit in Git and pushing to `main` publishes the previous behavior again.
- For an urgent code rollback, use the existing [rollback and database recovery instructions](deployment.md#9-updates-backups-and-recovery). Keep Git consistent afterward so the next automatic deployment does not restore the broken version.
- Database migrations and data writes are **not** undone by reverting a Git commit or rolling back Worker code. Use backups or a reviewed corrective migration.
- Do not roll back to the old allowlist-only authentication code after membership approval is live; it does not enforce the new D1 membership decisions.
