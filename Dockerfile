# KIT School System: production image (lead / showcase / handover only; developers do not need Docker).
# Build:  docker compose build        Run:  docker compose up -d
# On start the container applies pending migrations (prisma migrate deploy), then serves the app.

# ---- 1. all dependencies + build ------------------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app

# prisma generate runs in postinstall, so the schema and config must be present before `npm ci`.
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY scripts/postinstall.mjs ./scripts/postinstall.mjs
COPY prisma ./prisma
RUN npm ci

COPY . .

# `next build` imports the route modules, which read these at import time. Placeholders only:
# nothing connects to a database during the build, and ARGs are not kept in the final image.
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ARG BETTER_AUTH_URL=http://localhost:3000
ENV DATABASE_URL=$DATABASE_URL BETTER_AUTH_URL=$BETTER_AUTH_URL NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- 2. production dependencies (includes the prisma CLI for `migrate deploy`) ---------------
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY scripts/postinstall.mjs ./scripts/postinstall.mjs
COPY prisma ./prisma
RUN npm ci --omit=dev

# ---- 3. runtime -------------------------------------------------------------------------------
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000

# Next standalone server, static assets and public files.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Full production node_modules so `prisma migrate deploy` has the CLI and its dependencies.
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node prisma.config.ts package.json ./
# Start-up step (first admin or demo data on an empty database) and what it imports.
COPY --from=build --chown=node:node /app/src/generated ./src/generated
COPY --chown=node:node src/lib/passwords.ts src/lib/auth-throttle-rules.ts ./src/lib/
COPY --chown=node:node scripts/bootstrap.ts scripts/reset-admin.ts ./scripts/

USER node
EXPOSE 3000
# 1. apply migrations  2. first admin / demo data, only if there are no users  3. start the app
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx scripts/bootstrap.ts && node server.js"]
