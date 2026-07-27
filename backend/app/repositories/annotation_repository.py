"""AnnotationRepository — supervisor coaching notes pinned to video timestamps."""
from app.db import get_connection


def create(session_id: int, author_id: int, t_ms: int, kind: str, text: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO annotations (session_id, author_id, t_ms, kind, text)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, session_id, author_id, t_ms, kind, text, created_at;
                """, (session_id, author_id, t_ms, kind, text))
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()


def list_by_session(session_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT a.id, a.t_ms, a.kind, a.text, a.author_id, u.full_name AS author
                FROM annotations a JOIN users u ON u.id = a.author_id
                WHERE a.session_id = %s ORDER BY a.t_ms;
                """, (session_id,))
            return cur.fetchall()
    finally:
        conn.close()


def get(annotation_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM annotations WHERE id = %s;", (annotation_id,))
            return cur.fetchone()
    finally:
        conn.close()


def delete(annotation_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM annotations WHERE id = %s;", (annotation_id,))
        conn.commit()
    finally:
        conn.close()


def delete_by_session(session_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM annotations WHERE session_id = %s;", (session_id,))
        conn.commit()
    finally:
        conn.close()


def update(annotation_id: int, kind: str, text: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE annotations SET kind = %s, text = %s WHERE id = %s "
                "RETURNING id, session_id, author_id, t_ms, kind, text, created_at;",
                (kind, text, annotation_id))
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()
