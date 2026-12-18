"""Redis cache for staff workspace data read from PostgreSQL."""

from functools import lru_cache
from hashlib import sha256
import json
import os

from .config import DATABASE


REDIS_URL = os.getenv("SHALOM_REDIS_URL", "").strip() if DATABASE.mode == "production" else ""
WORKSPACE_TTL = 30
MAX_WORKSPACE_BYTES = 2 * 1024 * 1024

if REDIS_URL:
    from redis import Redis
    from redis.backoff import NoBackoff
    from redis.exceptions import RedisError
    from redis.retry import Retry


@lru_cache(maxsize=1)
def _client():
    return Redis.from_url(
        REDIS_URL, password=os.getenv("SHALOM_REDIS_PASSWORD") or None,
        socket_connect_timeout=0.25, socket_timeout=0.25,
        retry=Retry(NoBackoff(), 0),
    )


def status() -> str:
    if not REDIS_URL:
        return "disabled"
    try:
        return "ready" if _client().ping() else "unavailable"
    except (RedisError, ValueError):
        return "unavailable"


def read_workspace(connection, day: str) -> tuple[str | None, dict | None]:
    if not REDIS_URL:
        return None, None
    # Match the cache entry to the same repeatable-read snapshot used by
    # the queries. Committed database changes move reads to a different key.
    version = connection.execute("""
        SELECT current_database() AS database, current_schema() AS schema,
               pg_postmaster_start_time()::text AS server_started,
               pg_current_snapshot()::text AS snapshot
    """).fetchone()
    digest = sha256(json.dumps([version, day], sort_keys=True).encode()).hexdigest()
    key = f"shalom:workspace:v2:{digest}"
    try:
        data = _client().get(key)
    except (RedisError, ValueError):
        return None, None
    if data:
        try:
            decoded = json.loads(data)
            if isinstance(decoded, dict):
                return key, decoded
        except (ValueError, UnicodeError):
            pass
    return key, None


def store_workspace(key: str, workspace: dict) -> None:
    data = json.dumps(workspace, ensure_ascii=False, separators=(",", ":")).encode()
    if len(data) <= MAX_WORKSPACE_BYTES:
        try:
            _client().set(key, data, ex=WORKSPACE_TTL)
        except (RedisError, ValueError):
            pass
