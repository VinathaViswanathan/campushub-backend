# campushub-backend

[![CI](https://github.com/VinathaViswanathan/campushub-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/VinathaViswanathan/campushub-backend/actions/workflows/ci.yml)

CS5500 backend service for CampusHub, a campus resource management system. Built with TypeScript, Express 5, and Mongoose under strict AI-agent context boundaries (see `AGENTS.md`). The API contract is `docs/openapi.yaml`.

## Architecture

```
src/
├── app.ts                  # Express app: JSON parsing, mounts routes at /api/v1, connects to DB on startup
├── config/
│   ├── index.ts            # The only file that reads process.env
│   └── database.ts         # connectDatabase / disconnectDatabase
├── routes/                 # verb + path -> controller method
├── controllers/            # parse input -> one service call -> success status (no try/catch, no ORM code)
├── services/               # business rules + all DB access (no Express)
├── models/                 # Mongoose schemas + exported TS interfaces
│   ├── Resource.model.ts
│   └── Reservation.model.ts
├── validators/             # unknown input -> typed input objects
├── errors/                 # domain errors carrying ErrorResponse codes
├── types/                  # backend-internal input types; DTOs re-exported from shared/
├── constants/              # RESOURCE_TYPES, RESERVATION_STATUSES
├── middleware/
│   └── errorHandler.ts     # the only place errors become HTTP responses (+ 404 fallback)
└── scripts/seed.ts         # resets the DB and inserts sample data

shared/
└── api-types.d.ts          # contract types used by both src/ and client/src (types only)
```

AI agent context: `AGENTS.md` holds the rules (imported by `CLAUDE.md`); `.cursorignore`, `.ignore`, and `.claude/settings.json` keep agents out of dependencies, builds, and logs.

## Setup

Prerequisites: Node.js 20+ and a running MongoDB instance (local install, Docker, or MongoDB Atlas).

```bash
npm install
cp .env-example .env          # then set JWT_SECRET (see below) and edit MONGO_URI if needed

# Start MongoDB locally with Docker (if not installed natively):
docker run -d --name campushub-mongo -p 27017:27017 mongo:7

npm run seed                  # inserts sample resources + reservations and prints their IDs
npm run dev                   # http://localhost:3000/api/v1
```

The server connects to MongoDB before it starts listening. If MongoDB is unreachable, startup fails within about 5 seconds.

The API has no endpoint for creating resources, so `npm run seed` is how resources get into the database.

## Frontend (client/)

A React + TypeScript + Vite client lives in `client/`. It calls the API through a typed client (`client/src/api/campushubApi.ts`), and Vite proxies `/api` to the backend on port 3000.

```bash
# Terminal 1: backend (from the repo root)
npm run seed
npm run dev

# Terminal 2: frontend
cd client
npm install
npm run dev                   # http://localhost:5173
npm run build                 # type-check + production bundle
```

The client has three main components: `ResourceList` (resources grouped by type, with type and availability filters), `BookingForm` (date and time with client-side validation and API error alerts), and `UserReservations` ("My bookings" agenda with a cancel action). Components only render; state lives in hooks (`hooks/useApiQuery.ts`, `hooks/useReservations.ts`, `hooks/useBookingForm.ts`). The student ID in the header defaults to `user-456`, the seeded student.

## Environment variables

| Variable     | Required | Default       | Purpose                            |
|--------------|----------|---------------|------------------------------------|
| `MONGO_URI`  | yes      | (none)        | MongoDB connection string          |
| `PORT`       | no       | `3000`        | HTTP port                          |
| `API_PREFIX` | no       | `/api/v1`     | Base path (matches OpenAPI server) |
| `NODE_ENV`   | no       | `development` | Environment label shown at startup |
| `JWT_SECRET` | yes      | (none)        | Access-token signing secret, at least 32 characters |
| `JWT_TTL_SECONDS` | no  | `3600`        | Access-token lifetime in seconds   |
| `AUTH_DEV_LOGIN` | no   | off           | `true` enables `POST /auth/dev-login` (ignored in production) |

## Endpoints

| Method | Path                                 | Auth | Success | Errors |
|--------|--------------------------------------|------|---------|--------|
| GET    | `/api/v1/resources?type=ROOM`        | public | 200   | 400, 500 |
| POST   | `/api/v1/reservations`               | own `userId` (or staff) | 201 | 400, 401, 403, 404, 409, 500 |
| GET    | `/api/v1/reservations/user/{userId}` | own list (or staff) | 200 | 400, 401, 403, 500 |
| PATCH  | `/api/v1/reservations/{id}/cancel`   | owner (or staff) | 200 | 400, 401, 403, 404, 500 |
| PATCH  | `/api/v1/reservations/{id}/confirm`  | staff only | 200 | 400, 401, 403, 404, 409, 500 |
| POST   | `/api/v1/auth/dev-login`             | public, dev only | 200 | 400, 500 |

Reservation endpoints need `Authorization: Bearer <token>`. In development, get a token with:

```bash
curl -s -X POST localhost:3000/api/v1/auth/dev-login -H "Content-Type: application/json" -d '{"userId":"user-456"}'
```

Add `"role":"STAFF"` for a staff token. Security design and audit: `docs/security-audit.md`.

`GET /resources` accepts `type` and `isAvailable` (`true`/`false`) query filters, combined with AND.

Error body: `{ "code": "DOUBLE_BOOKING", "message": "Resource is already reserved for this time slot." }`

## End-to-end tests (Playwright + BDD)

Acceptance criteria live in `e2e/scenarios/reservation.feature` (Gherkin); `e2e/reservation.spec.ts` automates each scenario with accessibility locators (`getByRole`, `getByLabel`, `getByText`). Playwright starts both servers itself: the real API on an in-memory MongoDB (port 3100, no Docker needed) and the React dev server (port 5174), on ports separate from normal development.

```bash
npx playwright install        # once: downloads Chromium, Firefox, and WebKit
npm run test:e2e              # headless, all three browsers
npm run test:e2e:ui           # Playwright UI mode
npx playwright show-report    # HTML report of the last run
```

## Docker and deployment

```bash
docker compose up --build                                  # MongoDB + API (:5000) + web app (:3000)
docker compose exec backend node dist/scripts/seed.js      # sample data
```

Production images: `Dockerfile` (API) and `client/Dockerfile` (web app on Nginx). Cloud deployment
is defined in `render.yaml` (Render Blueprint, MongoDB Atlas). Live URLs, environment variables,
the CORS setup, and the live end-to-end check (`npm run test:live`): `docs/deployment.md`.

## Continuous integration

`.github/workflows/ci.yml` runs `npm ci`, `npm run lint`, and `npm test` on every push and pull request to `main`. When Jest fails on a pull request, an `auto-fix` job asks an AI model (Anthropic, or any OpenAI-compatible API) for a patch, verifies it against the full test suite, and opens a `fix/auto-heal-<run id>` pull request for human review. Details and safeguards: `docs/lab8-ci-auto-heal.md`.

## Testing

Unit and integration tests (Jest + Supertest) run against an in-memory MongoDB, so no database or running server is needed. The first run downloads a MongoDB binary (~70 MB).

```bash
npm test                 # all tests
npm run test:coverage    # tests + coverage report; fails below 80% for services/controllers
```

| Location | What it tests |
|---|---|
| `src/services/__tests__/` | Business rules: overlap boundaries (±1 ms), validation, fuzzing, concurrent bookings, status changes |
| `src/routes/__tests__/` | HTTP status codes and bodies end to end, payload fuzzing, `GET /resources` filters |
| `src/test/setup.ts` | Starts and resets the in-memory MongoDB for each test file |

Live contract check against a running server (Lab 3 scenarios plus Lab 4 filter, cancel, and confirm scenarios from `docs/openapi.yaml`):

```bash
npm run seed          # reset data first; the tests create reservations
npm run dev           # in one terminal
npm run test:smoke    # in another
```

### Manual testing

IDs are now real 24-character MongoDB ObjectIds. The spec example `res-101` no longer refers to a real resource, so `POST /reservations` with it returns 404. Use an `id` printed by `npm run seed`.

```bash
BASE=http://localhost:3000/api/v1

curl -i $BASE/resources
curl -i "$BASE/resources?type=LAB"
curl -i "$BASE/resources?type=FOO"          # 200 []
curl -i "$BASE/resources?type="             # 400 VALIDATION_ERROR

RID=<id of "Robotics Lab" from seed output>
curl -i -X POST $BASE/reservations -H "Content-Type: application/json" \
  -d "{\"resourceId\":\"$RID\",\"userId\":\"user-789\",\"startTime\":\"2026-12-01T10:00:00Z\",\"endTime\":\"2026-12-01T11:00:00Z\"}"
# Same request again -> 409 DOUBLE_BOOKING

curl -i $BASE/reservations/user/user-456    # 2 active reservations, sorted by startTime

curl -i "$BASE/resources?isAvailable=false"            # only Chemistry Lab 2
curl -i "$BASE/resources?type=LAB&isAvailable=true"    # only Robotics Lab

RSV=<id returned by the POST above>
curl -i -X PATCH $BASE/reservations/$RSV/confirm       # 200 CONFIRMED
curl -i -X PATCH $BASE/reservations/$RSV/cancel        # 200 CANCELLED; the slot is free again
curl -i -X PATCH $BASE/reservations/$RSV/confirm       # 409 INVALID_STATUS_TRANSITION
```
