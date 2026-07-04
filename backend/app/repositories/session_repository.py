"""SessionRepository — data access for the sessions table (Fig 8)."""
from app.db import get_connection


def create(owner_id: int, task_type: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO sessions (owner_id, task_type, status) "
                "VALUES (%s, %s, 'live') "
                "RETURNING id, owner_id, task_type, status, started_at;",
                (owner_id, task_type),
            )
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()


def list_by_owner(owner_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, owner_id, task_type, status, started_at
                FROM sessions
                WHERE owner_id = %s
                ORDER BY started_at DESC;
                """,
                (owner_id,),
            )
            return cur.fetchall()
    finally:
        conn.close()


def list_for_supervisor(supervisor_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.id, s.owner_id, u.full_name AS trainee_name, u.email AS trainee_email,
                       s.task_type, s.status, s.started_at
                FROM sessions s
                JOIN links l ON l.trainee_id = s.owner_id
                JOIN users u ON u.id = s.owner_id
                WHERE l.supervisor_id = %s
                ORDER BY s.started_at DESC;
                """,
                (supervisor_id,),
            )
            return cur.fetchall()
    finally:
        conn.close()


def get(session_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, owner_id, task_type, status, started_at "
                "FROM sessions WHERE id = %s;",
                (session_id,),
            )
            return cur.fetchone()
    finally:
        conn.close()


def mark_ended(session_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE sessions
                SET status = 'ended'
                WHERE id = %s
                RETURNING id, owner_id, task_type, status, started_at;
                """,
                (session_id,),
            )
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()
