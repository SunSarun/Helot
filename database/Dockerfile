FROM postgres:18

COPY .env /tmp/.env
COPY db_Create.sql /docker-entrypoint-initdb.d/01-db_Create.sql

# Load .env into the container environment and remove the temp file
RUN set -a \
  && . /tmp/.env \
  && set +a \
  && rm -f /tmp/.env

ENV POSTGRES_USER=${POSTGRES_USER:-postgres} \
    POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-postgres} \
    POSTGRES_DB=${POSTGRES_DB:-postgres}
