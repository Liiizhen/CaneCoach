"""
PostgreSQL connection helper. Reads credentials from env (set in docker-compose).
Repositories use these; no SQL lives outside the repositories/ layer.
"""
import os
import threading
import psycopg2
import psycopg2.extras
import psycopg2.pool

_pool = None
_pool_lock = threading.Lock()


def _get_pool():
    global _pool
    with _pool_lock:
        if _pool is None:
            _pool = psycopg2.pool.ThreadedConnectionPool(
                1,
                # >= the request thread count, so getconn never hits "pool exhausted"
                int(os.environ.get("DB_POOL_MAX", "40")),
                host=os.environ["DB_HOST"],
                dbname=os.environ["DB_NAME"],
                user=os.environ["DB_USER"],
                password=os.environ["DB_PASSWORD"],
                cursor_factory=psycopg2.extras.RealDictCursor,
            )
    return _pool


class _PooledConnection:
    # Callers do `conn = get_connection() ... finally: conn.close()`. Keeping that
    # shape means close() must return the connection to the pool, not drop it.
    def __init__(self, pool, conn):
        self._pool = pool
        self._conn = conn

    def __getattr__(self, name):
        return getattr(self._conn, name)

    def close(self):
        if self._conn is not None:
            try:
                self._conn.rollback()  # clear any open/aborted transaction before reuse
                self._pool.putconn(self._conn)
            except psycopg2.Error:
                self._pool.putconn(self._conn, close=True)
            self._conn = None


def get_connection():
    pool = _get_pool()
    return _PooledConnection(pool, pool.getconn())
