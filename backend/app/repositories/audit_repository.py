"""AuditLogRepository - records denied or sensitive access attempts."""
from app.db import get_connection


def create(actor_id: int | None, session_id: int | None, action: str):
    # Tiny helper on purpose: callers decide what happened; the repository just
    # leaves a durable breadcrumb for privacy/security review.
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO audit_log (actor_id, session_id, action)
                VALUES (%s, %s, %s)
                RETURNING id, actor_id, session_id, action, at;
                """,
                (actor_id, session_id, action),
            )
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()
