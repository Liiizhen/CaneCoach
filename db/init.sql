-- CaneCoach schema — relational data model (proposal Fig 8).
-- Sprint 1 uses users / links / sessions. The rest (feedback_events, recordings,
-- audit_log, reviews) are created now so Sprint 2/3 teammates have the schema
-- ready; columns can evolve.

-- E1: accounts & access
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     TEXT,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('trainee', 'supervisor', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- supervisor <-> trainee link (CC-3 / CC-9)
CREATE TABLE links (
  id            SERIAL PRIMARY KEY,
  supervisor_id INTEGER NOT NULL REFERENCES users(id),
  trainee_id    INTEGER NOT NULL REFERENCES users(id),
  linked_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (supervisor_id, trainee_id)
);

-- E2: practice sessions
CREATE TABLE sessions (
  id                  SERIAL PRIMARY KEY,
  owner_id            INTEGER NOT NULL REFERENCES users(id),
  task_type           TEXT NOT NULL CHECK (task_type IN ('hand', 'sweep')),
  status              TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended')),
  consented_recording BOOLEAN NOT NULL DEFAULT FALSE,
  source              TEXT NOT NULL DEFAULT 'live' CHECK (source IN ('live', 'upload')),
  duration_ms         INTEGER,
  started_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- E5: real-time feedback events (roll / width / speed cues)
CREATE TABLE feedback_events (
  id          SERIAL PRIMARY KEY,
  session_id  INTEGER NOT NULL REFERENCES sessions(id),
  kind        TEXT NOT NULL CHECK (kind IN ('roll', 'width', 'speed', 'drift', 'hand', 'rhythm', 'step')),
  cue         TEXT,             -- spoken text, e.g. "a little wider"
  value       REAL,
  confidence  REAL,
  t_ms        INTEGER           -- offset into the session
);

-- validation study only (consented) — recordings + two-reviewer verdicts
CREATE TABLE recordings (
  id          SERIAL PRIMARY KEY,
  session_id  INTEGER NOT NULL REFERENCES sessions(id),
  storage_key TEXT NOT NULL,
  encrypted   BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at  TIMESTAMPTZ
);

CREATE TABLE reviews (
  id               SERIAL PRIMARY KEY,
  recording_id     INTEGER NOT NULL REFERENCES recordings(id),
  reviewer_id      INTEGER NOT NULL REFERENCES users(id),
  feedback_correct BOOLEAN,
  notes            TEXT
);

-- Supervisor coaching notes pinned to a timestamp in a session's video
CREATE TABLE annotations (
  id         SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES sessions(id),
  author_id  INTEGER NOT NULL REFERENCES users(id),
  t_ms       INTEGER NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'info' CHECK (kind IN ('positive', 'warning', 'info')),
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- E6: audit trail for access to sensitive data
CREATE TABLE audit_log (
  id         SERIAL PRIMARY KEY,
  actor_id   INTEGER REFERENCES users(id),
  session_id INTEGER REFERENCES sessions(id),
  action     TEXT NOT NULL,
  at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed accounts for local dev. Password for both is "password" (SHA-256 below);
-- placeholder hashing only — replace with bcrypt (CC-2).
-- DEV-ONLY FIXTURES: these two accounts and the link below exist so markers/demos
-- have something to log into. Never load this file into a real deployment.
INSERT INTO users (full_name, email, password_hash, role) VALUES
('Demo Trainee',    'trainee@example.com',    '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8', 'trainee'),
('Demo Supervisor', 'supervisor@example.com', '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8', 'supervisor');

INSERT INTO links (supervisor_id, trainee_id) VALUES (2, 1);
