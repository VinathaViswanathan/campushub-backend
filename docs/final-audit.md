# Final System Audit (Lab 12, Part 1)

Audit of the production CampusHub system at commit `06509f6` (Lab 11) plus the Lab 12 changes,
completed 2026-12-11. "Verified" means the check was run and its output inspected. Items marked ☐
are still to be confirmed by the student on her own machine or accounts.

## 1. Architecture and separation of concerns

| Check | Method | Result |
|---|---|---|
| Controllers never import `mongoose` or models | search `src/controllers` for `mongoose` / `../models` imports | none ✓ |
| Services never import Express or send HTTP responses | search `src/services` for `express` / `res.status` | none ✓ |
| Routes only wire verbs, middleware, and controllers | review `src/routes/*.ts` imports | ✓ |
| Only `src/config/` reads `process.env` | search `src/` outside `config/` and test setup | none ✓ |
| Client calls `fetch` only in `client/src/api/campushubApi.ts` | search `client/src` | ✓ |
| Components never call the API directly; hooks own state | search `client/src/components` for `campushubApi` | none ✓ |
| Client and server share typed contracts | `shared/api-types.d.ts` imported with `import type` by both | ✓ |

## 2. Test coverage integrity

`npm test` now runs every automated suite: Jest (unit and integration, with the coverage gate) and
then Playwright E2E.

| Suite | Result |
|---|---|
| Jest + Supertest (`npm run test:unit`) | 203 / 203 passed, 12 suites |
| Coverage of `src/services/` and `src/controllers/` (gate: 80%) | 100% statements, branches, functions, lines |
| Playwright BDD scenarios, Chromium | 9 / 9 passed (8 existing + 1 added in Lab 12) |
| Playwright, Firefox and WebKit | ☐ student: `npm test` → expect 27 E2E passed |
| Smoke test against a running API (`npm run test:smoke`) | 47 / 47 passed |
| Live production check (`npm run test:live`) | 2 / 2 passed on 2026-12-11 ✓ (output in `docs/deployment.md`) |

## 3. Security and containerization

| Check | Result |
|---|---|
| Secrets externalized: `.env` git-ignored; `JWT_SECRET` and `MONGODB_URI` set only in `.env` / the Render dashboard | ✓ |
| No secrets in the **full git history** (searched every commit for connection strings with passwords and for JWT secrets) | none ✓; the only match is the `USER:PASSWORD` placeholder in the deployment guide |
| The database password that was once pasted into a chat session | never committed ✓ · ☐ student: confirm it was rotated in Atlas (Database Access → Edit → Edit Password) |
| Security audit and scan | `docs/security-audit.md`; `docs/security-scan-results.md` (0 high, 0 critical) |
| Docker images build and the stack runs | re-verified 2026-12-11 with `docker compose up --build`: all three containers started, and a booking made through the web container succeeded (`POST /api/v1/reservations` → 201) ✓; also rebuilt on every push by the CI `docker` job |

## 4. Live system status

| URL | Expected | Result |
|---|---|---|
| <https://campushub-web-4erb.onrender.com> | the CampusHub app loads | page served (title "CampusHub") on 2026-12-11 ✓ |
| <https://campushub-api-wzwl.onrender.com/api/v1/health> | `{"status":"ok","database":"connected",…}` | `ok` / `connected`, checked by the live test on 2026-12-11 ✓ |

Render's free services sleep after about 15 minutes idle; the first request can take up to a minute.

## 5. Issues found and fixed during this audit

| # | Finding | Fix |
|---|---|---|
| A1 | **Blank-page crash:** when the web app reached a server that answered API calls with HTML (status 200), it passed `undefined` to the UI and React unmounted the page. This happened in production in Lab 11 when `VITE_API_BASE_URL` was missing. | `client/src/api/campushubApi.ts` now raises `INVALID_RESPONSE` for any 2xx reply that is not JSON, and the UI shows "The server sent an unexpected response…". New E2E scenario proves it; the scenario fails with the fix removed. |
| A2 | `npm test` ran only Jest, not the E2E suite | `npm test` = `npm run test:unit` (Jest + coverage gate) then `npm run test:e2e`; CI gained a Playwright job in Chromium. |
| A3 | README's manual-testing `curl` commands had been broken since Lab 10 (no `Authorization` header → 401) | README rewritten as an onboarding guide; its API example was run against a live server: 201, then 409 on repeat. |
| A4 | `AGENTS.md` told agents the smoke test prints 39 passes (it prints 47) and listed outdated CI jobs | corrected, so agents verify against the real numbers |
| A5 | `docs/deployment.md` still contained the placeholder instead of the live E2E result | fixed: `npm run test:live` re-run on 2026-12-11 (2 / 2 passed) and its output added |
| A6 | Historical: the Lab 1 commit contains an empty `AGENTS.md`; the Lab 6 commit missed the pruned version | recorded in `docs/prompt-trajectory-report.md` (no code change) |
