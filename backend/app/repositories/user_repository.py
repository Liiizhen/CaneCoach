"""UserRepository — data access for the users table (see data model Fig 8)."""
from app.db import get_connection


def get_by_email(email: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, full_name, email, password_hash, role FROM users WHERE email = %s;",
                (email,),
            )
            return cur.fetchone()
    finally:
        conn.close()


def get_by_id(user_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, full_name, email, password_hash, role FROM users WHERE id = %s;",
                (user_id,),
            )
            return cur.fetchone()
    finally:
        conn.close()


def create(email: str, password_hash: str, role: str, full_name: str | None = None):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO users (full_name, email, password_hash, role) "
                "VALUES (%s, %s, %s, %s) RETURNING id, full_name, email, password_hash, role;",
                (full_name, email, password_hash, role),
            )
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()


def update_password_hash(user_id: int, password_hash: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET password_hash = %s WHERE id = %s;",
                (password_hash, user_id),
            )
        conn.commit()
    finally:
        conn.close()


def list_linked_trainees(supervisor_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT u.id, u.full_name, u.email, u.role, l.linked_at
                FROM links l
                JOIN users u ON u.id = l.trainee_id
                WHERE l.supervisor_id = %s
                ORDER BY l.linked_at DESC;
                """,
                (supervisor_id,),
            )
            return cur.fetchall()
    finally:
        conn.close()


def link_trainee(supervisor_id: int, trainee_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT 1 FROM links WHERE supervisor_id = %s AND trainee_id = %s;",
                (supervisor_id, trainee_id))
            if cur.fetchone():
                return False
            cur.execute(
                "INSERT INTO links (supervisor_id, trainee_id) VALUES (%s, %s);",
                (supervisor_id, trainee_id))
        conn.commit()
        return True
    finally:
        conn.close()


def unlink_trainee(supervisor_id: int, trainee_id: int):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM links WHERE supervisor_id = %s AND trainee_id = %s;",
                (supervisor_id, trainee_id))
            removed = cur.rowcount > 0
        conn.commit()
        return removed
    finally:
        conn.close()
