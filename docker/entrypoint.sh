#!/bin/sh
set -eu

if [ "${1:-}" = "serve" ]; then
  shift
  # Migrate the mounted local database before accepting requests.
  # Failure stops startup instead of serving an app with an incomplete schema.
  node node_modules/wrangler/bin/wrangler.js d1 migrations apply family-table \
    --config docker/wrangler.jsonc --local --persist-to /data

  exec node node_modules/wrangler/bin/wrangler.js dev \
    --config docker/wrangler.jsonc --ip 0.0.0.0 --port 8787 \
    --persist-to /data "$@"
fi

exec "$@"
