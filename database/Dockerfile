FROM postgres:18

# Copy initialization script; runs automatically on first start with an empty data dir
COPY db_Create.sql /docker-entrypoint-initdb.d/01_db_Create.sql
