# Ukrainian interface, light theme, membership, and deployment

## Decisions

- Ukrainian app interface with `uk-UA` dates and number formatting.
- Fixed light theme with warm orange and muted green accents.
- Recipe search stays title-only; fix the field's layout rather than expanding matching.
- Remove the homepage banner; show the calendar immediately after the heading.
- Cloudflare Access handles Google login. D1 stores separate household membership.
- One configured owner approves, rejects, or revokes members in Settings.
- New Google identities automatically create a pending request on first app initialization.
- Start with a free `workers.dev` hostname; GitHub is optional.

## Implemented behavior

### Interface

Application copy is centralized in a small Ukrainian module, including accessible labels, errors, validation messages, and notifications. Stored recipe data is not rewritten. Future sample seeds are Ukrainian and retain their existing non-overwriting behavior.

Theme variables cover light surfaces, controls, dialogs, illustration colors, borders, and status states. General label/input rules no longer override the recipe search field. The decorative shortcut hint and unused homepage banner styles are removed.

### Authentication and authorization

Production verifies signed Access assertions, including issuer, audience, and expiry. `OWNER_EMAIL` identifies the only owner; a visitor cannot claim ownership by signing in first. Google credentials and the OAuth client secret are managed by Cloudflare and Google.

The additive membership migration preserves recipes and menu entries. Identities are unique by household, issuer, and subject. Statuses are `pending`, `approved`, `rejected`, and `revoked`; version checks prevent stale owner actions. Repeated login does not reset approval decisions.

- `POST /api/session/bootstrap`: idempotently registers a new identity; owner is approved, others pending.
- `GET /api/session`: reports role/status without creating a new membership.
- `GET /api/members`: owner-only list.
- `PATCH /api/members/:id`: owner-only, version-checked approval/rejection/revocation. Arbitrary roles and owner removal are rejected.

Every family-data API operation checks current D1 membership. Pending screens have no recipe/menu/export access. Family data fetching is gated by approved session state. The API client recognizes Access redirects and non-JSON login pages and presents a sign-in state rather than a JSON parser error.

Local development uses the existing loopback-only owner session. It cannot authenticate a production hostname. Local owner provisioning uses a separate `local://development` identity; it must not be migrated into production.

## Verification

Automated checks cover recipe/date validation, Ukrainian numeric output, production fail-closed behavior, signed JWT validation, owner bootstrap, duplicate requests, pending access denial, approval, revocation, rejection persistence, non-owner restrictions, stale updates, and owner protection. SQLite-backed tests execute both migrations; the local Worker integration script checks real D1 persistence and recipe/menu operations.

The real Google flow and visual acceptance are manual, as requested. Use the checklist in [deployment.md](deployment.md). No hosted resources are provisioned as part of writing this implementation.

## Deployment and scope

Follow [deployment.md](deployment.md) for accounts, Google OAuth configuration, Access policy, Worker settings, D1 setup/migrations, optional local data transfer, backups, updates, and GitHub guidance.

No theme toggle, translated rewriting of family data, email notifications, automatic membership polling, extra identity providers, public recipe sharing, or app-owned Google password/session database is added. Cloudflare/Google hosted login-screen localization depends on those services.
