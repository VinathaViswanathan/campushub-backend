# CampusHub

[![CI](https://github.com/VinathaViswanathan/campushub-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/VinathaViswanathan/campushub-backend/actions/workflows/ci.yml)

CampusHub lets students reserve campus study rooms, labs, and equipment without double bookings.
It is a full-stack TypeScript application (React, Express 5, MongoDB) built in CS 5500 over eleven
labs with AI coding agents working under the rules in [`AGENTS.md`](AGENTS.md).

| | |
|---|---|
| **Live application** | <https://campushub-web-4erb.onrender.com> |
| **Live API health check** | <https://campushub-api-wzwl.onrender.com/api/v1/health> |
| **Screencast (5 min)** | [Watch the 5-minute demo](https://drive.google.com/file/d/1rPKDKifVb06l81mD0J7fAecLUEsrSPEV/view?usp=sharing) |
| API contract | [`docs/openapi.yaml`](docs/openapi.yaml) |
| Prompt trajectory report | [`docs/prompt-trajectory-report.md`](docs/prompt-trajectory-report.md) |

The live services run on Render's free tier and sleep after about 15 minutes without traffic, so the
first request can take up to a minute.

## What it does

- Browse resources by type and availability.
- Book a resource for a date and time; overlapping bookings are rejected with a clear message
  (`409 DOUBLE_BOOKING`), while back-to-back bookings are allowed.
- See your active bookings and cancel them; cancelling frees the slot immediately.
- Staff confirm bookings. Students can only see and change their own (JWT-based access control).

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React 19 + Vite<br/>client/src"]
  end
  subgraph API["Express 5 API (src/)"]
    MW["middleware<br/>security headers · CORS · sanitize · auth"]
    R["routes"] --> C["controllers"] --> S["services"] --> M["Mongoose models"]
    MW --> R
    EH["errorHandler<br/>{ code, message }"]
  end
  DB[("MongoDB<br/>Atlas in production")]
  UI -- "fetch + Bearer token<br/>api/campushubApi.ts" --> MW
  M --> DB
  T["shared/api-types.d.ts"] -. "types used by both sides" .- UI
  T -. " " .- S
```

| Layer | Responsibility | Rule that keeps it isolated |
|---|---|---|
| `src/routes/` | HTTP verb + path, middleware order | no logic |
| `src/controllers/` | parse input, call one service, send the success status | no `try/catch`, never imports `mongoose` or models |
| `src/services/` | business rules and all database access | no Express, no HTTP status codes; throws domain errors |
| `src/middleware/errorHandler.ts` | the only place errors become HTTP responses | every error body is `{ code, message }` |
| `client/src/api/` | the only place the client calls `fetch` | typed with the shared contract types |
| `client/src/hooks/` | loading, error, and data state | components only render |

Deployment: the API runs as a Docker image (`Dockerfile`), the web app as a static site
(`client/Dockerfile` serves it with Nginx locally), both described in `render.yaml`.
Details: [`docs/deployment.md`](docs/deployment.md).

## Local setup

Prerequisites: Node.js 22 or newer (24 LTS recommended), npm, and Docker Desktop (for option A, or
for MongoDB in option B).

```bash
git clone https://github.com/VinathaViswanathan/campushub-backend.git
cd campushub-backend
cp .env-example .env
node -e "const fs=require('fs'),s=require('crypto').randomBytes(32).toString('hex');fs.writeFileSync('.env',fs.readFileSync('.env','utf8').replace(/^JWT_SECRET=.*$/m,'JWT_SECRET='+s))"
```

The last command replaces the `JWT_SECRET=change-me` placeholder with a random 64-character secret.
The API refuses to start without a `JWT_SECRET` of at least 32 characters.

### Option A: Docker (production-like)

```bash
docker compose up --build                                  # MongoDB + API + web app
docker compose exec backend node dist/scripts/seed.js      # sample data (second terminal)
```

Open <http://localhost:3000>. The API is also reachable at <http://localhost:5000/api/v1/health>.
On macOS, if port 5000 is taken (AirPlay Receiver), add `BACKEND_HOST_PORT=5001` to `.env`.
Stop with `docker compose down`.

### Option B: Node (development, hot reload)

```bash
npm install
npm --prefix client install
docker run -d --name campushub-mongo -p 27017:27017 mongo:7   # or use any MongoDB
npm run seed                                                    # sample resources + reservations
npm run dev                                                     # API on http://localhost:3000/api/v1
```

In a second terminal:

```bash
cd client
npm run dev                                                     # http://localhost:5173
```

Vite proxies `/api` to the API on port 3000. The app signs in automatically as `user-456`, the
seeded student; use **Student ID → Switch** to act as someone else.

## Environment variables

Set locally in `.env` (git-ignored; template in `.env-example`), and in the Render dashboard in production.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `MONGO_URI` (or `MONGODB_URI`) | yes | none | MongoDB connection string |
| `JWT_SECRET` | yes | none | access-token signing secret, at least 32 characters |
| `PORT` | no | `3000` | HTTP port (Docker uses 5000; Render sets it) |
| `NODE_ENV` | no | `development` | `production` on Render |
| `API_PREFIX` | no | `/api/v1` | base path, matches the OpenAPI server URL |
| `JWT_TTL_SECONDS` | no | `3600` | access-token lifetime |
| `AUTH_DEV_LOGIN` | no | off | `true` enables `POST /auth/dev-login` (sign-in without an identity provider) |
| `ALLOW_DEMO_LOGIN_IN_PRODUCTION` | no | off | with `AUTH_DEV_LOGIN`, keeps demo sign-in on in production; STUDENT tokens only |
| `CLIENT_ORIGIN` | production | none | comma-separated web app origins allowed by CORS |
| `VITE_API_BASE_URL` (web app, build time) | production | `/api/v1` | API base URL baked into the static site |
| `BACKEND_HOST_PORT`, `FRONTEND_HOST_PORT`, `MONGO_HOST_PORT` | no | 5000, 3000, 27018 | Docker Compose host ports |

## Testing

```bash
npx playwright install     # once: browsers for the E2E suite
npm test                   # Jest (unit + integration, coverage gate), then Playwright E2E
```

| Command | What it runs |
|---|---|
| `npm test` | everything below except the live and smoke checks |
| `npm run test:unit` | Jest + Supertest on an in-memory MongoDB, with the 80% coverage gate (currently 100%) |
| `npm run test:e2e` / `npm run test:e2e:ui` | Playwright BDD scenarios from `e2e/scenarios/reservation.feature` in Chromium, Firefox, and WebKit; starts its own API and web app on ports 3100/5174 |
| `npm run test:live` | books a room on the **deployed** site (`LIVE_URL=… LIVE_API_URL=…`, see `docs/deployment.md`) |
| `npm run test:smoke` | 47 contract and security checks against a running API (`npm run seed && npm run dev` first) |
| `npm run lint` / `npm run security:scan` | ESLint with `eslint-plugin-security`; `npm audit` + ESLint report in `docs/security-scan-results.md` |

## Using the API

Endpoints are defined in [`docs/openapi.yaml`](docs/openapi.yaml). Reservation endpoints need
`Authorization: Bearer <token>`; in development, get one from the dev-login endpoint.

| Method | Path | Who | Success | Errors |
|---|---|---|---|---|
| GET | `/api/v1/health` | public | 200 | 503 |
| GET | `/api/v1/resources?type=&isAvailable=` | public | 200 | 400 |
| POST | `/api/v1/reservations` | own `userId`, or staff | 201 | 400, 401, 403, 404, 409 |
| GET | `/api/v1/reservations/user/{userId}` | own list, or staff | 200 | 400, 401, 403 |
| PATCH | `/api/v1/reservations/{id}/cancel` | owner, or staff | 200 | 400, 401, 403, 404 |
| PATCH | `/api/v1/reservations/{id}/confirm` | staff only | 200 | 400, 401, 403, 404, 409 |
| POST | `/api/v1/auth/dev-login` | public, when enabled | 200 | 400, 403 |

```bash
BASE=http://localhost:3000/api/v1
TOKEN=$(curl -s -X POST $BASE/auth/dev-login -H "Content-Type: application/json" \
  -d '{"userId":"user-789"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
RID=$(curl -s "$BASE/resources?type=LAB&isAvailable=true" | node -pe "JSON.parse(require('fs').readFileSync(0))[0].id")

curl -s -X POST $BASE/reservations -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"resourceId\":\"$RID\",\"userId\":\"user-789\",\"startTime\":\"2027-03-01T10:00:00Z\",\"endTime\":\"2027-03-01T11:00:00Z\"}"
# Run it again: 409 DOUBLE_BOOKING

curl -s $BASE/reservations/user/user-789 -H "Authorization: Bearer $TOKEN"
```

Add `"role":"STAFF"` to the dev-login body for a staff token (development only; production demo
mode issues STUDENT tokens only).

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request to `main`:

| Job | Checks |
|---|---|
| Lint and test | ESLint, Jest with the coverage gate |
| Playwright E2E | BDD scenarios in Chromium |
| Security scan | `npm audit` (fails on high/critical) and ESLint security rules |
| Docker images and stack | builds both images, starts the Compose stack, books a room through it |
| Auto-heal (on failing PRs) | an AI agent proposes a fix that must pass all tests; opens a PR for human review ([`docs/lab8-ci-auto-heal.md`](docs/lab8-ci-auto-heal.md)) |

## Repository map

```
src/            Express API: routes, controllers, services, models, middleware, validators, config
client/         React app (Vite); client/Dockerfile + nginx/ for the production image
shared/         API contract types shared by src/ and client/
e2e/            Gherkin scenarios, Playwright specs, live production check
scripts/        smoke test, security scan, CI auto-heal agent
docs/           OpenAPI contract, deployment guide, security audit, lab reports
AGENTS.md       rules for AI coding agents (CLAUDE.md imports it; .cursorignore limits their context)
```

| Document | Contents |
|---|---|
| [`docs/deployment.md`](docs/deployment.md) | Render + MongoDB Atlas deployment, CORS, live E2E result |
| [`docs/security-audit.md`](docs/security-audit.md) | threat model, OWASP findings, remediation, residual risks |
| [`docs/prompt-trajectory-report.md`](docs/prompt-trajectory-report.md) | how the agent context evolved, steering analysis, reflection |
| [`docs/final-audit.md`](docs/final-audit.md) | Lab 12 system audit: architecture, tests, security, containers, live status |
| `docs/lab4-…` to `docs/lab9-…` | per-lab steering logs and reports |
