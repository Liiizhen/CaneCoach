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


def sessions_viewed_by_supervisor(session_ids: list[int]) -> set[int]:
    if not session_ids:
        return set()
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT DISTINCT a.session_id
                FROM audit_log a JOIN users u ON u.id = a.actor_id
                WHERE a.session_id = ANY(%s) AND u.role = 'supervisor'
                      AND a.action NOT LIKE %s;
                """, (session_ids, "%\_denied"))
            return {r["session_id"] for r in cur.fetchall()}
    finally:
        conn.close()
