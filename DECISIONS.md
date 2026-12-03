# Decisions

Each entry: what we chose, why, and what we gave up. Entries marked *(planned)* are decided but not built yet.

## 1. Postgres via Docker for the database

- **Why:** The spec asks for `feedback` partitioned by `created_at` year. Postgres supports real declarative partitioning.
- **Alternatives:** SQLite (zero setup, but partitioning could only be simulated).
- **Cost:** Reviewers need Docker.

## 2. Duplicate detection: TF-IDF candidates, then an LLM decision *(planned)*

- **What:** A local TF-IDF step picks the closest existing issues. Claude then decides whether to attach, link, or create a new issue. Retrieval sits behind a `CandidateRetriever` interface.
- **Why:** Cheap and explainable, no extra service or API key, and it also works in mock mode.
- **Alternatives:** A vector DB (overkill for tens of issues). pgvector in Postgres (needs a second vendor for embeddings, since Anthropic has none, plus a fake embedding scheme for mock mode). Sending every issue to Claude each time (best recall now, but does not scale).
- **Cost:** Keyword matching misses paraphrased duplicates. The eval script will report retrieval recall separately, so the weakness is measured. pgvector is the planned upgrade if recall is poor.

## 3. Mock ticket provider instead of real Jira *(planned)*

- **What:** A `TicketProvider` interface with a clearly labeled mock implementation that returns fake keys like `MOCK-101`.
- **Why:** No Jira or Atlassian MCP server is available here, and MCP tools are for the coding agent, not the running app. A mock keeps the demo reliable.
- **Alternatives:** Jira Cloud REST API; the server acting as an MCP client to Atlassian's MCP server.
- **Cost:** No real tickets are created. A real provider drops in behind the same interface.

## 4. "Refresh now" button instead of a scheduled job *(planned)*

- **What:** The twice-daily count job becomes a PM-only button that runs the same recompute function. It also runs after each triage.
- **Why:** No scheduler to run or explain, and the demo never shows stale numbers.
- **Alternatives:** `node-cron` in the server process.

## 5. Ranking: `demand_score = feedback_count + 0.5 * support_count` *(planned)*

- **What:** "Me too" support counts at half weight. One per user per issue, enforced by the database.
- **Why:** Quick agreement is a weaker signal than writing a request, and the half weight limits what a button spammer can do.
- **Cost:** Anti-spam beyond that (daily cap, blocking the shared Anonymous user, real login) is deferred. With a fake login, one person can still switch users, and the README says so.

## 6. Fake identity, with PM-only writes enforced on the server *(planned)*

- **What:** The login dropdown sends a user id in an `X-User-Id` header. The server looks up the role and rejects PM-only writes.
- **Why:** The brief asks for no real login. Enforcing on the server (not just hiding buttons) keeps the PM-only rule real.
- **Cost:** Not real security. Anyone can pick any user.

## 7. Monorepo with npm workspaces; folders `server/` and `client/`

- **Why:** One install and one set of scripts. The folder name `client/` matches the project's editor rules, which target `client/**`.
- **Alternatives:** Separate repos; pnpm or Turborepo (more tooling than a take-home needs).

## 8. Server compiles with `tsc` (NodeNext) to `dist/`; `tsx` for dev

- **Why:** A real build output for `npm start`, and fast reloads in dev.
- **Detail:** `tsconfig.json` includes test files so editors and Vite resolve them. `tsconfig.build.json` excludes them for the build. A stray `tsconfig.json` in a parent folder of the repo broke test transforms until tests were covered by the server's own config.
- **Cost:** Imports need `.js` extensions under NodeNext.

## 9. AI mode defaults to `mock`

- **Why:** The app must run with no API key, and a missing key should never crash a demo. The UI shows a "MOCK AI" banner whenever mock mode is on, so nobody mistakes it for real output.

## 10. Postgres on port 5433 in a container named `rocky`

- **Why:** Other Postgres containers on this machine use 5432. A unique container name, host port, and compose project name (`metacto-eval`, which also prefixes the data volume) keep this project from clashing with them.
- **Cost:** Anyone running it elsewhere must use port 5433 or set `DATABASE_URL`.

## 11. How `feedback` is partitioned

- **What:** Range partitions by `created_at` year (2024 to 2027) plus a default partition. The primary key is `(id, created_at)` and `id` is `bigserial`.
- **Why:** Postgres requires the partition key in the primary key of a partitioned table, and identity columns on partitioned tables need Postgres 17 (we run 16). The default partition means an insert outside the listed years never fails. Tests check rows land in the right partition and that queries on one year skip the others (partition pruning).
- **Cost:** Something must create each new year's partition. Until then, rows from 2028 on go to the default partition. This is listed as not done in the README.

## 12. `feedback.submitter_name` added; `user_id NULL` means anonymous

- **What:** A new `submitter_name` column (default `Anonymous`) on `feedback`. There is no "Anonymous" user row.
- **Why:** The submit form takes a name, and requests imported from Zendesk come from people with no account here. This is a small addition to the data model in the brief.
- **Alternative:** A seeded "Anonymous" user row (everything anonymous would share one identity, which would also complicate "Me too").

## 13. Plain SQL migrations and a tiny runner

- **Why:** A few migration files and a short runner (`schema_migrations` table, one transaction per file) are easy to read and explain. The SQL is the documentation.
- **Alternatives:** A migration library or an ORM (more tooling and concepts than this project needs).
- **Detail:** Enum-like values (roles, statuses, priorities) live in `server/src/constants.ts` and are mirrored by SQL CHECK constraints. A database test inserts every constant value and rejects others, so the two cannot drift silently.

## 14. Seed data: one issue per request for now, with ground-truth labels

- **What:** 47 deliberately messy requests across 15 themes, dated relative to "now" so the demo always looks recent. Each request gets its own issue until the AI triage chunk replaces that stub with real grouping.
- **Why:** The UI chunks need data before the AI exists. Each seed item also carries a `group` label (never stored in the database) that the eval script will use as ground truth for duplicate detection.

## 15. Database tests use real Postgres, in a separate `feedback_test` database

- **Why:** Partitioning, CHECK constraints, and the primary-key rules are database behaviour. A mock would prove nothing about them.
- **Detail:** Tests live in one file so parallel test files cannot collide on the shared database. If Postgres is down they show as skipped, not passed.
- **Alternatives:** An in-memory fake or SQLite (cannot test Postgres partitioning). A fresh container per run (slow).

## 16. Health check is a readiness check

- **What:** `/api/health` returns 503 and `"degraded"` when the database is unreachable. The database is injected into `createApp`, so tests use a fake that is up or down.
- **Why:** "The API is running" is not useful if it cannot reach its data. The client retries on a non-OK response, so a brief database blip recovers on its own.

## 17. Client health check retries and cancels properly

- **What:** Failures retry with exponential backoff (1s, 2s, 4s, four attempts), and a manual Retry button appears after that. One `AbortController` per run cancels the in-flight `fetch` and any pending wait on unmount or retry. The retry logic is a small utility with its own tests.
- **Why:** An earlier version only ignored the result of a request it never cancelled, and did not retry.

## 18. Arrow functions only, enforced by lint

- **What:** `func-style: expression` and `prefer-arrow-callback` in ESLint, plus a project rule.
- **Why:** One consistent style, and the linter catches slips. Cost: `const` functions are not hoisted, so helpers must be defined before use.
