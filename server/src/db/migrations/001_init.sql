-- Initial schema. Enum-like CHECK values mirror server/src/constants.ts.

CREATE TABLE users (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text        NOT NULL,
  role        text        NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Rolled-up general feedback. The AI-written title/description/customer_need are the synopsis.
CREATE TABLE issues (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title          text          NOT NULL,
  description    text          NOT NULL,
  customer_need  text,
  -- Recomputed by the refresh job and after triage; never edited directly.
  feedback_count integer       NOT NULL DEFAULT 0 CHECK (feedback_count >= 0),
  support_count  integer       NOT NULL DEFAULT 0 CHECK (support_count >= 0),
  demand_score   numeric(10,2) NOT NULL DEFAULT 0,
  priority       text          CHECK (priority IN ('LOW', 'MED', 'HIGH')),
  status         text          NOT NULL DEFAULT 'NEW'
                 CHECK (status IN ('NEW', 'UNDER_REVIEW', 'IN_BACKLOG', 'PLANNED', 'IN_PROGRESS', 'SHIPPED', 'DECLINED')),
  theme          text,
  scores         jsonb,
  ai_source      text          CHECK (ai_source IN ('mock', 'anthropic')),
  jira_key       text,
  jira_url       text,
  target_date    date,
  created_at     timestamptz   NOT NULL DEFAULT now(),
  -- Filled on insert and bumped only on meaningful changes (it drives the date filter).
  updated_at     timestamptz   NOT NULL DEFAULT now(),
  archived_at    timestamptz
);

CREATE INDEX issues_ranking_idx ON issues (demand_score DESC) WHERE archived_at IS NULL;
CREATE INDEX issues_status_idx ON issues (status);
CREATE INDEX issues_updated_at_idx ON issues (updated_at);

-- Raw user feedback, partitioned by created_at year so old years can be excluded or detached.
-- A partitioned table's primary key must include the partition key, hence (id, created_at).
-- bigserial (not an identity column) because identity columns on partitioned tables need Postgres 17.
CREATE TABLE feedback (
  id              bigserial,
  user_id         integer     REFERENCES users (id),
  -- Free-text display name. NULL user_id plus 'Anonymous' means an anonymous submission.
  submitter_name  text        NOT NULL DEFAULT 'Anonymous',
  -- NULL until triage assigns an issue (or when triage failed and needs review).
  issue_id        integer     REFERENCES issues (id),
  title           text        NOT NULL,
  description     text        NOT NULL,
  need_statement  text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  archived_at     timestamptz,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE feedback_2024 PARTITION OF feedback FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
CREATE TABLE feedback_2025 PARTITION OF feedback FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
CREATE TABLE feedback_2026 PARTITION OF feedback FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');
CREATE TABLE feedback_2027 PARTITION OF feedback FOR VALUES FROM ('2027-01-01') TO ('2028-01-01');
-- Safety net so an insert outside the listed years never fails.
CREATE TABLE feedback_default PARTITION OF feedback DEFAULT;

-- Indexes created on the parent are created on every partition.
CREATE INDEX feedback_issue_idx ON feedback (issue_id) WHERE archived_at IS NULL;
CREATE INDEX feedback_user_idx ON feedback (user_id);

-- PM notes on an issue. Soft-deleted only.
CREATE TABLE notes (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     integer     NOT NULL REFERENCES users (id),
  issue_id    integer     NOT NULL REFERENCES issues (id),
  note        text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

CREATE INDEX notes_issue_idx ON notes (issue_id) WHERE deleted_at IS NULL;

-- "Me too". The primary key allows one per user per issue.
CREATE TABLE issue_support (
  issue_id    integer     NOT NULL REFERENCES issues (id),
  user_id     integer     NOT NULL REFERENCES users (id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (issue_id, user_id)
);
