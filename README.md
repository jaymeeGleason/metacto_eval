# Feature Intelligence System

An AI-first tool that turns unstructured feature requests and issue reports into grouped, prioritized, explained product decisions. Product managers review AI-grouped issues instead of raw tickets.

> **Status: work in progress (scaffolding done).** Right now the repo contains only the project skeleton: an API with a health endpoint and a React page that calls it. See [PLAN.md](PLAN.md) for the full plan and build order, and [DECISIONS.md](DECISIONS.md) for the reasoning behind technical choices.

## Prerequisites

- Node.js 22 or newer (developed on 24)
- npm 10 or newer
- Docker (for Postgres; not used by the code yet, arrives in the database chunk)

## Install and run

```bash
# 1. Install all workspaces
npm install

# 2. Optional: copy the environment template (defaults work without it)
cp .env.example .env

# 3. Start the API (http://localhost:3001)
npm run dev:server

# 4. In a second terminal, start the client (http://localhost:5173)
npm run dev:client
```

The client proxies `/api` to the API, so open http://localhost:5173. With the default `AI_MODE=mock` the page shows a "MOCK AI" banner.

Start Postgres (not needed yet):

```bash
npm run db:up      # starts Postgres 16 on localhost:5432
npm run db:down
```

## Test, lint, build

```bash
npm test            # server tests (vitest)
npm run lint        # eslint
npm run typecheck   # tsc, including test files
npm run build       # builds server (dist/) and client (dist/)
```

## Configuration

Environment variables are read in one place, `server/src/config.ts`. See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | API port |
| `AI_MODE` | `mock` | `mock` runs with no API key and returns clearly labeled fake AI output. `anthropic` is reserved for the Anthropic integration (not built yet). |

## Project structure

```
.
├── server/                  Node + Express + TypeScript API
│   └── src/
│       ├── index.ts         Process entry point
│       ├── app.ts           Builds the Express app from a config object
│       ├── config.ts        Validated environment config
│       ├── constants.ts     Status codes, routes, defaults
│       ├── logger.ts        JSON-lines logger
│       ├── middleware/      Error handling (consistent JSON errors)
│       └── routes/          HTTP routes (currently /api/health)
├── client/                  React + TypeScript (Vite)
│   └── src/
│       ├── api/             All HTTP calls live here
│       ├── hooks/           Data hooks (loading and error states)
│       └── App.tsx          Health check page
├── docker-compose.yml       Local Postgres
├── PLAN.md                  Plan, data model, build order
├── DECISIONS.md             Technical decisions and alternatives
└── prompts.txt              Log of every prompt used to build this
```

## Next steps / not done

The whole product is still to be built. The build order is in [PLAN.md](PLAN.md) (14 chunks). Deliberately deferred items, such as real authentication, real Jira integration, further "Me too" anti-spam, a roadmap view, and embeddings for duplicate detection, are listed in PLAN.md under "Next steps".
