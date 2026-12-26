#!/bin/sh
# Start-up for the single-container Render deployment (infra/render/Dockerfile).
set -e

# Render sets RENDER_EXTERNAL_URL to the public https://<name>.onrender.com address.
export WEB_ORIGIN="${WEB_ORIGIN:-${RENDER_EXTERNAL_URL:-http://localhost:${PORT:-10000}}}"
export APP_URL="${APP_URL:-$WEB_ORIGIN}"

# Apply pending migrations, then seed the admin account and badges (idempotent).
pnpm --filter @prodlike/api prisma:deploy
pnpm --filter @prodlike/api db:seed

# If the API dies, the /api/health check fails and Render restarts the service.
node apps/api/dist/main.js &
HOSTNAME=0.0.0.0 PORT="${PORT:-10000}" exec node apps/web/.next/standalone/apps/web/server.js
