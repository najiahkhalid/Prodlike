# Web + API in one container for Render's free plan (render.yaml). Build context = repository root.
# Render gives a service no Docker daemon, so sandboxes cannot run here: accounts, catalogue,
# briefs, classes and admin work, but starting an attempt returns SANDBOX_UNAVAILABLE.
# The full product still needs a machine with Docker (infra/docker-compose.yml).
FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo

COPY . .
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @prodlike/shared build \
 && pnpm --filter @prodlike/api prisma:generate \
 && pnpm --filter @prodlike/api build \
 && NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1 pnpm --filter @prodlike/web build \
 && cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/static

# The API listens only inside the container; the web app proxies /api/* to it.
# Empty REALTIME_PORT = no separate socket port; the workspace falls back to polling.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 \
    API_PORT=4000 API_INTERNAL_URL=http://127.0.0.1:4000 REALTIME_PORT="" \
    SCENARIOS_DIR=/repo/scenarios SANDBOX_POOL_SIZE=0 COOKIE_SECURE=true
CMD ["sh", "infra/render/start.sh"]
