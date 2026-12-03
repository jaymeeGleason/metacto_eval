# Feature Intelligence System

An AI-first tool that turns unstructured feature requests and issue reports into grouped, prioritized, explained product decisions. Product managers review AI-grouped issues instead of raw tickets.

> **Status: work in progress (chunks 1 to 5 of 14 done).** The repo has the API (feedback, issues with filters, notes, "Me too", mock tickets, Refresh now), a Postgres schema with year-partitioned feedback, 47 seeded demo requests grouped into 15 issues, and a React app with fake login, a Submit page and a filterable Issues table. The PM controls and the AI come next. See [PLAN.md](PLAN.md) for the full plan and build order, and [DECISIONS.md](DECISIONS.md) for the reasoning behind technical choices.

## Prerequisites

- Node.js 22 or newer (developed on 24)
- npm 10 or newer
- Docker, with the Docker daemon running (for Postgres)

## Install and run

```bash
# 1. Install all workspaces
npm install

# 2. Optional: copy the environment template (defaults work without it)
cp .env.example .env

# 3. Start Postgres (container "rocky", localhost:5433), then create the schema and demo data
npm run db:up
npm run db:migrate
npm run db:seed

# 4. Start the API (http://localhost:3001)
npm run dev:server

# 5. In a second terminal, start the client (http://localhost:5173)
npm run dev:client
```

The client proxies `/api` to the API, so open http://localhost:5173. With the default `AI_MODE=mock` the page shows a "MOCK AI" banner, and it reports whether the API can reach the database.

`npm run db:seed` wipes all app data and reloads it, so it can be re-run any time. `npm run db:down` stops Postgres (the data volume is kept).

Postgres uses host port **5433** and the container is named **rocky**, so it does not clash with other Postgres containers on port 5432.

## Test, lint, build

```bash
npm test            # server and client tests (vitest)
npm run lint        # eslint
npm run typecheck   # tsc, including test files
npm run build       # builds shared (dist/), then server (dist/) and client (dist/)
```

`shared/` is compiled to `shared/dist/` because the server and client import it as `@feedback/shared`. `npm install`, `dev:*`, `test`, `typecheck` and `build` all rebuild it first, so you never run that step by hand. The one exception: if you edit `shared/src/` while a dev server is already running, run `npm run build:shared` to pick the change up.

Tests need no Docker, no running Postgres, and no setup. Client screen tests run in a simulated browser (jsdom with Testing Library) against a fake API in `client/src/test/fakeApi.ts`, so they need no server either. Server tests that touch the database use [PGlite](https://pglite.dev) (a real Postgres engine that runs in memory inside the test process). Each test file gets its own empty database with the real migrations applied, so the real SQL, constraints, and the partitioned `feedback` table are tested, and your demo data can never affect the results.

## Configuration

Environment variables are read in one place, `server/src/config.ts`. See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | API port |
| `AI_MODE` | `mock` | `mock` runs with no API key and returns clearly labeled fake AI output. `anthropic` is reserved for the Anthropic integration (not built yet). |
| `DATABASE_URL` | `postgres://feedback:feedback@localhost:5433/feedback` | Postgres connection string (matches `docker-compose.yml`) |

## API

Errors always look like `{ "error": { "code", "message" } }`.

| Endpoint | What it does |
|---|---|
| `GET /api/health` | Readiness: 200, or 503 `degraded` if the database is down |
| `GET /api/users` | Users for the fake-login dropdown |
| `POST /api/feedback` | Submit a request `{ title, description, submitterName? }`. Returns 201 `{ feedback, issue }`. Anonymous by default |
| `GET /api/feedback/:issueId` | All feedback rolled up into one issue (404 if the issue does not exist) |
| `GET /api/issues` | `{ issues, total, statusCounts, supportedIssueIds }`, sorted by demand score, then priority, then last updated. `supportedIssueIds` lists the issues the caller has said "Me too" on (empty when anonymous) |
| `GET /api/issues/:id` | `{ issue, notes }` (notes oldest first, with the author name) |
| `PATCH /api/issues/:id` | **PM only.** `{ priority?: LOW\|MED\|HIGH\|null, status?, archived?: true }`. Unknown fields are rejected. Archive is one-way |
| `POST /api/issues/:id/notes` | **PM only.** `{ note }`. Returns 201 `{ note }` |
| `PUT` / `DELETE /api/issues/:id/support` | **Any logged-in user.** "Me too" on or off. Idempotent. 409 on an archived issue. Returns `{ issue }` |
| `POST /api/issues/tickets` | **PM only.** `{ issueIds, targetDate }`. Creates **mock** Jira epics (`MOCK-<id>`, fake `mock-jira.invalid` links) and moves `NEW` / `UNDER_REVIEW` issues to `IN_BACKLOG`. Archived issues and issues that already have a ticket are skipped and reported: `{ created, skipped }`. 404 if any id does not exist |
| `POST /api/jobs/refresh` | **PM only.** "Refresh now": recomputes counts and demand for all issues. Returns `{ run: { ranAt, durationMs, issuesChecked, issuesChanged } }` |
| `GET /api/jobs/refresh` | `{ lastRun }`, or `{ lastRun: null }` if it has never run |

`GET /api/issues` filters (all optional): `status` and `priority` (comma list or repeated; `priority` also accepts `UNSET`), `updated_from` and `updated_to` (inclusive `YYYY-MM-DD`, UTC), `include_archived=true`. Bad values return 400.

**Fake login, not security.** The client sends `X-User-Id: <user id>`. No header means an anonymous visitor. An unknown id gets 401. Anyone can claim to be anyone, so this only demonstrates the roles. PM-only endpoints return 401 with no user and 403 to regular users, and are enforced on the server, not just hidden in the UI.

**`updated_at` means something.** It is set on create and changes only when something really changes (new feedback, "Me too" added or removed, a note, a PM edit, a ticket). Saving the same value again, or a Refresh that finds nothing new, leaves it alone, so the "last updated" filter stays truthful.

**Anonymous by default.** Leaving the name out (or typing "Anonymous") stores the request with no user, even if you are logged in.

**Triage is still a stub.** The seed groups requests into issues using a hidden theme label. Requests submitted through the app each become their own issue until the AI triage chunk groups duplicates.

## Data model

Tables are created by `server/src/db/migrations/`: `001_init.sql` (`users`, `issues`, `feedback`, `notes`, `issue_support`) and `002_job_runs.sql` (`job_runs`, one row per Refresh, so "last refreshed" survives a restart). Key points:

- `feedback` is **partitioned by `created_at` year** (2024 to 2027, plus a default partition), so old years can be excluded or detached.
- `issues` hold the rolled-up synopsis, counts, priority, status, and (later) AI scores and the Jira ticket reference.
- Seed data (`server/src/db/seed/`) is 47 deliberately messy requests with duplicates, near-duplicates, and two emerging themes. For now they are grouped into 15 issues by a hidden theme label, with a small demo overlay (statuses, priorities, two mock tickets, 12 "Me too") so every kind of issue shows up. The AI triage chunk replaces the grouping.

## Project structure

```
.
├── shared/                  @feedback/shared: API types, enum lists and route paths used by both sides
│   └── src/                 constants.ts (values), types.ts (wire-format types), index.ts
├── server/                  Node + Express + TypeScript API
│   └── src/
│       ├── index.ts         Process entry point
│       ├── app.ts           Builds the Express app from a config and a database
│       ├── config.ts        Validated environment config
│       ├── constants.ts     Server-only constants; re-exports the shared ones so imports stay in one place
│       ├── logger.ts        JSON-lines logger
│       ├── db/              Pool, migration runner, migrations/, seed/
│       ├── middleware/      Fake-login identity + PM-only guard, error handling (consistent JSON errors)
│       ├── routes/          HTTP routes: parse and validate, then call a service
│       ├── services/        Business rules (feedback, issues, "Me too", tickets, refresh, status rules, triage stub)
│       ├── repositories/    All SQL, one file per table
│       ├── tickets/         TicketProvider interface and the mock Jira provider
│       ├── scripts/         CLI entry points: db:migrate and db:seed
│       └── test/            Test helpers (in-memory PGlite database, HTTP helpers, fixtures)
├── client/                  React + TypeScript (Vite)
│   └── src/
│       ├── api/             All HTTP calls live here (one fetch wrapper, one file per resource)
│       ├── context/         Fake-login current user (remembered in localStorage)
│       ├── hooks/           Data hooks (React Query for issues, details, "Me too"; health check)
│       ├── components/      Header pieces, filter bar, issues table and rows, "Me too" button
│       ├── pages/           Issues and Submit pages
│       ├── screens/         Screen tests (one file per area), run against the fake API
│       ├── test/            Test helpers: fake API, render helper, setup
│       ├── utils/           Small tested helpers (filters <-> URL, retry with backoff, stored user)
│       └── App.tsx          Header, navigation and routes
├── docker-compose.yml       Local Postgres ("rocky", port 5433)
├── PLAN.md                  Plan, data model, build order
├── DECISIONS.md             Technical decisions and alternatives
└── prompts.txt              Log of every prompt used to build this
```

## Next steps / not done

The web app so far has the fake login, the Submit page and the read-only Issues table with filters and "Me too". The PM controls (priority, status, notes, archive, tickets, Refresh now) and all the AI work are still to be built. The build order is in [PLAN.md](PLAN.md) (14 chunks). Deliberately deferred items, such as real authentication, real Jira integration, further "Me too" anti-spam, a roadmap view, and embeddings for duplicate detection, are listed in PLAN.md under "Next steps". Also not done yet: a job or migration that creates the next year's `feedback` partition (until then, rows from 2028 on go to the default partition).
