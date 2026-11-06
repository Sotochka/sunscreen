# syntax=docker/dockerfile:1

FROM oven/bun:1 AS bun

FROM node:24-bookworm-slim AS dependencies
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx \
    && apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates libatomic1 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV WRANGLER_SEND_METRICS=false
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM dependencies AS build
COPY index.html tsconfig.json vite.config.ts vitest.config.ts ./
COPY src ./src
COPY tests ./tests
COPY migrations ./migrations
RUN bun run check && bun run test && bun run build

# Use Docker as a deployment tool. This target publishes a normal Worker;
# it does not upload this image to Cloudflare Workers.
FROM build AS deploy
COPY wrangler.jsonc ./
RUN mkdir -p /app/.wrangler && chown node:node /app/.wrangler
USER node
ENTRYPOINT ["node", "node_modules/wrangler/bin/wrangler.js"]
CMD ["--help"]

# Default image: built frontend + local Worker/D1, served on one port.
FROM dependencies AS local
COPY --from=build /app/dist ./dist
COPY src ./src
COPY migrations ./migrations
COPY scripts/seed.sql ./scripts/seed.sql
COPY docker ./docker
RUN mkdir -p /data /app/docker/.wrangler /app/node_modules/.mf \
    && chown -R node:node /data /app/docker/.wrangler /app/node_modules/.mf \
    && chmod +x /app/docker/entrypoint.sh
USER node
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:8787/api/session').then(async r => { const s = await r.json(); if (!r.ok || !s.development) process.exit(1); }).catch(() => process.exit(1))"
ENTRYPOINT ["/app/docker/entrypoint.sh"]
CMD ["serve"]
