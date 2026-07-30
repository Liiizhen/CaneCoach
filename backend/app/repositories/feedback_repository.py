"""FeedbackEventRepository — persistence for CV feedback events (E5, Fig 8)."""
from app.db import get_connection

KINDS = ("roll", "width", "speed", "drift", "hand", "rhythm", "step")


def ensure_schema():
    """Relax the Sprint-1 kind constraint on databases created before the new
    cue kinds existed (drift/hand/rhythm). Safe to run on every startup."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("ALTER TABLE feedback_events DROP CONSTRAINT IF EXISTS feedback_events_kind_check;")
            cur.execute(
                "ALTER TABLE feedback_events ADD CONSTRAINT feedback_events_kind_check "
                "CHECK (kind IN %s);", (KINDS,))
            cur.execute(
                "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'live';")
            cur.execute(
                "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS duration_ms INTEGER;")
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS annotations (
                  id         SERIAL PRIMARY KEY,
                  session_id INTEGER NOT NULL REFERENCES sessions(id),
                  author_id  INTEGER NOT NULL REFERENCES users(id),
                  t_ms       INTEGER NOT NULL,
                  kind       TEXT NOT NULL DEFAULT 'info' CHECK (kind IN ('positive', 'warning', 'info')),
                  text       TEXT NOT NULL,
                  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                );
                """)
            # Abandoned sessions: created, never streamed, never ended. They are
            # invisible to the trainee (history shows ended only) but clutter
            # every supervisor list, so sweep the empty ones on startup.
            cur.execute(
                """
                CREATE TEMP TABLE _stale AS
                SELECT s.id FROM sessions s
                WHERE s.status = 'live' AND s.started_at < now() - interval '24 hours'
                  AND NOT EXISTS (SELECT 1 FROM feedback_events e WHERE e.session_id = s.id)
                  AND NOT EXISTS (SELECT 1 FROM annotations a WHERE a.session_id = s.id)
                  AND NOT EXISTS (SELECT 1 FROM recordings r WHERE r.session_id = s.id);
                """)
            cur.execute("UPDATE audit_log SET session_id = NULL WHERE session_id IN (SELECT id FROM _stale);")
            cur.execute("DELETE FROM sessions WHERE id IN (SELECT id FROM _stale);")
            cur.execute("DROP TABLE _stale;")
        conn.commit()
    finally:
        conn.close()


def bulk_insert(session_id: int, events: list[dict]):
    if not events:
        return 0
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO feedback_events (session_id, kind, cue, value, confidence, t_ms) "
                "VALUES (%s, %s, %s, %s, %s, %s);",
                [(session_id, e["kind"], e.get("cue"), e.get("value"),
                  e.get("confidence"), e.get("t_ms")) for e in events])
        conn.commit()
        return len(events)
    finally:
        conn.close()


def list_by_session(session_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, kind, cue, value, confidence, t_ms FROM feedback_events "
                "WHERE session_id = %s ORDER BY t_ms;", (session_id,))
            return cur.fetchall()
    finally:
        conn.close()


def delete_by_session(session_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM feedback_events WHERE session_id = %s;", (session_id,))
        conn.commit()
    finally:
        conn.close()


def get_event(event_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM feedback_events WHERE id = %s;", (event_id,))
            return cur.fetchone()
    finally:
        conn.close()


def delete_event(event_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM feedback_events WHERE id = %s;", (event_id,))
        conn.commit()
    finally:
        conn.close()


def update_event_cue(event_id: int, cue: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE feedback_events SET cue = %s WHERE id = %s "
                "RETURNING id, session_id, kind, cue, value, confidence, t_ms;",
                (cue, event_id))
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()
