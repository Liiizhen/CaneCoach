"""
PostgreSQL connection helper. Reads credentials from env (set in docker-compose).
Repositories use these; no SQL lives outside the repositories/ layer.
"""
import os
import psycopg2
import psycopg2.extras


def get_connection():
    return psycopg2.connect(
        host=os.environ["DB_HOST"],
        dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        cursor_factory=psycopg2.extras.RealDictCursor,
    )
