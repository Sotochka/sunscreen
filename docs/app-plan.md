# Family recipes and meal planner

## Goal

A private, minimal, mobile-friendly app where our family saves recipes and decides what to cook each week. It should feel polished and quick, stay easy to maintain, and fit normal family usage within Cloudflare's free allowances.

## Confirmed decisions

- Solid for the frontend, with TypeScript and Vite.
- Hono for the API on Cloudflare Workers.
- Cloudflare D1 for persistent shared data.
- Lightweight architecture and minimal visual design.
- Recipes and the family menu are the core product.

Everything below is a proposed product plan. It does not mean optional features have been approved for implementation.

## Implementation status

The local recipe library, weekly planner, and export are implemented. The latest update adds a Ukrainian interface, fixed light theme, and D1 membership approval with a configured owner. Production identities are verified through Cloudflare Access; new users are pending until approved.

[The improvements plan](improvements-plan.md) records the latest confirmed scope and supersedes the older UI/auth suggestions below. [The deployment guide](deployment.md) covers Google configuration, production D1, migrations, optional data transfer, and manual deployment without GitHub. Cloudflare resources and real Google accounts have not been configured or deployed by the implementation.

Recipe ingredients/steps/tags are stored as validated JSON for atomic edits; menu entries and memberships are relational. The membership migration preserves existing family content. Photos, shopping lists, and offline features remain future work.

## First release

Assume one household, several invited family members, equal editing permissions, Monday-start weeks, and an online-first app. Use responsive layouts designed first for phones.

### Recipe library

- Browse recipes as compact cards or a list.
- Search by title; filter by tags and favorites.
- Create, edit, and archive a recipe.
- Store title, description, default servings, optional preparation/cooking times, tags, ingredients, ordered instructions, and an optional source link.
- Allow ingredient quantities to be absent: “salt to taste” must work.
- Keep ingredient names and units flexible; do not require a global ingredient catalog.
- Provide a clean cooking view with readable steps and a temporary servings adjustment that does not overwrite the saved recipe.
- Make recipes fully useful without photos; defer uploads until their storage and account requirements are checked.

### Weekly menu

- Open the current week and move between weeks.
- Show breakfast, lunch, and dinner, with empty slots kept visually quiet.
- Add recipes through a searchable picker; allow several dishes in a meal.
- Add a text-only entry such as “leftovers” or “dinner out.”
- Set planned servings independently from the recipe's default.
- Move or remove an entry and copy the previous week's menu.
- Start with tap/click controls; drag-and-drop is a later enhancement.
- Archive recipes without breaking existing menu entries; an archived recipe remains accessible from its planned meals.

### Family access and ownership

- Invite-only access; no public signup or public recipe pages in the first release.
- All approved family members see and edit the same household.
- Use an allowlist of stable user identities and authenticated sessions; never rely on a secret URL for privacy.
- Choose the login mechanism before building family access. Prefer managed identity if its domain, account, and pricing requirements fit; otherwise use a small standard sign-in integration.
- Keep the data model household-scoped even though the first UI supports only one household.
- Include a versioned JSON export of the household's recipes and menu.

## Screens and visual direction

Use three primary destinations: **Week**, **Recipes**, and **Settings**. Recipe detail and editing are separate routes. On mobile, keep primary navigation within easy reach; on larger screens, use a restrained header or sidebar.

The week is the default home screen. Phones show a readable vertical sequence of days; desktop can show a seven-column view. Recipe selection uses a mobile sheet or a desktop dialog. Avoid making drag gestures the only way to perform an action.

Use warm neutral colors, a single accent color, generous spacing, clear type, subtle borders, and restrained motion. Use plain CSS with shared variables and a small set of reusable components. Respect reduced-motion preferences and maintain keyboard access, visible focus, labels, and readable contrast.

Every screen needs loading, empty, failure, and retry states. Forms preserve input on validation or network errors. Show success feedback after saving; do not silently discard failed edits.

## Architecture

```text
Browser: Solid + TypeScript
  ├── HTML / JS / CSS → Workers Static Assets
  └── /api/*         → Hono Worker → D1
```

One repository, one deployment, one origin, and one D1 database. Vite builds the browser app. The Worker handles API requests and authentication, while Cloudflare serves static files and the frontend route fallback. Ensure the fallback never converts an unknown API route into an HTML success response.

Proposed structure:

```text
src/
  client/
    app.tsx
    routes/
    features/
      recipes/
      menu/
      settings/
    components/
    styles/
  server/
    index.ts
    middleware/
    features/
      recipes/
      menu/
      household/
    db/
  shared/
    schemas/
migrations/
public/
vite.config.ts
wrangler.jsonc
```

Use Solid Router for navigation and Solid resources/signals for initial data and UI state. Start with a small typed fetch wrapper; add a query cache only if actual interaction complexity justifies it. Share validation schemas between the client and server, but always validate on the server. Use parameterized D1 SQL and versioned migrations rather than introducing an ORM initially.

Use the Cloudflare development runtime locally so D1 bindings and Worker behavior resemble production. Bun can manage packages and scripts; production code must use Workers-compatible APIs.

## Initial data model

| Entity            | Main fields and purpose                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Household         | ID, name, timezone                                                                                                               |
| Member            | Household ID, stable identity subject, display name                                                                              |
| Recipe            | ID, household ID, title, description, default servings, times, source URL, favorite flag, version, archive timestamp, timestamps |
| Recipe ingredient | Recipe ID, position, name, nullable numeric quantity, unit, optional note                                                        |
| Recipe step       | Recipe ID, position, instruction                                                                                                 |
| Tag / recipe tag  | Household-scoped tags and recipe associations                                                                                    |
| Menu entry        | ID, household ID, calendar date, meal type, nullable recipe ID, optional text, servings, position, version, timestamps           |

Use date-only values for menu days and UTC timestamps for edits. Render dates using the household timezone. Index household/date lookups and recipe list queries. Save a recipe and its ingredient/step changes atomically using D1-supported batch operations. Validate that referenced recipes belong to the same household.

Use simple optimistic concurrency checks for recipe and menu updates. If another family member changed an item, show a conflict and let the user reload or reapply their changes. Real-time synchronization is unnecessary initially; refresh on navigation or when returning to the app.

Menu entries reference live recipe content in the first release. Editing a recipe updates what its planned meals display; servings on the menu remain independent. Historical recipe snapshots are deferred.

## API outline

| Area     | Initial operations                                             |
| -------- | -------------------------------------------------------------- |
| Session  | Current member/household; login/logout integration as required |
| Recipes  | List/search, read, create, update, archive, favorite           |
| Tags     | List and maintain household tags                               |
| Menu     | Read date range, add/update/remove entries, copy a week        |
| Settings | Read/update household preferences, export data                 |

Use `/api/*` routes with JSON responses, consistent validation errors, and a meaningful conflict response for stale updates. Enforce household authorization on every operation. For cookie-based authentication, use secure session cookies and CSRF protection for mutations. Limit input sizes and list result sizes. Keep identity secrets and tokens out of browser bundles and logs.

## Delivery sequence

| Stage                    | Work                                                                                                                                           | Reviewable result                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1. Working foundation    | Solid/Vite/TS, Hono, Worker routing, local D1, initial migration, CSS foundations, deployment configuration                                    | The app runs locally; a sample API request reads local D1; a production build can be produced |
| 2. Private household     | Selected login integration, member allowlist, household scoping, protected API routes, session UI                                              | Approved members can sign in; unapproved users cannot read or write family data               |
| 3. Recipe library        | Recipe CRUD/archive, ingredients, steps, search, tags, favorites, cooking view                                                                 | A member saves a real family recipe and another member can find and cook it                   |
| 4. Weekly menu           | Week navigation, recipe picker, text entries, servings, move/remove, copy week                                                                 | The family can plan a complete week from phones and desktop                                   |
| 5. Launch readiness      | Export, conflict/error handling, responsive/accessibility review, integration tests, production database migration and deployment instructions | A private first release with recoverable data and documented operation                        |
| 6. Shopping list         | Specify aggregation rules, then generate and check off a list from planned meals                                                               | The planned menu becomes a useful shopping list                                               |
| 7. Selected enhancements | Pick later features based on actual family use                                                                                                 | Improvements address observed needs                                                           |

Stages 1–5 define the first release. A local recipe UI prototype can use development fixtures before login is complete; real family data must stay behind access controls. Production deployment and account provisioning are separate actions from writing the app.

## Shopping list: first extension

Generate ingredients from the selected week's recipes using planned servings. Combine only ingredients whose normalized names and units match; never guess conversions between cups, grams, or pieces. Keep notes and unquantified ingredients readable. Include manual items and checkboxes.

Before implementing, decide how regenerated lists preserve checkmarks and manual edits when the menu changes. Start with an explicit generation/update action rather than background synchronization. Persist shared list state in D1.

## Later possibilities

- Recipe photo uploads, after verifying storage and billing setup.
- Drag-and-drop meal movement with accessible button alternatives.
- Installable app experience and offline reading; offline editing needs a separate sync/conflict design.
- Recipe URL import with preview and manual correction.
- Reusable weekly menu templates.
- Cooking timers and keeping the screen awake where supported.
- Personal preferences or dietary filters if the family needs them.

AI-generated plans, nutrition calculations, pantry inventory, automatic unit conversion, public sharing, and multiple independently managed households are outside the first release.

## Verification and operation

- Unit tests for servings scaling, menu date handling, and validation rules.
- Worker/D1 integration tests for access control, household isolation, recipe persistence, archive behavior, and stale-update conflicts.
- A small browser suite covering login, recipe creation, adding it to a week, and reloading to verify persistence.
- Type checking, linting, and a production build in CI.
- Review the actual UI on phone and desktop, including keyboard interaction and failed requests.
- Keep local/development data separate from production. Track schema changes in migrations and export/backup production data before destructive migrations.
- Document deployment, migrations, backup/export, and rollback. Rolling back Worker code does not roll back D1 schema or data.
- Check current Cloudflare quotas and the chosen identity service's requirements before launch. Monitor actual usage; image services and other optional products need their own pricing checks.

## Decisions to settle before their implementation stages

1. **Identity:** preferred family login method and whether a custom domain is available.
2. **Menu shape:** keep breakfast/lunch/dinner, or start with dinner only?
3. **Language:** English, Ukrainian, or another interface language?
4. **Photos:** whether they matter enough to bring uploads into the first release.
5. **Shopping lists:** needed at launch, or after the recipe-and-menu workflow is in use?

These do not prevent building the local foundation. The defaults in this plan remain proposals until confirmed.
