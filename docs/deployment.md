# Deploy Family Table to Cloudflare

This guide deploys the Solid frontend, Hono API, and D1 database to **your own Cloudflare account**. The starting address is `https://family-table.<your-subdomain>.workers.dev`, with HTTPS supplied by Cloudflare. You do not need a purchased domain, a VPS, or GitHub.

Nothing in this guide has been provisioned automatically. Commands marked `--remote` affect production; commands marked `--local` affect only your computer.

## 1. What you need

- Bun and a current supported Node LTS version. Use Node 22.16+ or newer; tests use Node's built-in SQLite support.
- A Cloudflare account with Workers, D1, and a Cloudflare Zero Trust organization. Select the free plans where available and review the current dashboard terms and quotas.
- A Google account and a Google Cloud project to configure an OAuth web client. This app does not use paid Google compute or Google APIs for recipes.
- The Google email address that should own the household. You will enter it as `OWNER_EMAIL`, not commit it to the repository.

Manual CLI deployment is sufficient. GitHub is optional; see the final section.

For normal use by two people, the intended deployment fits the free Workers/D1 allowances. Workers currently includes 100,000 dynamic requests per day and 10 ms CPU per request; D1 includes 5 million rows read/day, 100,000 rows written/day, 500 MB per database, and 5 GB total storage across the account. Access has its own plan and seat limits; authenticated visitors can consume Access seats even if their app membership is still pending. Check usage in the dashboard. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Cloudflare Zero Trust plans](https://www.cloudflare.com/plans/zero-trust-services/).

## 2. Prepare the project and production D1

From the project directory:

```sh
bun install
bun run check
bun run test
bun run build
bunx wrangler login
bunx wrangler whoami
bunx wrangler d1 create family-table
```

`wrangler login` opens Cloudflare's authentication flow when **you** run it. If you have multiple accounts, select the intended account and set its `account_id` in `wrangler.jsonc`.

The database creation command returns a real database ID. In `wrangler.jsonc`, replace only the all-zero `database_id` with that ID. Keep the existing binding and migration location:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "family-table",
    "database_id": "PASTE-THE-REAL-DATABASE-ID-HERE",
    "migrations_dir": "migrations"
  }
]
```

Create the production tables:

```sh
bunx wrangler d1 migrations apply family-table --remote
```

This runs the recipe/menu migration and the membership migration. It does **not** upload local recipes. Do not run the development seed remotely unless you deliberately want example data. [Official D1 setup](https://developers.cloudflare.com/d1/get-started/).

## 3. First deployment: API stays locked

```sh
bun run deploy
```

This builds the frontend and publishes the Worker plus static assets. Save the printed `workers.dev` URL. If Cloudflare asks you to choose an account subdomain, choose one first.

At this stage the static application shell is reachable, but every family API operation fails closed because authentication configuration is missing. No recipes or menus are embedded in the static files. The access gate should show a Ukrainian configuration error. Configure Access before sharing the URL.

## 4. Configure Google as the Access identity provider

First enable Zero Trust on the Cloudflare account and choose a team name. Your team domain looks like `your-team.cloudflareaccess.com`.

In Google Cloud / Google Auth Platform:

1. Select or create a project.
2. Configure the OAuth consent/branding screen. For personal Gmail accounts, select an **External** audience rather than Workspace-only Internal.
3. If the OAuth application is in Testing, explicitly add the owner and the second family member as test users. Other people cannot reach the app's approval screen if Google itself refuses their sign-in. Publishing the OAuth app is separate from approving someone inside Family Table.
4. Create an OAuth client with application type **Web application**.
5. Add this authorized JavaScript origin, replacing `your-team`:

   ```text
   https://your-team.cloudflareaccess.com
   ```

6. Add this authorized redirect URI, exactly:

   ```text
   https://your-team.cloudflareaccess.com/cdn-cgi/access/callback
   ```

7. Copy the client ID and secret into Cloudflare Zero Trust → Integrations → Identity providers → Add → Google. Save and run its connection test.

The Google client secret belongs in Cloudflare's identity-provider configuration. It is not needed in the frontend, Worker source, or `.dev.vars`. Google's setup and publishing requirements depend on the audience and requested scopes; follow the console's current requirements. [Cloudflare's Google setup](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/), [Google OAuth app states](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview).

## 5. Protect the entire app with Access

Create a self-hosted Access application for the exact `family-table.<your-subdomain>.workers.dev` hostname in Zero Trust → Access → Applications. Cover **all paths**, not just `/api`. Choose **Google as the only login method** for this application; turn off other login methods for it.

Create an **Allow** policy whose **Include → Login Methods** selector is your Google integration. This permits Google-authenticated identities to reach Family Table's membership gate. Do not use a Bypass policy. Do not restrict the policy to only the owner's email: that would prevent other people from creating their pending requests.

Choose a session duration such as 24 hours. The app still rechecks D1 membership on every data request, so a revoked member cannot use the remaining session lifetime to access recipes.

Find the application's **Application Audience (AUD) tag** and save it. Use the AUD from the same application protecting this hostname. If other hostnames or preview URLs are enabled later, protect them too or disable unused previews. Backend JWT validation rejects requests that arrive without a valid assertion even on an unprotected alternative hostname. [Workers Access configuration](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), [Access policy selectors](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/).

Cloudflare and Google own their hosted sign-in screens; the app's own screens are Ukrainian. Their display language can depend on provider settings and browser language.

## 6. Configure the Worker

Run these commands and enter each value at the prompt:

```sh
bunx wrangler secret put ACCESS_TEAM_DOMAIN
bunx wrangler secret put ACCESS_AUD
bunx wrangler secret put OWNER_EMAIL
```

| Name                 | Value                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| `ACCESS_TEAM_DOMAIN` | `your-team.cloudflareaccess.com`, without `https://` or a trailing slash      |
| `ACCESS_AUD`         | The audience tag from the Access application                                  |
| `OWNER_EMAIL`        | Your exact Google account email; comparisons ignore case and outer whitespace |

All three are stored as Worker secrets here for a consistent setup flow. The domain and AUD are identifiers, not passwords. Never configure `DEV_AUTH` in production. `.dev.vars` is read for local development and is not your production configuration.

This version no longer uses `ALLOWED_EMAILS`. If an earlier deployment has it, remove the obsolete variable in the dashboard. Production authorization now comes from D1 membership, with one configured owner. `keep_vars: true` in Wrangler preserves dashboard-managed ordinary variables; Worker secrets persist independently.

## 7. First sign-in and approval

1. Open the production URL and sign in with the Google account matching `OWNER_EMAIL`.
2. The app automatically initializes that identity as the approved owner. Nobody else can become owner by signing in first.
3. The second person signs in with Google. The first app initialization creates one pending request and shows **«Очікуємо на схвалення»**. It exposes no recipes, menus, or exports.
4. The owner opens **Налаштування → Керування доступом сім’ї**, refreshes the list if needed, and chooses **Схвалити**.
5. The second person selects **Оновити статус**, or reloads the app, to enter the shared household.

Rejection and revocation persist across future logins. The owner can approve the account again from the list. The UI cannot remove or replace the configured owner. To transfer ownership, change `OWNER_EMAIL` through Wrangler, have the new owner sign in, and have them revoke the previous owner's normal membership if appropriate. Do not treat an unapproved Google identity as a household member.

## 8. Optional: copy existing local recipes and menus

Skip this section if production should start empty. This is a **one-time transfer into empty recipe/menu tables**, after running the production migrations. Keep production unused until the transfer finishes. Stop your local dev server temporarily so local edits cannot race the export.

First back up production, even if it is new:

```sh
mkdir -p backups
bunx wrangler d1 export family-table --remote --output=backups/production-before-import.sql
```

Confirm both destination table counts are zero:

```sh
bunx wrangler d1 execute family-table --remote --command="SELECT 'recipes' AS name, count(*) AS total FROM recipes UNION ALL SELECT 'menu_entries', count(*) FROM menu_entries"
```

Export only the local family-content tables, data only. Separate files guarantee that recipes import before their referencing menu entries:

```sh
bunx wrangler d1 export family-table --local --no-schema --table recipes --output=backups/local-recipes.sql
bunx wrangler d1 export family-table --local --no-schema --table menu_entries --output=backups/local-menu.sql
```

Inspect the files before import: they must contain only the intended recipe/menu data, with no `members` table, development identities, or `d1_migrations` contents. The export includes archived recipes, including archived local test fixtures; omit this transfer if you only want a clean production start. Existing saved recipe text is intentionally not translated automatically.

```sh
bunx wrangler d1 execute family-table --remote --file=backups/local-recipes.sql
bunx wrangler d1 execute family-table --remote --file=backups/local-menu.sql
```

Repeat the count query and compare with local counts (`--local` instead of `--remote`), then check recipes and menus in the app. The imports are separate operations, not a cross-file transaction. If recipes import but menus fail, inspect the error and destination counts before retrying; do not blindly rerun the recipe import into nonempty tables.

The app's JSON export is for portability; **a JSON importer is not implemented**. Never copy the raw local SQLite file into production. SQL backups contain private family data and are ignored by Git under `backups/`. [D1 SQL import/export](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

## 9. Updates, backups, and recovery

For step-by-step release instructions, use **[Redeploy after making changes](redeployment.md)**. It covers terminal updates, connecting a private GitHub repository to the existing Worker, automatic deployments on pushes to `main`, and database migrations.

For a code-only terminal update, run checks and `bun run deploy`. For a GitHub-connected Worker, push/merge to its production branch and watch the Cloudflare build/deployment result. You normally use one publishing path rather than running both for the same change.

Schema changes need a reviewed production backup and `bunx wrangler d1 migrations apply family-table --remote` before deploying compatible code. `bun run db:migrate` remains local only; automatic builds do not apply migrations. Keep backups under unique filenames, and add new migrations rather than modifying ones already deployed.

Useful operations:

```sh
bunx wrangler tail
bunx wrangler deployments list
bunx wrangler d1 execute family-table --remote --command="SELECT status, count(*) AS total FROM members GROUP BY status"
```

Review Workers requests/errors/CPU, D1 rows read/written/storage, and Access seat usage in the Cloudflare dashboard. Pending identities count as authenticated at the Access layer, even though they cannot read family data. Avoid putting authentication tokens or recipe content into logs.

A previous compatible Worker version can be restored with:

```sh
bunx wrangler rollback YOUR-PREVIOUS-VERSION-ID
```

This changes code, **not the database**. Never roll back to the old allowlist version without deliberately restoring its configuration and understanding that it does not enforce D1 membership. After the new membership model is live, use a compatible membership-aware version or fix forward. Restore data from a reviewed SQL backup into a fresh D1 database, verify it, and update the binding; do not blindly import a full schema dump over an occupied database. D1 Time Travel is an additional recovery option with plan-dependent retention. [D1 recovery documentation](https://developers.cloudflare.com/d1/reference/time-travel/).

## Troubleshooting

| Symptom                          | Check                                                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `AUTH_NOT_CONFIGURED` / HTTP 503 | All three Worker settings exist, `OWNER_EMAIL` is an email, and the correct Worker is deployed.                            |
| Login repeats or HTTP 401        | Access team domain, AUD, exact protected hostname, and session expiry.                                                     |
| Google `redirect_uri_mismatch`   | The callback exactly matches the team-domain callback above, not the app's hostname.                                       |
| Google refuses another account   | External audience/test-user list, publishing state, or Workspace organization restrictions.                                |
| New user cannot request access   | Access must allow your Google login method, not just the owner's email.                                                    |
| Owner sees a pending screen      | Verify the signed-in Google email matches `OWNER_EMAIL`; refresh by reloading the page.                                    |
| New approval does not appear     | Refresh the membership list; the requester refreshes their status. There are no email notifications or background polling. |
| `no such table: members`         | Apply the membership migration to the correct local/remote database.                                                       |
| Production collection is empty   | Local data is separate. Use the optional SQL transfer or add new recipes.                                                  |
| Development port is occupied     | Stop the other `bun run dev` terminal. Vite now fails clearly instead of silently moving to another port.                  |

## Do I need GitHub?

**No.** Wrangler uploads the build directly from your machine. D1 lives on Cloudflare independently of any repository. Deleting a local checkout or a GitHub repository is not a database backup or database migration.

A private GitHub repository is useful for backing up source code and tracking changes. If this directory is not already a Git repository:

```sh
git init
git add .
git status
```

Review the staged list before committing. `.gitignore` excludes dependencies, builds, local D1 state, `.dev.vars`, environment files, SQLite databases, and `backups/`. Do not add secrets, SQL exports, or downloaded family JSON exports manually.

```sh
git commit -m "Build family recipe and menu app"
git branch -M main
```

Create an **empty private repository** in GitHub, then use the remote URL it provides:

```sh
git remote add origin YOUR-PRIVATE-REPOSITORY-URL
git push -u origin main
```

After pushing the repository, follow **[Connect GitHub once](redeployment.md#connect-github-once)** to enable automatic updates to the existing Worker. The guide includes the exact build/deploy commands, daily commit-and-push workflow, and migration ordering. Repository creation and Cloudflare connection are manual setup steps; no integration has been enabled automatically.

## Manual acceptance checklist

- At phone and desktop widths, the UI is light and Ukrainian; the recipe search field stays aligned and does not overflow.
- Recipe title search still combines with tag and favorite filters; saved content remains unchanged.
- The calendar appears directly after the homepage heading; native dialogs and keyboard focus remain usable.
- Recipe validation, servings scaling, saving/reloading, weekly meal changes, and JSON export work.
- With real Google accounts: owner sign-in succeeds; second account starts pending; approval enables recipes; revocation blocks a subsequent data request while its Google session is still valid.
- Pending/rejected/revoked accounts cannot access recipes, menus, exports, or membership administration by calling APIs directly.
- Google client secrets never appear in frontend files or repository history.

Browser testing is deliberately left to you. Real Google/Cloudflare end-to-end verification requires your deployed account configuration.
