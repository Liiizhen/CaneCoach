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
