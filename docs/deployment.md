# Deployment

## Docker Compose with PostgreSQL and Redis

The default stack runs the production API, PostgreSQL, and Redis. PostgreSQL and Redis are reached by the API on private Docker networks. The API is available on `127.0.0.1:5001`. Set `SHALOM_API_PORT` to use a different local port.

Set `POSTGRES_PASSWORD` and `REDIS_PASSWORD` in the project-root `.env` file or the shell that runs Compose. Use the existing PostgreSQL password if you are reusing an initialized volume. You can also set `POSTGRES_DB` and `POSTGRES_USER`. They default to `shalom_crm` and `shalom`.

Build and start the stack from the repository root:

```sh
docker compose build
docker compose -f compose.run.yml up -d --no-build --wait
curl -fsS http://127.0.0.1:5001/api/health
```

A healthy production stack reports `databaseMode` as `production` and `cacheStatus` as `ready`. The API starts with an empty workspace on a new database. Create the first administrator with the interactive command below:

```sh
docker compose -f compose.run.yml exec core-system python -m scripts.create_admin \
  --name "CRM Administrator" --email "crm-admin@example.com"
```

PostgreSQL stores CRM data in the `pgdata` volume. An existing SQLite volume remains available to the review stack. Moving SQLite records to PostgreSQL needs a separate data migration. Redis stores staff workspace reads in memory for up to 30 seconds per PostgreSQL snapshot. When Redis is unavailable, the API reads directly from PostgreSQL.

Serve the UI and API on the same origin. Set `SHALOM_SECURE_COOKIE=1` when the public origin uses HTTPS.

For local development, run the UI from `ui/` with `npm ci` and `npm run dev -- --host 127.0.0.1 --port 8081`. Vite proxies `/api` to port 5001. If you change the API port, point `VITE_API_TARGET` at the new address. Packaged UI deployments can explicitly opt into the `docker-ui` Compose profile.

## Use an existing PostgreSQL server

Set `SHALOM_DATABASE_URL` to the server's connection string. The API uses it in place of the bundled database connection settings. With Compose, start Redis and then start the API without the bundled database dependency:

```sh
docker compose build core-system
docker compose -f compose.run.yml up -d --wait redis
docker compose -f compose.run.yml up -d --no-deps --wait core-system
```

You can also run the API directly. Install the dependencies from [requirements.txt](../core-system/requirements.txt), set `SHALOM_DB_MODE=production`, and run `python -m api` or Gunicorn from `core-system/`. Set `SHALOM_REDIS_URL` if using Redis, with credentials in the URL or `SHALOM_REDIS_PASSWORD`. The API applies the schema at startup. [Database guide](../database/README.md)

## Local SQLite review stack

The review stack has its own Compose project and SQLite volume. From the repository root:

```sh
docker compose --env-file deploy/test.env -f compose.yml -f compose.test.yml build
docker compose --env-file deploy/test.env -f compose.run.yml -f compose.test.yml up -d --no-build --wait
```

The review API listens on `127.0.0.1:5002`. From `ui/`, run `VITE_API_TARGET=http://127.0.0.1:5002 npm run dev -- --port 5174` and sign in with a sample review account. [Project README](../README.md)

Stop the review stack and retain its data volume:

```sh
docker compose --env-file deploy/test.env -f compose.run.yml -f compose.test.yml down
```
