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

- **What:** 47 deliberately messy requests across 15 themes, dated relative to "now" so the demo always looks recent. Each request gets its own issue until the AI triage chunk replaces that stub with real grouping. *(Changed by decision 30: the seed now groups by label.)*
- **Why:** The UI chunks need data before the AI exists. Each seed item also carries a `group` label (never stored in the database) that the eval script will use as ground truth for duplicate detection.

## 15. Database tests run on in-memory Postgres (PGlite)

- **What:** Tests that touch the database use PGlite, a real Postgres engine compiled to WASM, running inside the test process. Each test file creates its own empty database and applies the real migrations. A small adapter (`server/src/test/db.ts`) gives it the part of the `pg.Pool` interface the app uses.
- **Why:** Partitioning, CHECK constraints, sorting, date filters, and the demand-score SQL are database behaviour, so a hand-written fake would test the fake, not the SQL. PGlite needs no Docker, no shared test database, and no setup, and tests cannot go stale or fail because data changed.
- **Trade-offs:** One extra dev dependency. PGlite is a single connection with `C` collation, so tests must not depend on text sort order (one test did and was fixed). A few Postgres features may differ from a real server; the app itself still runs on Postgres 16.
- **Alternatives:** Hand-written fake repositories (double the code, re-implements the filter rules, SQL bugs pass). A separate `feedback_test` database in Docker (what this replaced: skipped silently when Postgres was down).

## 16. Health check is a readiness check

- **What:** `/api/health` returns 503 and `"degraded"` when the database is unreachable. The database is injected into `createApp`, so tests use a fake that is up or down.
- **Why:** "The API is running" is not useful if it cannot reach its data. The client retries on a non-OK response, so a brief database blip recovers on its own.

## 17. Client health check retries and cancels properly

- **What:** Failures retry with exponential backoff (1s, 2s, 4s, four attempts), and a manual Retry button appears after that. One `AbortController` per run cancels the in-flight `fetch` and any pending wait on unmount or retry. The retry logic is a small utility with its own tests.
- **Why:** An earlier version only ignored the result of a request it never cancelled, and did not retry.

## 18. Arrow functions only, enforced by lint

- **What:** `func-style: expression` and `prefer-arrow-callback` in ESLint, plus a project rule.
- **Why:** One consistent style, and the linter catches slips. Cost: `const` functions are not hoisted, so helpers must be defined before use.

## 19. API layers: routes, services, repositories

- **What:** Routes parse and validate input (zod) and call a service. Services hold the rules and own transactions. Repositories hold all SQL and return camelCase objects with real numbers and plain `YYYY-MM-DD` dates. Errors are thrown as `AppError` or `ZodError` and become one JSON shape in a single handler.
- **Why:** Each layer changes for a different reason, and one filter builder serves the list, the total, and the per-status counts, so they cannot disagree.
- **Cost:** More files than handlers with inline SQL, for an app this small.

## 20. Anonymous by default, and filter semantics

- **What:** A submission is anonymous (no user stored) unless the person types a real name. The "last updated" filter uses inclusive UTC calendar days. `statusCounts` ignores the status filter so the filter options keep their counts, and `total` ignores all filters except the archived toggle.
- **Why:** Anonymous matches the stated default and avoids attaching a name by accident. Inclusive whole days avoid off-by-one surprises at the boundaries (covered by tests).
- **Cost:** Date filters are UTC, not the viewer's local time zone.

## 21. One write path for issue edits, with the `updated_at` rule inside it

- **What:** PM edits (priority, status, archive) and ticket creation all go through one repository function, `updateIssue`. It compares each new value with the stored one in SQL and moves `updated_at` only if something really changed. Refresh and "Me too" use the same idea through `recomputeIssueCounts`, which also runs for one issue or for all of them.
- **Why:** `updated_at` drives the date filter. Four different writers each re-implementing "bump only on change" would drift. Saving the same value twice, or a Refresh that finds nothing new, must not make issues look freshly updated.
- **Cost:** The update SQL is built dynamically from the fields given, which is a little harder to read than fixed queries. Tests cover each field and the no-change case.

## 22. Mock tickets: provider interface, derived keys, called outside the transaction

- **What:** `TicketProvider` is an interface injected into `createApp`. The mock derives the key from the issue id (`MOCK-12`, link on `mock-jira.invalid`), so it needs no stored counter. Bulk creation calls the provider first, then saves all results in one short transaction. Archived issues and issues with a ticket are skipped and reported, not treated as errors. An unknown id fails the whole request with 404 and creates nothing.
- **Why:** A real Jira call is a slow network request and must not hold a database connection. The skip rule makes the button safe to press twice. Failing on unknown ids avoids half-applied batches.
- **Cost:** If saving fails after the provider succeeds, a ticket exists with nothing pointing at it. Harmless for the mock. A real provider would need a cleanup step.

## 23. "Last refreshed" is stored in a `job_runs` table

- **What:** Each Refresh writes one row (time, duration, issues checked, issues changed). `GET /api/jobs/refresh` returns the latest.
- **Why:** The answer must survive a server restart, and the history is free. An in-memory value would show "never" after every restart.
- **Alternative:** Keep it in memory (no migration, but resets on restart).

## 24. "Me too" rules

- **What:** Any logged-in user, PMs included, can add or remove their own "Me too". Both are idempotent (the primary key allows one per user). An archived issue returns 409. Counts are recomputed from the rows after every change, not incremented.
- **Why:** Recomputing means the score cannot drift from the stored rows. Idempotence makes retries and double clicks safe.

## 25. A compiled `shared/` package for API types and constants

- **What:** `@feedback/shared` (an npm workspace) holds the wire-format types (`Issue`, `Feedback`, request bodies, `HealthResponse`, ...) and the values both sides need (route paths, status/priority lists, field limits, the `X-User-Id` header name). It is compiled to `shared/dist/` by `npm run build:shared`, which the install, dev, test, typecheck and build scripts run first. Timestamps are `string` there because that is what JSON delivers. `server/src/constants.ts` re-exports the shared values, so no existing server import changed.
- **Why:** The client was about to copy the server's shapes by hand, and a renamed field would only fail at runtime. `server/src/sharedContract.test.ts` now fails the build if the server's real return types or zod schemas drift from the shared types, and checks that the re-exported constants are the shared ones. I confirmed it catches drift by adding a field on one side only.
- **Alternatives:** (1) Types-only package with no build step, simpler, but the enum lists would be duplicated and could disagree. (2) Move the zod schemas into shared too, the strongest guarantee, but the client would then depend on zod. I chose neither: the compiled package plus a drift test.
- **Cost:** A build step. Editing `shared/src/` while dev servers run needs `npm run build:shared`. A stray tsconfig above this repo (`~/projects/tsconfig.json`) breaks Vite when it loads built files, so `shared/tsconfig.json` includes `dist` to give Vite a nearer config.

## 26. Longer hook timeout for the in-memory database tests

- **What:** `server/vitest.config.ts` sets `hookTimeout` to 30s (default 10s).
- **Why:** Each database test file boots its own PGlite in a `beforeAll`. In a cold run, 7 starting in parallel sometimes passed 10s (2 failures in 4 cold runs before the change, 0 in 3 after). The tests were fine; the setup was slow.
- **Cost:** A genuinely hung setup now takes 30s to report instead of 10s.

## 27. The client's tools: React Router, React Query, and screen tests with a fake API

- **What:** `react-router-dom` for the two pages and the URL, `@tanstack/react-query` for loading data, and Testing Library with jsdom for screen tests. The screen tests run the whole app against `client/src/test/fakeApi.ts`, a small in-memory stand-in for the server that records every request.
- **Why:** The filters must live in the URL, so a router is needed anyway. React Query gives loading, error, retry and refetch states for free, which is most of what this UI does. Testing whole screens against a fake API checks what a person sees and what the client sends, without a server or a database.
- **Alternatives:** A hand-written router and plain `fetch` hooks (no dependencies, but more code to own and test). Mocking each API function per test (shorter, but then the real request building is never exercised).
- **Cost:** Three runtime/dev dependency groups. The fake API can drift from the real server, so it copies the rules the screens depend on (filtering, "Me too" scoring, 401 without a user), and the shared types keep the response shapes honest. It does not simulate date filters, so those are tested only as "the right query is sent".
- **Checked:** I broke the code on purpose in seven places (for example "Me too" shown on archived issues, sending a name for anonymous submits) and each break failed at least one test.

## 28. The URL is the filter state

- **What:** The Issues page reads its filters from the address bar and writes changes back to it. The URL uses the same parameter names as the API (`status=NEW,PLANNED&priority=UNSET&updated_from=...`), and one function builds that string for both. Values are written in a fixed order, and unknown or invalid values in a pasted URL are ignored. Filter changes replace the history entry instead of adding one.
- **Why:** A filtered view can be shared or reloaded, and there is no second copy of the state to keep in sync. Using the API's names means the address bar shows exactly what the server was asked.
- **Cost:** Dates are read as UTC days, like the server, so the quick presets are UTC too and can differ from the viewer's local "today" for a few hours.

## 29. `GET /api/issues` returns `supportedIssueIds`

- **What:** The list response now includes the ids of the issues the caller has said "Me too" on (empty for an anonymous visitor). It is not affected by the filters.
- **Why:** The button has to show pressed or not, and survive a reload. The server is the only place that knows. No database change and no change to the `Issue` type.
- **Alternatives:** A `supportedByMe` flag on every issue (handier in the UI, but it widens `Issue`, so every response that returns an issue would need it). Remembering clicks only in the browser (wrong after a reload or on another browser).
- **Cost:** One extra small query per list request.

## 30. The demo seed groups requests by theme and adds a demo overlay

- **What:** `db:seed` now creates one issue per theme (15) instead of one per request (47), using the hidden `group` label in the seed file. A small overlay (`server/src/db/seed/demoState.ts`) then sets statuses and priorities for six themes, gives two of them a mock ticket with a target date, and adds 12 "Me too" rows from people who did not report that theme. Counts are stored already correct, so a Refresh on fresh seed data changes nothing. Seed tickets are made by the same function as the mock provider's.
- **Why:** With one issue per request, every demo issue had one report, no "Me too", status NEW and no ticket, so the UI could not show most of what it does. This gives the demo busy and quiet issues across every kind of state.
- **Alternatives:** A separate `db:seed:demo` script on top of the raw data (keeps the messy one-per-request data available, but needs a second command to see anything useful). Clicking through the UI by hand (not repeatable).
- **Cost:** It is a stub, like the one it replaces. The grouping uses the answer key that the future eval script is meant to check the AI against, so it must be removed when AI triage lands. The overlay is keyed by that same label, so it will need re-keying to whatever issues the AI creates. An issue's `updated_at` is its latest request, not the time the overlay was applied.
