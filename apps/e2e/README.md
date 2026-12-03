# Learners Hub: Test Automation Suite

API, database and end-to-end UI tests for Learners Hub, written with **Playwright + TypeScript**.

**132 tests Â· 19 spec files Â· 3 layers Â· 8 defects found: 7 open and tracked, 1 fixed with regression tests**

| Layer | What it proves | Tests |
|---|---|---|
| **API** (`tests/api`) | HTTP contract: status codes, response bodies, error messages, role and ownership rules | 82 |
| **DB** (`tests/db`) | What the API actually persisted, checked with SQL: hashing, soft deletes, cascades, audit fields, constraints | 20 |
| **UI** (`tests/ui`) | Real user flows in Chromium: login, signup, route protection, enrolment, tasks, plus network-mocked states | 30 |

## Defects found by this suite

Each defect has a test that asserts the **correct** behaviour and is marked `test.fail()`. The run stays green while
a bug is open, and the moment a fix lands Playwright reports *"expected to fail, but passed"*: the cue to remove the marker.
Run them with `npm run test:known-bugs`.

| Severity | Defect | Test |
|---|---|---|
| Critical | Public signup accepts `role: "ADMIN"`: anyone can create an admin account | `api/known-bugs.spec.ts` |
| Critical | **My Courses crashes** ("Objects are not valid as a React child") once a student is enrolled in any course | `ui/enroll.spec.ts` |
| High | The Tasks page never lists tasks: the UI expects `submission.task.*`, but the API returns a flat object | `ui/tasks.spec.ts` |
| Medium | Graded work disappears from student statistics (status `GRADED` isn't counted as completed or graded) | `api/known-bugs.spec.ts` |
| Medium | A student opening `/instructor` isn't redirected: the page's loading/error returns bypass `RoleGuard` | `ui/route-protection.spec.ts` |
| Low | Signup with an unknown role returns a 500 with Prisma internals instead of a 400 | `api/known-bugs.spec.ts` |
| Low | The enrol preview shows Instructor "N/A": the UI reads `instructor.email`, but the API sends a string | `ui/enroll.spec.ts` |

### Fixed

| Defect | Fix | Regression tests |
|---|---|---|
| LH-1 ([#3](https://github.com/Samin-Zaman1/learners-hub/issues/3)): a student could award themselves points. `PATCH /student/tasks/:id` saved any field sent (`points`, `feedback`, `gradedBy`) | The DTO is now a validated class, so grading fields get a 400 | `api/student-grading.spec.ts`, `db/student-grading.db.spec.ts` (`npx playwright test --grep @LH-1`) |

Also observed, not automated: `GET /api/health` hard-codes `"database": "connected"`, so it reports healthy while the DB is down.

## Design

```
apps/e2e/
â”œâ”€â”€ playwright.config.ts   # 3 projects (api, db, ui), global setup/teardown, auto-starts the apps
â”œâ”€â”€ support/
â”‚   â”œâ”€â”€ fixtures.ts        # test.extend: anon, instructor, student, createUser, signInAs, db
â”‚   â”œâ”€â”€ flows.ts           # business steps via the API (create course, enrol, assign task...), wrapped in test.step
â”‚   â”œâ”€â”€ api-client.ts      # thin authenticated wrapper over Playwright's APIRequestContext
â”‚   â”œâ”€â”€ db.ts              # pg pool with query / one / count helpers
â”‚   â”œâ”€â”€ jwt.ts             # signs expired and forged JWTs for auth-guard tests
â”‚   â”œâ”€â”€ test-data.ts       # unique, tagged test data (e2e.*@learnershub.test)
â”‚   â””â”€â”€ global-setup.ts / global-teardown.ts / cleanup.ts
â”œâ”€â”€ pages/                 # Page Object Model: LoginPage, SignupPage, EnrollPage, CoursesPage, TasksPage
â””â”€â”€ tests/{api,db,ui}/
```

Key decisions:

- **Isolated, parallel-safe data.** Every test creates its own users through lazy fixtures, with unique emails and course codes. There's no shared state and no test-order dependency, so `fullyParallel` is on.
- **Setup through the API, verification at the right layer.** UI tests arrange data via API calls (fast and reliable), then check only what the browser should show. Cross-layer checks are used where they add value, e.g. a UI signup verified in the database.
- **Login once, not on every test.** `signInAs` seeds the session into `localStorage` so UI tests skip the login form; the form itself has its own tests.
- **Accessible locators.** `getByRole` / `getByPlaceholder` / `getByText`. No CSS classes, no MUI internals.
- **Data-driven cases** for input validation and auth-guard rules (bad invitation codes, progress bounds, malformed tokens, protected endpoints).
- **Network mocking** (`page.route`) to test error and populated states without touching the backend.
- **Self-cleaning.** Teardown deletes every `e2e.*@learnershub.test` user, and cascades remove their data. Setup also clears leftovers from a crashed run.
- **Debuggable failures.** A trace, screenshot and video are kept for every failed test.
- **Stability.** Verified with `--repeat-each=3`: 378/378 passed.

## Running it

Prerequisites: Postgres running (`docker start learnershub-postgres-1`) and dependencies installed in `apps/api` and `apps/web`.
The API and web app start automatically if they aren't already running.

```bash
cd apps/e2e
npm install
npx playwright install chromium
cp .env.example .env        # adjust if your URLs or DB differ

npm test                    # everything
npm run test:api            # one layer: test:api | test:db | test:ui
npm run test:headed         # watch the UI tests in a browser
npm run test:known-bugs     # only the tracked defects
npm run report              # open the HTML report
npm run typecheck
```

Set `KEEP_TEST_DATA=1` to skip cleanup and inspect the rows a run created.

> The suite writes to the database in `DATABASE_URL`. All its data is tagged and removed afterwards, but a dedicated
> test database is the next step before running it in CI.
