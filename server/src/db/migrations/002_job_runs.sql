-- One row per background-job run (today only "Refresh now"), so the UI can show when it last ran
-- and the answer survives a server restart.
CREATE TABLE job_runs (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_name        text        NOT NULL,
  started_at      timestamptz NOT NULL,
  duration_ms     integer     NOT NULL CHECK (duration_ms >= 0),
  issues_checked  integer     NOT NULL CHECK (issues_checked >= 0),
  issues_changed  integer     NOT NULL CHECK (issues_changed >= 0)
);

CREATE INDEX job_runs_latest_idx ON job_runs (job_name, started_at DESC);
