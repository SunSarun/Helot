FROM postgres:18

COPY schema/postgresql.sql /docker-entrypoint-initdb.d/01-schema.sql

HEALTHCHECK --interval=10s --timeout=4s --start-period=20s --retries=5 \
    CMD pg_isready -q -h 127.0.0.1 -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-${POSTGRES_USER:-postgres}}"
