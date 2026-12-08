# CampusHub Deployment (Lab 11)

## Live production URLs

| | URL |
|---|---|
| **Live Application URL** | `https://campushub-web.onrender.com` ← replace with your web app URL |
| **Live API Health Check URL** | `https://campushub-api.onrender.com/api/v1/health` ← replace with your API URL |
| Live API base URL | `https://campushub-api.onrender.com/api/v1` ← replace |

Hosting: Render free tier (API as a Docker web service, web app as a static site), database on a
MongoDB Atlas free (M0) cluster. Free Render services sleep after about 15 minutes without traffic;
the first request after that can take around a minute while the service wakes up.

## Architecture

```
                       browser
                          │ https
          ┌───────────────┴─────────────────┐
          ▼                                 ▼  fetch + Authorization: Bearer (CORS)
 campushub-web (Render static site)   campushub-api (Render, Docker image from ./Dockerfile)
 React build from client/              Express on $PORT, GET /api/v1/health
 VITE_API_BASE_URL → API URL           CLIENT_ORIGIN → web app URL
                                                    │ TLS
                                                    ▼
                                       MongoDB Atlas (M0), database "campushub"
```

Locally, `docker compose` runs the same API image, the web app on Nginx (which proxies `/api`
to the API, so the browser sees a single origin), and MongoDB.

## Part 1 — Production images

| Image | File | Stages |
|---|---|---|
| `campushub-backend` | `Dockerfile` | `node:24-alpine` build stage (`npm ci`, `tsc` → `dist/`) → `node:24-alpine` runtime with `npm ci --omit=dev`, `dist/` only, non-root `node` user, `HEALTHCHECK` on `/api/v1/health` |
| `campushub-frontend` | `client/Dockerfile` | `node:24-alpine` build stage (`vite build`) → `nginx:stable-alpine` serving `dist/`, SPA fallback, `/api` proxy to `${API_UPSTREAM}` |

Both builds use the repository root as context, because both compile against `shared/api-types.d.ts`:

```bash
docker build -t campushub-backend .
docker build -f client/Dockerfile -t campushub-frontend .
```

Notes: the lab suggests `node:20-alpine`, but Node 20 reached end-of-life on 2026-04-30, so the
images use the current LTS (`node:24-alpine`). `npm ci --omit=dev` is the current spelling of the
deprecated `npm ci --only=production`. `.dockerignore` keeps `node_modules`, `.env`, `.git`, and
build output out of the build context.

## Part 2 — Local stack with Docker Compose

```bash
docker compose up --build                                   # MongoDB + API + web app
docker compose exec backend node dist/scripts/seed.js       # load sample data (other terminal)
```

| Service | Image | Host port → container | Notes |
|---|---|---|---|
| `mongo` | `mongo:latest` | 27018 → 27017 | volume `mongo-data`; health check `mongosh ping` |
| `backend` | `campushub-backend` | 5000 → 5000 | `MONGO_URI=mongodb://mongo:27017/campushub`; starts after Mongo is healthy |
| `frontend` | `campushub-frontend` | 3000 → 80 | open <http://localhost:3000>; starts after the API is healthy |

Secrets come from the git-ignored `.env` (only `JWT_SECRET` is required; compose refuses to start
without it). Host ports can be changed in `.env`: `BACKEND_HOST_PORT` (macOS AirPlay Receiver may
already use 5000), `FRONTEND_HOST_PORT`, `MONGO_HOST_PORT`. The CI `docker` job builds both images,
starts this stack with `--wait`, and creates a reservation through the web container on every push.

## Part 3 — Cloud deployment

### 1. MongoDB Atlas

1. Create a free **M0** cluster at <https://cloud.mongodb.com>.
2. **Database Access** → add a database user with a generated password (role: read and write).
3. **Network Access** → add `0.0.0.0/0`. Render's free tier has no fixed outbound IP addresses;
   access is still protected by the user's credentials and TLS.
4. **Connect → Drivers** → copy the `mongodb+srv://…` string and put the database name before the
   `?`: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/campushub?retryWrites=true&w=majority`
5. Load the sample data from your machine (your `.env` supplies `JWT_SECRET`):
   `MONGO_URI="mongodb+srv://…/campushub?…" npm run seed`

### 2. Render (Blueprint from `render.yaml`)

1. <https://dashboard.render.com> → **New → Blueprint** → connect this GitHub repository.
2. Render lists `campushub-api` and `campushub-web` and asks for the `sync: false` values.
   Enter `MONGODB_URI` (Atlas string). For the URLs, use the names Render shows
   (`https://<service-name>.onrender.com`; if a name is taken Render adds a suffix):
   - `CLIENT_ORIGIN` on the API = the web app URL, e.g. `https://campushub-web.onrender.com`
   - `VITE_API_BASE_URL` on the web app = API URL + `/api/v1`, e.g. `https://campushub-api.onrender.com/api/v1`
3. **Apply**. When both are live, open the API health URL: it must return
   `{"status":"ok","database":"connected",…}`.
4. If a URL differed from what you entered, fix the variable and redeploy that service
   (the web app must be rebuilt after changing `VITE_API_BASE_URL`, because Vite inlines it).

### 3. Production environment variables and CORS audit

| Service | Variable | Value | Why |
|---|---|---|---|
| API | `NODE_ENV` | `production` | production behavior; dev-only features stay off |
| API | `MONGODB_URI` | Atlas string (secret, dashboard only) | database |
| API | `JWT_SECRET` | generated by Render (`generateValue`) | token signing; never in git |
| API | `CLIENT_ORIGIN` | the web app URL, exact origin | CORS allow-list |
| API | `AUTH_DEV_LOGIN` + `ALLOW_DEMO_LOGIN_IN_PRODUCTION` | `true` | demo sign-in without an identity provider, STUDENT tokens only |
| API | `PORT` | set by Render | the API listens on it |
| Web | `VITE_API_BASE_URL` | API URL + `/api/v1` | where the browser sends API calls |

CORS behavior (`src/middleware/cors.ts`, tested in `deployment.routes.test.ts`):
- Only origins listed in `CLIENT_ORIGIN` receive `Access-Control-Allow-Origin`; all others get no
  CORS headers, so browsers block them. Look-alike domains (`…onrender.com.evil.com`) do not match.
- Allowed: methods `GET, POST, PATCH, OPTIONS`; headers `Authorization, Content-Type`. Preflights get `204`.
- Credentials are never allowed: authentication uses the `Authorization` header, not cookies.
- Verified in a real browser: with the web app on one origin calling the API on another, booking
  fails when `CLIENT_ORIGIN` is unset and succeeds when it is set to the web app's origin.

Check from a terminal (replace the URLs):

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X OPTIONS https://campushub-api.onrender.com/api/v1/reservations \
  -H "Origin: https://campushub-web.onrender.com" -H "Access-Control-Request-Method: POST"   # 204
curl -sI https://campushub-api.onrender.com/api/v1/resources -H "Origin: https://evil.example.com" \
  | grep -i access-control-allow-origin || echo "blocked (correct)"
```

## Live end-to-end confirmation

`e2e/live/reservation.live.spec.ts` opens the **public web app**, signs in as a new student, books
Study Room 302 in a random future slot, checks the confirmation and "My bookings", and cancels the
booking. It also checks the live health endpoint.

```bash
LIVE_URL=https://campushub-web.onrender.com \
LIVE_API_URL=https://campushub-api.onrender.com/api/v1 \
npm run test:live
```

**Result** ← paste your own run here:

```text
(paste the output of npm run test:live; expected: 2 passed)
```

Screenshots of each run are saved in `test-results-live/` and the HTML report in
`playwright-report-live/` (`npx playwright show-report playwright-report-live`).

## Troubleshooting

| Symptom | Fix |
|---|---|
| First request takes about a minute | free-tier service waking up; retry |
| Web app shows "Cannot reach the CampusHub server" | wrong `VITE_API_BASE_URL` (rebuild the web app), or `CLIENT_ORIGIN` does not exactly match the web app URL (no trailing slash needed; check https) |
| Health check returns 503 | the API cannot reach Atlas: check `MONGODB_URI`, the database user's password, and Network Access `0.0.0.0/0` |
| API fails at startup with `JWT_SECRET must be at least 32 characters` | set a real secret (Render: `generateValue` creates one) |
| `docker compose up` says port 5000 is in use (macOS) | turn off AirPlay Receiver, or add `BACKEND_HOST_PORT=5001` to `.env` |
| Resource list is empty on the live site | the Atlas database was not seeded (step 1.5) |
