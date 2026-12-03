# Feature Intelligence System: Plan

Status: **DRAFT, awaiting approval. No code has been written yet.**

An AI-first system that turns unstructured feature requests and issue reports into prioritized, explained product decisions.

## 1. Problem focus

Product teams drown in duplicate and overlapping requests from support, customers and internal stakeholders. We focus on the **moment a request is submitted**. An AI triage step extracts the underlying customer need, matches the request to existing issues, and keeps the rollup count and priority signals current. PMs review grouped issues instead of raw tickets. Scoring, decision briefs and stakeholder updates build on that triage.

AI changes the workflow: PMs never manually group requests. They review and correct AI groupings.

## 2. Core requirements coverage

| # | Requirement | How we cover it |
|---|---|---|
| 1 | Submit a request (title and description) | Submit page, anonymous by default |
| 2 | View and discover existing requests | Everyone sees everything: Browse and the full issues list are open to all roles |
| 3 | Express interest or support | **"Me too"** button (`issue_support` table), counted in the ranking at half weight, one per user per issue (section 5a) |
| 4 | Understand grouping, evaluation, prioritization | Each issue shows its AI synopsis, customer need, AI scores with written rationale, PM priority and status |


## 3. Decisions already made

| Question | Answer |
|---|---|
| Database | **Postgres via Docker**, with real year partitioning on `feedback` |
| Visibility | **Everyone sees everything** (all pages, all data). Only PMs (`admin`) can write PM data: priority, notes, archive, ticket creation, refresh. |
| Epics | **No `epics` table.** Epic tickets are created in Jira. We store only the returned ticket key, URL and target date on the issue. |
| Count job | **"Refresh now" button** runs the job on demand. No cron, no `node-cron`. |
| Roadmap view | **Removed from the MVP**, added after the rest is done. The target date still shows in the issues table. |
| AI extras | **Decision brief, emerging themes and stakeholder update drafts are all must-haves** (the customer cares most about them). Nothing in the AI layer is cut. |
| Duplicate retrieval | **Plain Postgres, no vector DB and no pgvector.** Local TF-IDF behind a `CandidateRetriever` interface. Embeddings and pgvector go in next steps. TF-IDF is also needed for mock mode. |
| Ticketing | **Mock only for now.** A clearly labeled mock `TicketProvider` generates fake Jira-style keys. Real Jira is a next step. |
| "Me too" anti-spam | **Deferred.** No real login. Only the structural one-per-user-per-issue rule ships. The rest is a next step (section 13). |

## 4. Architecture

```
client/ (Vite, React, TS)  ->  server/ (Node, Express, TS, Zod)  ->  Postgres (Docker)
                                    |
                                    v
                               server/src/ai/
                      prompts/ | schemas | provider | pipeline
                               |
                    Anthropic API  or  MOCK provider
```

- **Monorepo** with `server/` and `client/`. A root README documents setup and commands.
- **AI module** at `server/src/ai/`:
  - `prompts/*.md`: all prompts live in files, never inline.
  - `schemas.ts`: Zod schemas for every AI output.
  - `provider.ts`: `AiProvider` interface with `AnthropicProvider` and `MockProvider`.
  - `pipeline/`: `triage`, `score`, `brief`, `statusUpdate`.
- **Structured outputs:** Anthropic tool-use with a JSON schema, validated with Zod. On invalid output: one retry, then a graceful fallback (feedback saved as unassigned, flagged "needs review"). A bad AI response never blocks a submission.
- **Mock mode:** `AI_MODE=mock` gives deterministic, rule-based output. The UI shows a visible "MOCK AI" banner. Every AI-produced record stores `ai_source` (`anthropic` or `mock`).
- **Duplicate detection:**
  - Anthropic has no embeddings API, so we avoid adding a vector DB.
  - Step 1: a local TF-IDF/BM25 pass picks the top ~5 candidate issues.
  - Step 2: Claude decides whether to attach, link as related, or create a new issue, with confidence and a rationale.
  - It's cheap, explainable, and works in mock mode.
- **Zendesk:** simulated only, with a seed script and a small JSON import endpoint.
- **Ticketing:** a `TicketProvider` interface in `server/src/tickets/`, mirroring the AI provider idea. Only `MockTicketProvider` ships for now. It creates fake keys like `MOCK-101` and clearly labeled fake URLs, and the UI shows a "MOCK TICKETS" label. A real Jira provider can be added later behind the same interface without touching the rest of the app.
- **Fake identity:** the login dropdown stores the chosen user id, and the client sends it as an `X-User-Id` header. The server looks up the role and enforces PM-only writes. This is not real security (anyone can pick any user), and the README will say so.

## 5. Data model (Postgres)

| Table | Fields |
|---|---|
| `users` | id, name, role (`user` / `admin`), created_at. There is no "Anonymous" user row. |
| `feedback` | id, user_id (nullable; NULL means anonymous), `submitter_name` (default `Anonymous`), issue_id (nullable until triage), title, description, `need_statement` (AI-extracted), created_at, updated_at, archived_at. **Partitioned by `created_at` year** (2024 to 2027 plus a default partition). Primary key is `(id, created_at)`. |
| `issues` | id, title, description (AI synopsis), `customer_need`, feedback_count, `support_count`, `demand_score`, `priority` (LOW/MED/HIGH), `status`, `theme`, `scores` (JSON with rationale), `ai_source`, `jira_key`, `jira_url`, `target_date`, created_at, updated_at, archived_at |
| `notes` | id, user_id, issue_id, note, created_at, updated_at, deleted_at |
| `issue_support` | issue_id, user_id, created_at. **Primary key (issue_id, user_id)**: one "Me too" per user per issue. *(new)* |
| `status_updates` | id, issue_id, from_status, to_status, draft, ai_source, created_at. Used in Phase 3. *(new)* |

Notes:

- `feedback_count` counts non-archived, non-deleted feedback for the issue.
- `support_count` and `demand_score` (section 5a) are recomputed in the same job.
- The job runs from the **Refresh now** button and after each triage. There is no scheduler.
- `status` is one of NEW, UNDER_REVIEW, IN_BACKLOG, PLANNED, IN_PROGRESS, SHIPPED, DECLINED (default NEW). `priority` is nullable until a PM sets it.
  - **Auto-update:** creating the epic ticket for an issue sets its status to `IN_BACKLOG`. To avoid moving an issue backwards, it only applies when the current status is NEW or UNDER_REVIEW. An issue already PLANNED or later keeps its status.
  - **Manual update:** PMs can set any status from a dropdown on the issue (`PATCH /issues/:id`). PM only.
  - Every status change, auto or manual, is what triggers the stakeholder update draft in Phase 3. That includes the auto change to IN_BACKLOG.
- **`updated_at` rules** (it drives the date filter and the future auto-archive job, so it must mean something):
  - It is filled on insert (`updated_at = created_at` at creation), never null.
  - It changes only on meaningful changes: new feedback attached, "Me too" added or removed, note added, or a PM edit (priority, status, archive, ticket). The Refresh job updates it **only when a recomputed value actually changes**. Otherwise every refresh would make every issue look recently updated, and the filter and archive job would be useless.
  - It is set explicitly in the application's update queries, not by a blanket database trigger, for the same reason.
- Archive is a soft `archived_at`, with no hard delete. The UI shows a confirm modal first.
- `feedback.archived_at` is kept for a future auto-archive job. That job is out of scope for now, and when built it keys off `updated_at` (not `created_at`), so anything still being touched stays active.
- **Calendar:** there is no roadmap view for now. Each issue's `jira_key` and `target_date` show in the issues table. A roadmap/calendar view can later be derived from those two fields, with no separate table.

### 5a. Ranking with "Me too"

The brief says to sort by number of complaints, then priority. We add support to the first key at a lower weight:

```
demand_score = feedback_count + 0.5 * support_count
sort: demand_score DESC, then priority (HIGH > MED > LOW)
```

What ships in the MVP:

1. **One "Me too" per user per issue**, enforced by the primary key. Idempotent, and a user can toggle it off.
2. **Half weight.** Support counts 0.5 against 1.0 for a full report. Quick agreement is a weaker signal than writing a request.

**Deliberately deferred** (listed in section 13): a daily cap per user, and excluding users who already submitted to the same issue. Anonymous submissions have no user row, so "Me too" always needs a real (fake-login) user.

**Honest limit:** with a fake login dropdown, anyone can switch users and press "Me too" once per user. A single person can still inflate a score. Real protection needs real accounts (email or SSO login, verified identity). The README will say this.

The AI "customer impact" score also receives `feedback_count`, `support_count` and distinct-user counts as inputs.

## 6. Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/users` | Users for the fake-login dropdown *(built in Chunk 3)* |
| POST | `/feedback` | Submit feedback, triggers triage. Anonymous unless a real name is typed. Returns 201 `{ feedback, issue }` |
| GET | `/feedback/:issue_id` | All feedback under an issue |
| GET | `/issues` | Returns `{ issues, total, statusCounts }`, sorted by `demand_score` desc, then priority, then last updated. Optional filters: `status` and `priority` (each can repeat or be comma-separated), `updated_from` and `updated_to` (ISO dates, inclusive, matched against `updated_at`), `include_archived=true`. |
| GET | `/issues/:id` | Issue detail, including its notes (replaces a separate `GET /notes`) |
| PATCH | `/issues/:id` | Priority, status (any value), archive. **PM only.** |
| POST | `/issues/:id/notes` | Add a PM note. **PM only.** |
| PUT / DELETE | `/issues/:id/support` | Add or remove "Me too" for the current user. One per user per issue. |
| POST | `/issues/tickets` | Bulk create epic tickets (mock Jira for now) for selected issues, with a target date. Sets status to `IN_BACKLOG` (see section 5 for the rule). Returns `{ created, skipped }`: archived issues and issues that already have a ticket are skipped with a reason. Unknown id: 404, nothing created. **PM only.** |
| POST | `/jobs/refresh` | **Refresh now**: recompute counts and demand scores (and later rescore, themes). Returns `{ run }`. **PM only.** |
| GET | `/jobs/refresh` | `{ lastRun }`: when the last refresh ran, how long it took, how many issues it checked and changed (stored in `job_runs`) |
| POST | `/ai/issues/:id/brief` | Generate a decision brief  |

## 7. UI

- **Fake login:** a dropdown picks a user. There is no password. The role no longer hides pages. It only controls who can write PM data.
- **Everyone (user and PM) sees all pages and all data:**
  - Submit (name defaults to Anonymous, title, description).
  - Issues: sorted list (`demand_score` desc, then priority), expandable to show all feedback, notes, AI synopsis, scores and rationale, and the Jira link. Shows a "Me too" button for named users.
  - **Filters above the issues table**, open to everyone:
    - **Status:** multi-select with every status as an option (NEW, UNDER_REVIEW, IN_BACKLOG, PLANNED, IN_PROGRESS, SHIPPED, DECLINED), each shown with a count of matching issues.
    - **Priority:** multi-select (LOW, MED, HIGH), plus an "unset" option, since new issues have no priority yet.
    - **Date:** **last-updated** range (from and to), with quick presets: last 7, 30 and 90 days.
    - A "Clear filters" button and a result count ("12 of 31 issues").
    - Filters live in the URL query string, so a filtered view can be shared or reloaded. They are applied on the server through `GET /issues`, and the sort order never changes.
    - Archived issues are hidden by default. A "Show archived" toggle brings them back, so archived items stay reachable (nothing is deleted).
  - The issues table also shows the ticket key and target date once a ticket exists.
- **Only PMs (`admin`) get the controls to:**
  - Change priority (LOW/MED/HIGH dropdown), change status (dropdown with all statuses), add notes (modal), archive (confirm modal).
  - Bulk select issues and create Jira epic tickets with a target date.
  - Press **Refresh now**, which shows "last refreshed at".
  - Regular users see these as read-only values. The controls are hidden, and the server rejects the writes anyway.
- **PM-only AI actions** (merge suggestions, generating the decision brief, drafting stakeholder updates) follow the same rule. Their results are visible to everyone.

## 8. AI pipeline

Runs synchronously on `POST /feedback`:

1. Extract the **customer need** (the problem, not the proposed solution).
2. Retrieve candidate issues (TF-IDF), then Claude decides: attach, link as related, or create new. Confidence below a threshold means create new and surface a "possibly related" link for the PM.
3. Save the result, then recompute `feedback_count`.

Later phases:

- **Scoring** at the issue (rollup) level, with configurable criteria (customer impact, strategic fit, effort, retention risk). Each score has a written rationale.
  - *Trade-off:* the brief says "score each request". Scoring the rollup is cheaper and more meaningful, and we re-score as the count changes.
- **Decision brief** for a single issue, plus a "top issues" overview for leaders.
- **Stakeholder update draft** when an issue's status changes. It's shown in a modal for the PM to copy. Nothing is sent.
- **Emerging themes:** the Refresh now run compares recent growth by theme and flags the fastest-growing ones.

## 9. Build order

Medium-size chunks: each is a coherent slice (about 20 to 40 minutes of work, 5 to 15 files) that leaves the project building with tests passing. I stop after each chunk and explain what I did and why, so you can review and understand it. You make the commits.

**Phase 1: scaffolding and MVP (AI stubbed)**

1. **Scaffolding:** monorepo, TypeScript, lint, vitest, `docker-compose.yml` for Postgres, server health endpoint, client "hello", README skeleton, `DECISIONS.md`.
2. **Database and seed data:** schema, migrations, year partitioning on `feedback`, seeded users, and 30 to 50 messy requests with duplicates, near-duplicates and a few emerging themes. Until the AI triage chunk lands, a stub groups requests by their hidden theme label and applies a demo overlay (statuses, tickets, "Me too"), see DECISIONS 30.
3. **Core API (done):** fake-identity middleware (`X-User-Id`, PM-only guard), `POST /feedback`, `GET /feedback/:issue_id`, `GET /issues` with `demand_score` sorting and the status, priority and `updated_at` filters, with tests (including `updated_at` rules).
4. **PM and support API (done, built tests-first):** *(first step was architecture follow-up A, see below)* `PATCH /issues/:id` (priority, status, archive), notes, "Me too" (one per user per issue), `POST /jobs/refresh`, and bulk ticket creation through the mock `TicketProvider` that sets `IN_BACKLOG`, with tests.
5. **Web: core screens (done, built tests-first):** *(first step was architecture follow-up B, see below; it also added `supportedIssueIds` to `GET /issues`)* fake login dropdown, Submit page, and the Issues table with expandable feedback, the filter bar (URL query string), "Me too", ticket key and target date.
6. **Web: PM controls:** priority and status dropdowns, notes modal, archive confirm modal and "Show archived" toggle, bulk select with create tickets, and the Refresh now button with "last refreshed at".

**Phase 2: AI triage**

7. **AI module and triage pipeline:** *(first step: architecture follow-up C, see below)* provider interface, mock provider (clearly labeled), Zod schemas, prompt files and loader, `CandidateRetriever` with TF-IDF, the triage pipeline (customer need, attach or create, synopsis) wired into `POST /feedback` and the seed script, with tests.
8. **Anthropic provider:** structured outputs through tool-use, one retry, graceful fallback to "needs review", the mock-mode banner in the UI, and tests for bad output.

**Phase 3: AI extras (all must-haves)**

9. **Scoring with rationale:** configurable criteria, scores stored on the issue, shown in the UI, re-run by Refresh only for issues whose inputs changed.
10. **Decision brief:** a PM button per issue that generates the brief, shown in a modal or panel.
11. **Emerging themes:** the Refresh run flags fast-growing themes, shown as badges and a filter or summary strip in the UI.
12. **Stakeholder update drafts:** generated on any status change (including the auto IN_BACKLOG), stored in `status_updates`, shown in a modal for the PM to copy. Nothing is sent.
13. **Evaluation script:** labeled pairs for duplicate detection (reporting retrieval recall separately from Claude's decision) and labeled issues for scoring sanity. Runs in mock mode and with a key.

**Phase 4: finish**

14. **Docs:** final README with architecture diagram, finalized `DECISIONS.md`, and `LOOM_NOTES.md`.

### Architecture follow-ups (from the review after Chunk 3, approved)

Each one is done as the first step of the chunk named, so it does not get forgotten. Each needs a DECISIONS.md entry when done.

- **A. One place for issue writes (start of Chunk 4). Done.** Add a single `updateIssue(db, id, changes)` repository function that bumps `updated_at` only when a value actually changed. Put the status-transition rules (ticket creation sets `IN_BACKLOG` only from NEW or UNDER_REVIEW; PMs can set any status) in one small `statusRules` module. PATCH, archive, bulk tickets and Refresh all go through it, so the "last updated" filter stays truthful. Stakeholder-update drafts (Chunk 12) hook into the same status-change path.
- **B. Shared API types (start of Chunk 5). Done.** A `shared/` workspace package (`@feedback/shared`) holds the wire-format types plus the enum lists and route paths, compiled to `dist/` before server and client run. Timestamps are `string` there, not `Date`, because that is what the client receives as JSON. The server's zod schemas stay on the server; a test checks at compile time that they match the shared request types. The client now has typed API calls to build on.
- **C. Keep the AI call out of the DB transaction (start of Chunk 7).** Call triage first, outside any transaction, then write the feedback, the issue link and the counts in one short transaction, so a slow LLM call never holds a database connection. Inject `triage` through `AppDeps` (like `db`) so tests can plug in a failing or slow AI. If the AI fails or returns invalid output, fall back to "create a new issue" so a submission is never lost.

`DECISIONS.md` is appended to in every chunk where a significant decision is made. If time runs short, chunks 11 and 12 are the first to slim down, but they stay in scope unless you say otherwise.

## 10. Testing and quality

- **Unit tests (vitest):**
  - Triage logic, with the mock provider.
  - TF-IDF candidate retrieval.
  - Zod schema validation, including bad AI output and the fallback.
  - Count recomputation, and sort order on `GET /issues`.
  - `GET /issues` filters: each filter alone, combined filters, the `updated_at` range boundaries, and that sorting is unchanged when filtered.
  - `updated_at`: set on create, bumped by meaningful changes, and **not** bumped by a Refresh that changes nothing.
  - Status: ticket creation sets `IN_BACKLOG` from NEW or UNDER_REVIEW, leaves later statuses alone, and PMs can set any status.
- **Eval script:** runs against a handful of labeled pairs (same, related, different) for duplicate detection, and labeled issues for scoring sanity. It prints precision and recall. It runs in mock mode with no key, and against Anthropic when a key is set.
- **Every chunk:** build, lint and tests are run, and the results are reported honestly.

## 11. Deliberately left out

- Real auth, passwords, verified identity (so "Me too" spam can't be fully prevented, see section 5a)
- Further "Me too" anti-spam (daily cap, no double counting)
- Real Jira (mock tickets only), real Zendesk or Calendar integrations
- A scheduler or cron (replaced by the Refresh now button)
- An `epics` table (replaced by Jira fields on the issue)
- Vector DB and embeddings
- Tavily (nothing here needs web search)
- Real-time updates and notifications
- Per-request AI scoring (scoring is per issue)
- Auto-archive job (the column exists, the job is a next step)
- Pagination beyond basics
- Deployment
- i18n and caching

These go in the README "Next steps" section.

## 12. Risks and assumptions

- **Docker required** for Postgres. The README will make this clear.
- **Synchronous triage** adds a few seconds to submit. It's acceptable for an MVP. Queueing it is a next step.
- **Assumption:** the PM-only writes are priority, notes, archive, ticket creation and refresh. Everything else is open to all.
- **Assumption:** "add to the calendar" is met for the MVP by storing a `target_date` on the ticketed issue and showing it in the table. A roadmap or calendar view comes after the rest is done (section 13).
- **Assumption:** "Me too" is weighted 0.5. It's a constant we can change.
- **Dependencies to confirm at Chunk 0.1:** express, zod, pg, the Postgres migration tool, @anthropic-ai/sdk, vitest, react, vite. (`node-cron` is removed, and Jira needs no dependency yet.)

## 13. Next steps (deferred, for the README)

- **Real Jira tickets:** add a Jira provider behind `TicketProvider`. The Jira Cloud REST API with an API token is the simplest route. An MCP client against Atlassian's MCP server is another option, but no Jira MCP server is available in the current Cursor session, and MCP tools aren't available to the running app on their own.
- **"Me too" anti-spam:**
  - Real login (email and password, or SSO) so identities are verified.
  - Daily cap per user (for example 10 per 24 hours).
  - Don't double count a user who already submitted feedback to the same issue.
  - Count distinct users instead of raw feedback rows in `feedback_count`.
- **Roadmap/calendar view** of ticketed issues by `target_date`. Add it once the rest is done.
- **Better duplicate retrieval:** embeddings stored in Postgres with pgvector (embeddings from Voyage AI or a local model), only if the eval script shows the TF-IDF step misses paraphrased duplicates.
- Auto-archive job for stale feedback and issues, based on `updated_at`.
- Queue the AI triage instead of running it synchronously.
- Real Zendesk import.

## 14. Open questions

None outstanding on retrieval. It is settled in section 3: plain Postgres, no vector DB, no pgvector.

Scope is not trimmed. Work is organized in 14 medium-size chunks (section 9) so the time budget is met by less review overhead rather than by cutting features. Roadmap view is the only item moved out, to next steps.
