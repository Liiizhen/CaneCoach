"""UserRepository — data access for the users table (see data model Fig 8)."""
from app.db import get_connection


def get_by_email(email: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, email, password_hash, role FROM users WHERE email = %s;",
                (email,),
            )
            return cur.fetchone()
    finally:
        conn.close()


def create(email: str, password_hash: str, role: str):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO users (email, password_hash, role) "
                "VALUES (%s, %s, %s) RETURNING id, email, password_hash, role;",
                (email, password_hash, role),
            )
            row = cur.fetchone()
        conn.commit()
        return row
    finally:
        conn.close()
