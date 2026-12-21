FROM postgres:18

COPY schema/postgresql.sql /docker-entrypoint-initdb.d/01-schema.sql

ARG HELOT_VERSION=0.1.0
LABEL org.opencontainers.image.title="Helot CRM PostgreSQL" \
      org.opencontainers.image.version="${HELOT_VERSION}"

HEALTHCHECK --interval=10s --timeout=4s --start-period=20s --retries=5 \
    CMD pg_isready -q -h 127.0.0.1 -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-${POSTGRES_USER:-postgres}}"
