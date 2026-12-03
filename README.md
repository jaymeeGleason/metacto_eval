# Feature Intelligence System

An AI-first tool that turns unstructured feature requests and issue reports into grouped, prioritized, explained product decisions. Product managers review AI-grouped issues instead of raw tickets.

> **Status: work in progress (scaffolding and database done).** The repo has an API with a health endpoint (it checks Postgres), the database schema with year-partitioned feedback, 47 seeded demo requests, and a React page that calls the API. The feature screens and the AI come next. See [PLAN.md](PLAN.md) for the full plan and build order, and [DECISIONS.md](DECISIONS.md) for the reasoning behind technical choices.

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
npm run build       # builds server (dist/) and client (dist/)
```

The database tests run against a separate `feedback_test` database in the same Postgres, so they never touch demo data. They need `npm run db:up` first. If Postgres is not running they show as **skipped** in the test output, not as passed.

## Configuration

Environment variables are read in one place, `server/src/config.ts`. See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | API port |
| `AI_MODE` | `mock` | `mock` runs with no API key and returns clearly labeled fake AI output. `anthropic` is reserved for the Anthropic integration (not built yet). |
| `DATABASE_URL` | `postgres://feedback:feedback@localhost:5433/feedback` | Postgres connection string (matches `docker-compose.yml`) |

## Data model

Tables are created by `server/src/db/migrations/001_init.sql`: `users`, `issues`, `feedback`, `notes`, `issue_support`. Key points:

- `feedback` is **partitioned by `created_at` year** (2024 to 2027, plus a default partition), so old years can be excluded or detached.
- `issues` hold the rolled-up synopsis, counts, priority, status, and (later) AI scores and the Jira ticket reference.
- Seed data (`server/src/db/seed/`) is 47 deliberately messy requests with duplicates, near-duplicates, and two emerging themes. For now each request gets its own issue. The AI triage chunk will group them.

## Project structure

```
.
├── server/                  Node + Express + TypeScript API
│   └── src/
│       ├── index.ts         Process entry point
│       ├── app.ts           Builds the Express app from a config and a database
│       ├── config.ts        Validated environment config
│       ├── constants.ts     Status codes, routes, defaults, enum value sets
│       ├── logger.ts        JSON-lines logger
│       ├── db/              Pool, migration runner, migrations/, seed/
│       ├── middleware/      Error handling (consistent JSON errors)
│       ├── routes/          HTTP routes (currently /api/health)
│       ├── scripts/         CLI entry points: db:migrate and db:seed
│       └── test/            Test helpers (test database)
├── client/                  React + TypeScript (Vite)
│   └── src/
│       ├── api/             All HTTP calls live here
│       ├── hooks/           Data hooks (loading, error, retry states)
│       ├── utils/           Small tested helpers (retry with backoff)
│       └── App.tsx          Health check page
├── docker-compose.yml       Local Postgres ("rocky", port 5433)
├── PLAN.md                  Plan, data model, build order
├── DECISIONS.md             Technical decisions and alternatives
└── prompts.txt              Log of every prompt used to build this
```

## Next steps / not done

The feature screens and the AI are still to be built. The build order is in [PLAN.md](PLAN.md) (14 chunks). Deliberately deferred items, such as real authentication, real Jira integration, further "Me too" anti-spam, a roadmap view, and embeddings for duplicate detection, are listed in PLAN.md under "Next steps". Also not done yet: a job or migration that creates the next year's `feedback` partition (until then, rows from 2028 on go to the default partition).
