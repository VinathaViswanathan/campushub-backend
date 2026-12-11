# Prompt Trajectory Report — CampusHub (CS 5500, Lab 12)

This report traces how the agent context files steered CampusHub's development from September to
December 2026, using the repository's own record: the git history of `AGENTS.md` / `CLAUDE.md` and
the per-lab steering logs in `docs/`. Commit hashes refer to this repository.

**Agents used.** Labs 1–3: `AGENT_LABS_1_3` ← replace with the tool you used. Labs 4–12: Claude
(claude.ai with a sandboxed shell and headless browser), as recorded in each lab document. The
student issued prompts, ran every command on her own machine, operated GitHub, Render, and Atlas,
and reviewed and committed each change.

## 1. Context rules evolution

### 1.1 Version history of `AGENTS.md`

| Commit | Lab | Lines | What changed in the agent's instructions |
|---|---|---|---|
| `dc1aa96` | 1 | **0** | Committed as an **empty file**, although the commit message says "scaffold with AGENTS.md". The agent had no repository rules at all. |
| `96efa2f` | 2 | 19 | First real rules: the OpenAPI contract is authoritative and read-only; do not invent endpoints, fields, or status codes; stop and ask when the contract is silent. |
| `5e373a9` | 3 | 75 | Strict 3-tier architecture as eight numbered "hard rules", a copied summary of the contract, domain rules, and an ordered "when changing behavior" procedure. |
| `518b64d` | 4 | 82 | Endpoint table extended; the overlap formula with strict `<`/`>`; status transitions; atomic `findOneAndUpdate` with `returnDocument: 'after'`. |
| `5edf99c` | 5 | 128 | A 40-line frontend section: component architecture, state in hooks, error handling, styling, dates. |
| `b9526dc` | 6 | 128 | Unchanged by mistake: the pruned file was delivered but not committed (see 1.4). `CLAUDE.md`, `.cursorignore`, `.ignore`, and `.claude/settings.json` were added. |
| `43020b0` | 7 | 76 | The Lab 6 pruning finally lands (128 → 65 lines, −57% bytes) plus a testing section: real in-memory database, failure cases first, seeded fuzzing, 80% coverage gate, and "never split the overlap check from the insert" (`withResourceLock`). |
| `da23713` | 8 | 83 | CI and auto-heal rules: the agent may edit only non-test files and must pass the full suite; "never weaken or delete a test to make CI pass". |
| `7fc39ba` | 9 | 89 | E2E rules: the feature file is the acceptance criteria; selectors by role, label, and text only; fix UI semantics instead of adding brittle selectors. |
| `5b26384` | 10 | 90 | Security rule: every reservation route authenticates and authorizes; never trust a user id from the body or path. |
| `99f136a` | 11 | 97 | Deployment rules: images build from the repo root, health check stays public, secrets only in `.env` or the hosting dashboard, CORS never `*`. |
| Lab 12 | 12 | 97 | Stale facts corrected (smoke test now 47 checks, `npm test` runs all suites, CI job list); new rule that the API client rejects non-JSON success responses. |

`CLAUDE.md` has been a three-line file since Lab 6: it imports `AGENTS.md` (`@AGENTS.md`), so Claude
Code and Cursor read one rule set instead of two drifting copies.

### 1.2 Initial versus final

Because the Lab 1 file was empty, the earliest real rule set is Lab 2's.

| Dimension | Lab 2 (first rules) | Final (Lab 12) |
|---|---|---|
| Scope | backend API contract only | backend, client, shared types, tests, E2E, security, deployment, CI |
| Style | prohibitions ("do not invent…") | prohibitions **plus the reason and the file that owns each concern** |
| Contract | "treat `openapi.yaml` as read-only" | contract and `shared/api-types.d.ts` change together, before code; never define an API shape twice |
| Errors | "use `{ code, message }`" | one error path: controllers never catch; `errorHandler.ts` is the only place errors become HTTP |
| Business rules | none | exact overlap formula, status transitions, locking rule |
| Verification | `npm run build`, contract lint | type-check, lint, all test suites, client build, smoke test (47 checks) |
| Context budget | none | `.cursorignore` / `.ignore` exclude dependencies, builds, logs, and old lab logs |

### 1.3 Rule additions that prevented failure loops

Each rule below was added because its absence caused, or nearly caused, a loop.

1. **"When changing behavior: update the contract first, then each layer in order"** (Lab 3, applied
   in Lab 4). The Lab 4 task required new endpoints while the context said "only these three
   operations exist". Without an ordered change procedure, the agent either refuses the task or
   writes routes the contract does not know, after which every later prompt re-injects the stale
   rule. (`docs/lab4-steering-log.md`, Incident 1.)
2. **"Controllers never catch; `errorHandler.ts` is the only error path"** (Lab 6). The Lab 3 rules
   named a `controller.utils.ts` mapper and error classes (`NotFoundError`, `ConflictError`) that did
   not exist. An agent following them would recreate the deleted file and import non-existent
   classes: a hallucination supplied by the context file itself.
3. **The strict overlap formula and the locking rule** (Labs 4 and 7). The concurrency test in Lab 7
   showed five simultaneous identical requests all being saved. The fix (`withResourceLock`) is
   fragile, because an agent "simplifying" the service could split the check from the insert again,
   so the rule now says never split them.
4. **"Never weaken or delete a test; the agent may edit only non-test files"** (Lab 8). Repairing a
   red build by changing assertions is the classic failure of fix-the-build agents. The rule is
   enforced in code as well as in the prompt: `scripts/auto-heal.ts` rejects edits to test files.
5. **"Selectors by role, label, and text; fix UI semantics instead"** (Lab 9). This turned
   locator failures into accessibility fixes rather than a growing pile of CSS selectors.
6. **"Never trust a user id from the body or path"** (Lab 10). Every endpoint generated in Labs 2–9
   accepted `userId` from the client; that one sentence would have prevented the critical IDOR finding.
7. **Context pruning and ignore files** (Lab 6). Without `.cursorignore`, an agent could index about
   25.6 million tokens (dependencies and logs) instead of about 31.7 thousand tokens of source.

### 1.4 What the history shows about context management

- **An unsaved or uncommitted context file is the same as no context file.** Lab 1's empty
  commit, Lab 6's pruned file that missed its commit, and a Lab 1-style draft found uncommitted in
  the working tree in Lab 6 (it told agents to wrap every controller in `try/catch`, the opposite
  of the final architecture) all show the same thing: the rules that matter are the ones in git.
- **Copied facts go stale.** The Lab 5 file (128 lines) repeated the endpoint table and error
  codes from the contract. Lab 6 replaced copies with pointers to the owning file, and line count
  never again exceeded 97 despite four more labs of features.
- **Rules carry their reasons.** Later rules explain why ("so failures are reproducible",
  "the server is the final authority"). A reason lets the agent apply a rule to a case it does not
  literally cover.

## 2. Steering efficiency analysis

### 2.1 Feature A — Reservation conflict logic (Labs 3–8)

**Initial prompts.** The Lab 4 prompt was goal-oriented and short: the lab PDF, the repository, and
a request (paraphrased) to change only what the assignment requires and to secure full credit. It set a scope boundary but no technical constraints, so effectiveness depended entirely on
the context files. Where `AGENTS.md` was precise (the 3-tier rules), the agent stayed inside it; where
the lab text and contract disagreed ("list *all* bookings" versus the contract's active-only list),
the agent had to choose a source of truth and record the decision (Lab 4, Incident 3).

**Hallucinations and failure loops.**

| Lab | What went wrong | How it surfaced |
|---|---|---|
| 4 | Context forbade the endpoints the task required | agent detected the contradiction before writing code |
| 4 | `npm run typecheck` crashed (TypeScript 7 native binary missing for the platform) | risk of "fixing" source code for an environment error; caught by running the check on unmodified code first |
| 7 | **Real double-booking bug**: check-then-insert across two awaits; 5 of 5 simultaneous requests saved | a concurrency test written under the "failure cases first" rule; every earlier test sent requests one at a time (happy-path bias) |
| 7 | Every Jest test failed to connect ("Missing required sub-document 'driver'") | the agent's first hypothesis (MongoDB version) was **wrong**; pinning the version changed nothing, which ruled it out |
| 8 | Auto-heal received a bare `HTTP 200 "OK"` from GitHub Models | second hypothesis (request headers) also wrong; the actual cause was the service's retirement on 2026-07-30, found by research |

**Corrections without writing syntax.** Each loop was broken with evidence, not code:

- *Pasting exact output.* The Jest error `Property 'global' is missing in type …` and the
  connection error were pasted verbatim; the agent read the driver's source and reproduced the
  handshake in a sandbox, which pinned the cause (a dynamic `import('os')` inside Jest's sandbox)
  and the one-line fix (`runtimeAdapters: { os }`).
- *Constraining the fix.* "Do not change server versions or Jest flags" and "without requiring a
  replica set" kept fixes small and stopped the agent from changing infrastructure to make a symptom
  go away.
- *Making the tests the specification.* The Lab 8 break-and-fix (inclusive `$lte`/`$gte` bounds)
  failed five tests (back-to-back boundaries, the boundary fuzz test, a concurrency test, and an
  HTTP test). Given only that log and the branch diff, the auto-heal agent restored strict
  `$lt`/`$gt` without touching any test, and the human review confirmed the two-line diff.
- *Turning each lesson into a rule* (1.3, items 3 and 4), so the next agent does not repeat it.

**Efficiency.** Low for the first prompt of each lab, which needed several rounds of
evidence, and much higher once failures were pasted verbatim: the Lab 4 and Lab 7 root causes were
found within one or two follow-up messages after exact output was supplied. The Lab 8 pipeline was
the slowest feature: four successive external blockers (retired GitHub Models, an unfunded
Anthropic account, the switch to a free Gemini key, and a repository setting that blocked bot pull
requests), each surfaced by the script's error message and fixed in one round. Wrong first
hypotheses cost one round each; they stayed cheap because each was tested and discarded rather than
built on.

### 2.2 Feature B — Playwright BDD and live E2E (Labs 9 and 11)

**Initial prompts.** "Help finish this lab for me for full credit" plus the lab PDF and a zip of the
repository. The lab suggested `npm init playwright@latest`; the agent instead wrote the config by
hand, because the initializer would overwrite `playwright.config.ts` and add example tests. The
Gherkin scenarios were written in the app's real wording (for example "Pending" rather than the
lab's example "Reservation Confirmed", since new bookings start as PENDING), which avoided specs that
could never pass.

**Hallucinations and failure loops.**

| Where | Loop | Root cause |
|---|---|---|
| Agent | `getByRole('region', { name: 'Booking' })` failed in strict mode | name matching is case-insensitive substring, so it also matched "My bookings"; fixed with `exact: true` |
| Operator | Applying the patch again produced pages of "already exists" errors | the patch had already applied; checked with `git apply --check --reverse` |
| Operator | Playwright UI showed "No tests"; Jest ran 0 tests | zsh passed the `# comments` from copied commands as test-name filters |
| Deployment | The live site flashed and went black | `VITE_API_BASE_URL` was unset, so the static host answered API calls with `index.html`; confirmed by opening `/api/v1/resources` on the web host |

**Corrections without writing syntax.** Diagnosis came from observable evidence:
`npx playwright test --list` proved all 24 tests loaded; viewing the page source and fetching the API
path on the web host isolated the deployment fault in one step. Two practices kept "green" honest:

- *Mutation checks.* With the Lab 8 bug reintroduced, exactly the two back-to-back scenarios failed;
  in Lab 10 each security control was disabled in turn and its tests failed. A test that cannot fail
  proves nothing.
- *Converting incidents into tests.* The black-screen incident became a Lab 12 scenario
  ("A misconfigured API address shows an error instead of a blank page") plus a client fix; the
  scenario fails when the fix is removed.

**Efficiency.** The agent-side loop (ambiguous locator) cost one run because Playwright's strict
mode refused to guess. Most rounds in this feature were spent on operator-side issues: shell comment
handling, applying patches twice, and working in the wrong directory.

### 2.3 Lessons about my own prompting

| Pattern | Cost | Better prompt |
|---|---|---|
| "Make sure I get full credit" | the agent had to infer constraints from the lab text | state constraints: "change only X; keep tests green; no new dependencies" |
| Describing errors in words | extra rounds | paste the exact command and full output |
| Copying commands with `# comments` into zsh | false failures (0 tests) | `setopt interactivecomments`, or copy commands without comments |
| Running steps out of order (committing on `main` before branching; unzipping inside `client/`) | recovery steps needed | check `pwd` and `git status` before each step |
| Pasting a real database password into chat | the password had to be rotated | refer to secrets by name only, never by value |

## 3. Agentic SDLC reflection

<!-- DRAFT: rewrite this section in your own words before submitting. -->

When the semester started, I measured progress by lines of code. My first context file was
literally empty: I committed `AGENTS.md` with no rules in it, and I did not notice, because I
thought of it as paperwork rather than as part of the system. By the end, that file was the most
important thing I maintained. Ninety-seven lines decided whether an agent would put database calls
in a controller, catch errors it should not, or split a check from an insert and reintroduce a
double booking.

My work moved from writing syntax to three other jobs. The first was **architect**: deciding where
each responsibility lives (contract, shared types, services, the single error handler) and writing
that down so an agent could follow it. The second was **context manager**: pruning stale rules,
replacing copied facts with pointers, and keeping 25 million tokens of dependencies out of the
agent's view. The third, and the hardest, was **auditor**. The agent was fluent and confident even
when wrong: it blamed the MongoDB version, then the request headers, before the evidence showed the
real causes. I learned that "the tests pass" means little until I have seen a test fail for the
right reason, which is why mutation checks and break-and-fix runs became part of my routine.

Some of the most useful work was not code at all: pasting the exact error instead of describing
it, insisting that tests are the specification, and turning every incident into a rule or a test so
it could not happen twice. I also learned my own failure modes, such as running steps in the wrong
folder and pasting a secret into a chat, and that verification applies to me as much as to the agent.

The agent made me faster, but it did not make me less responsible. Owning the system now means
owning its rules, its evidence, and its decisions.

## Appendix — Evidence index

| Topic | Source |
|---|---|
| Context file history | `git log --follow -- AGENTS.md`, `git show <commit>:AGENTS.md` |
| Lab 4 steering incidents | `docs/lab4-steering-log.md` |
| UI error handling incident | `docs/lab5-ui-audit.md` |
| Context pruning and token measurement | `docs/lab6-refactor-audit.md` |
| Concurrency bug, Jest connection bug | `docs/lab7-testing-report.md` |
| Auto-heal pipeline and provider failures | `docs/lab8-ci-auto-heal.md`, the auto-heal pull request |
| E2E design and locator incident | `docs/lab9-e2e-report.md` |
| Security findings and mutation checks | `docs/security-audit.md` |
| Deployment and live E2E | `docs/deployment.md` |
| Lab 12 system audit | `docs/final-audit.md` |
