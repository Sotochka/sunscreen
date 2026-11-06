# Docker: local app and Cloudflare deployment

This project has two Docker targets:

| Target            | Purpose                                                     | Where the application runs         |
| ----------------- | ----------------------------------------------------------- | ---------------------------------- |
| `local` (default) | Run the built frontend, local Worker, and local D1 together | Your Docker host                   |
| `deploy`          | Run Wrangler from a container to publish the existing app   | Cloudflare Workers + production D1 |

**Cloudflare Workers does not run this Docker image.** The deployment container uploads the Worker code and static assets using Wrangler, exactly like the existing terminal deployment. Cloudflare Containers is a separate product requiring additional configuration and Worker integration; this app does not need it. See [Workers deployment commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/) and [Cloudflare Containers setup](https://developers.cloudflare.com/containers/get-started/).

The local image runs `wrangler dev` with a built frontend. It is a local development/preview environment, not a standalone public production server. It keeps this project's existing Workers/D1 architecture intact.

## 1. Requirements

Install Docker Desktop on macOS/Windows, or Docker Engine and the Compose plugin on Linux. **Start Docker before running the commands below.** Check:

```sh
docker version
docker compose version
```

`docker version` must show a working server as well as the client. If it reports a missing socket or cannot connect to the daemon, start Docker Desktop/the Docker service.

For the Docker workflow, you do not need Node, Bun, or Wrangler installed on the host. The image supplies them. The image build needs network access to download base images and dependencies.

Run all commands below from the repository root.

## 2. Start locally

```sh
docker compose up --build -d
docker compose logs -f app
```

Open **http://127.0.0.1:8787**. Ctrl+C stops following logs; the detached container stays running.

No `.dev.vars` file or Cloudflare login is needed. Docker uses its own local-only Wrangler config, which enables the existing loopback development owner. The app starts with empty recipe/menu tables unless the Docker volume already contains data.

Port 8787 must be free. Stop a host `bun run dev`/`preview` session first if it already uses that port. The frontend and API share 8787 here; there is no separate Vite development server on 5173.

### What happens during the build

1. The image gets Node 24 and Bun from their base images.
2. `bun install --frozen-lockfile` installs the project's locked dependencies for Linux inside the image.
3. The build runs type checks, Vitest tests, and the production frontend build.
4. The local target includes the built `dist/`, Worker source, migrations, local configuration, and Wrangler runtime dependencies.

The build does not contact your Cloudflare account or change production. Host `node_modules`, `.wrangler`, `.dev.vars`, environment files, credentials, and backups are excluded from the build context by `.dockerignore`.

Docker stages keep the build and runtime layouts explicit. The local target still needs Wrangler and its runtime packages, including dependencies classified as development dependencies in `package.json`; omitting them would break startup. See [Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage/).

### What happens at startup

1. Compose mounts a named Docker volume at `/data`.
2. The entrypoint applies pending migrations to the **local** D1 database in `/data`.
3. If migrations fail, startup fails instead of hiding the failure behind request-time 500s.
4. Wrangler serves built assets and API on `0.0.0.0:8787` inside the container.
5. Docker publishes that port only on the host's `127.0.0.1` interface.
6. Opening the app initializes the usual local owner session.

The container listens on `0.0.0.0` so Docker can forward requests to it. The host port stays loopback-only. Open the documented loopback URL; the existing development authentication deliberately depends on a loopback request hostname.

The container runs as the image's unprivileged `node` user. A health check calls `GET /api/session`, testing both the development configuration and a database membership read without writing data.

## 3. Persistence and everyday commands

Local D1 files live under `/data` in the named volume `family-table_family-table-data` with the default Compose project name. They survive image rebuilds, container replacement, and ordinary `docker compose down`. Docker volumes have a separate lifecycle from containers. See [Docker volume persistence](https://docs.docker.com/engine/storage/volumes/).

This is separate data from both your host `.wrangler/state/` database and Cloudflare production D1. Existing recipes do not automatically move into Docker.

```sh
# Show status and health.
docker compose ps

# Follow application logs.
docker compose logs -f app

# Stop containers, keeping the database volume.
docker compose down

# Start again using the existing image and data.
docker compose up -d

# Rebuild after changing source and replace the container, keeping data.
docker compose up --build -d
```

This image serves a built frontend. Source is not bind-mounted and there is no hot reload; rebuild after source changes. For rapid frontend editing, the existing `bun run dev` workflow remains available outside Docker.

### Optional sample data

With the app running:

```sh
docker compose exec app node node_modules/wrangler/bin/wrangler.js d1 execute family-table --config docker/wrangler.jsonc --local --persist-to /data --file scripts/seed.sql
```

Samples use `INSERT OR IGNORE`, preserving existing rows with the same IDs. This changes Docker's local data only.

### Inspect the Docker database

```sh
docker compose exec app node node_modules/wrangler/bin/wrangler.js d1 execute family-table --config docker/wrangler.jsonc --local --persist-to /data --command="SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
```

For manual local migration inspection:

```sh
docker compose exec app node node_modules/wrangler/bin/wrangler.js d1 migrations list family-table --config docker/wrangler.jsonc --local --persist-to /data
```

Use the Docker config and persistence path together. Omitting them can select a different database. Do not run the deployment target against Docker's local volume.

### Back up Docker data

Export through Wrangler inside the running container, then copy the file to the host:

```sh
mkdir -p backups
docker compose exec app node node_modules/wrangler/bin/wrangler.js d1 export family-table --config docker/wrangler.jsonc --local --persist-to /data --output /tmp/family-table-docker-backup.sql
docker compose cp app:/tmp/family-table-docker-backup.sql backups/family-table-docker-backup.sql
```

Use a fresh destination filename for each backup. The fixed `/tmp` filename is a staging file, not backup history. Keep private backup copies outside the Docker volume. For imports into empty tables and recovery considerations, read [the handbook's backup section](project-handbook.md#15-backups-transfers-and-recovery).

### Deliberately reset all Docker app data

Only after backing up anything needed:

```sh
docker compose down --volumes
docker compose up -d
```

`--volumes` deletes the Compose database volume, including recipes, menus, members, and migration history. The next startup creates a fresh migrated database. It does not erase host `.wrangler` files or production D1.

## 4. Run without Compose

Compose is recommended because it records the port, persistent volume, process init, and restart policy. The equivalent basic Docker commands are:

```sh
docker build --target local -t family-table-local .
docker volume create family-table-local-data
docker run -d --name family-table-local --init --restart unless-stopped -p 127.0.0.1:8787:8787 --mount source=family-table-local-data,target=/data family-table-local
docker logs -f family-table-local
```

That explicitly named volume is different from the Compose volume. Choose one workflow if you want the same data.

Stop/remove the container while keeping its data:

```sh
docker stop family-table-local
docker rm family-table-local
```

Re-run the `docker run` command to recreate it using the existing volume. `EXPOSE 8787` in a Dockerfile documents the container port; the `-p` option actually publishes it on the host.

## 5. Deploy to Cloudflare using Docker

### What this deployment does

You can use the Dockerfile as a repeatable **build and deployment tool**, including from a machine without host Node/Bun. You cannot upload this local image as an ordinary Worker runtime.

```text
Docker build --> compile frontend + validate project
Docker deploy target --> Wrangler --> Cloudflare Worker + static assets
                                           |
                                           +-- existing production D1
```

The deployment target uses the repository-root `wrangler.jsonc`, including its configured Worker name and production database ID. It does **not** use `docker/wrangler.jsonc`, development authentication, or local Docker data.

The following commands can change real Cloudflare resources. Confirm the account and database before deployment. Initial D1/Google/Access setup still follows [deployment.md](deployment.md); Docker does not replace that setup.

### Step 1: build the deployment image

```sh
docker build --target deploy -t family-table-deploy .
```

This runs the same build checks as the local target. The target's entrypoint is Wrangler; arguments after the image name are Wrangler arguments.

### Step 2: supply Cloudflare API credentials at runtime

Create a Cloudflare API token with the account/resource permissions required for your intended operations: Worker deployment, plus D1 access when inspecting databases or applying migrations. A token limited to Worker deployment may not authorize D1 operations. Use the account that owns the configured resources.

In your terminal, read the values without putting the token in the Dockerfile, image, or literal shell command history:

```sh
read -r -s -p "Cloudflare API token: " CLOUDFLARE_API_TOKEN
echo
export CLOUDFLARE_API_TOKEN
read -r -p "Cloudflare account ID: " CLOUDFLARE_ACCOUNT_ID
export CLOUDFLARE_ACCOUNT_ID
```

**The snippet above is for Bash** (`bash` starts a Bash session if your default shell is zsh). For zsh, use:

```sh
read -r -s 'CLOUDFLARE_API_TOKEN?Cloudflare API token: '
echo
export CLOUDFLARE_API_TOKEN
read -r 'CLOUDFLARE_ACCOUNT_ID?Cloudflare account ID: '
export CLOUDFLARE_ACCOUNT_ID
```

Passing `-e NAME` below forwards that environment variable from the current shell. Credentials exist only in the running deployment container's environment, not the image layers. Docker administrators can inspect container environments; use your CI secret store when automating this workflow. See [Wrangler authentication](https://developers.cloudflare.com/workers/wrangler/system-environment-variables/).

### Step 3: inspect the target — read-only

```sh
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy whoami
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy d1 info family-table
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy deployments list
```

For a first deployment, there may be no deployment history yet. The database must already exist and match `wrangler.jsonc`.

### Step 4: handle schema changes if needed

Code deployment does not apply migrations. First inspect pending production migrations:

```sh
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy d1 migrations list family-table --remote
```

Before applying them, export a production backup into the host's ignored backup directory. Run this with a newly chosen output filename:

```sh
mkdir -p backups
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID --mount "type=bind,src=$(pwd)/backups,dst=/backups" family-table-deploy d1 export family-table --remote --output /backups/production-before-docker-release.sql
```

The user override makes the output belong to your host user; `HOME=/tmp` provides a writable temporary home. Ensure the chosen backup file does not already contain a backup you need to preserve.

Then apply reviewed, compatible migrations:

```sh
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy d1 migrations apply family-table --remote
```

For destructive or incompatible changes, use the staged migration procedure in [redeployment.md](redeployment.md#when-you-change-the-database-schema). Do not infer that every schema change is safe to apply before its code.

### Step 5: deploy code/assets

```sh
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy deploy
```

Wrangler uploads the built frontend and Worker from the image. It does not upload your Docker image, Docker volume, host `.dev.vars`, or local recipes. Open the printed Cloudflare URL and verify sign-in and the changed behavior.

The deployment container can exit afterward. Your local Docker app can be stopped too; production keeps running on Cloudflare.

### Other production operations from the image

```sh
# Read deployment history.
docker run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy deployments list

# Stream production logs; Ctrl+C disconnects the viewer.
docker run --rm --init -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy tail

# Set an application runtime secret interactively.
docker run --rm -it -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID family-table-deploy secret put OWNER_EMAIL
```

Use the same secret command for `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`. These values configure the deployed application; they are different from the API token that authorizes deployment. Never set production `DEV_AUTH`.

When finished with a manual token session:

```sh
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
```

## 6. Updating and troubleshooting

| Symptom                                         | Check                                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Docker client cannot connect                    | Start Docker Desktop/Engine; verify `docker version` shows the server                    |
| Build cannot download images/packages           | Docker network access, registry availability, and proxy settings                         |
| Build fails tests                               | Read build output; fix the project rather than bypassing the test stage                  |
| Host port 8787 is occupied                      | Stop the host dev server or the earlier container                                        |
| Local app is 503                                | Open `http://127.0.0.1:8787`; check that the local target/config is running              |
| Local bootstrap is 500                          | Read startup/migration logs; verify the mounted volume and local config                  |
| Recipes are missing                             | Docker, host Wrangler, and Cloudflare use separate databases                             |
| Changes are not visible                         | Rebuild and replace the local container, or rebuild/redeploy the deployment image        |
| Deployment is unauthorized                      | Token permissions, selected account ID, and configured resource IDs                      |
| Production works only after local Docker starts | Verify you actually deployed to the Cloudflare URL rather than sharing the local address |

Base tags `node:24-bookworm-slim` and `oven/bun:1` receive updates. The lockfile pins application dependencies, not base image contents. For stricter image reproducibility, record tested image digests and update them intentionally. Keep a single local app instance per database volume; this setup does not coordinate parallel migration runners.

The local configuration intentionally uses a fixed placeholder resource ID independent of the production ID. Changing the production ID will not silently select a different Docker-local D1 file. Changing the Docker-local ID itself can do so.
