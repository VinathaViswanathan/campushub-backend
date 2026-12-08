# syntax=docker/dockerfile:1
# CampusHub API: multi-stage production image.
#   docker build -t campushub-backend .
# Build context is the repository root: the API compiles against shared/api-types.d.ts.
# Base image: node:24-alpine (current LTS). The lab suggests node:20-alpine, which reached
# end-of-life on 2026-04-30 and no longer receives security fixes.

# ---- Stage 1: compile TypeScript to plain JavaScript (dist/) ----
FROM node:24-alpine AS build
WORKDIR /app
# --ignore-scripts skips install hooks, e.g. mongodb-memory-server downloading a MongoDB binary.
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY shared ./shared
COPY src ./src
RUN npm run build

# ---- Stage 2: minimal runtime with production dependencies only ----
FROM node:24-alpine AS runtime
ENV NODE_ENV=production \
    PORT=5000
WORKDIR /app
COPY package.json package-lock.json ./
# --omit=dev is the current spelling of the deprecated --only=production.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build --chown=node:node /app/dist ./dist
# Run as the unprivileged "node" user that ships with the image.
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/v1/health" > /dev/null || exit 1
# Exec form: node is PID 1 and receives SIGTERM, which app.ts handles for a graceful shutdown.
CMD ["node", "dist/app.js"]
