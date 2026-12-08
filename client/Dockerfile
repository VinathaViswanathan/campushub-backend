# syntax=docker/dockerfile:1
# CampusHub web app: build with Vite, serve the static files with Nginx.
#   docker build -f client/Dockerfile -t campushub-frontend .
# Build context is the repository root: the client type-checks against shared/api-types.d.ts.

# ---- Stage 1: build the static site ----
FROM node:24-alpine AS build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY shared /app/shared
COPY client ./
# "/api/v1" (default) = same origin, proxied by Nginx below. For a separately hosted API, pass
# --build-arg VITE_API_BASE_URL=https://api.example.com/api/v1 (Vite inlines it at build time).
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# ---- Stage 2: serve with Nginx ----
FROM nginx:stable-alpine AS runtime
# The official image renders /etc/nginx/templates/*.template with environment variables at start.
COPY client/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/client/dist /usr/share/nginx/html
ENV API_UPSTREAM=http://backend:5000
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ > /dev/null || exit 1
