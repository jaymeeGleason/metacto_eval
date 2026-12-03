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
