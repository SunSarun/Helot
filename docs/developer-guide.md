# CRM Developer Guide

The React frontend runs on Vite and uses the same-origin `/api` proxy. The Python API issues HttpOnly session cookies and applies role and client scope checks before returning records or making changes. The UI does not store CRM records in browser storage.

## API and database

The API source and reference are in [core-system/api](../core-system/api/README.md). Workspace persistence is in [repository.py](../core-system/crm/repository.py). PostgreSQL is the only database. The API initializes it from the [schema](../database/README.md).

## Local verification

Run `npm run lint` and `npm run build` in `ui/`. With the API running, `npm run preview` serves the built app and proxies API requests.

### PostgreSQL flow tests

Set `HELOT_TEST_DATABASE_URL` to a PostgreSQL database for integration tests. Give the test role permission to create a schema. The suite creates a uniquely named schema, loads the preview seed, and drops that schema after the run.

From `core-system/`, with the Python requirements installed:

```sh
HELOT_DATABASE_URL="$HELOT_TEST_DATABASE_URL" python -m unittest discover -s tests
```

With the local Compose backend already running, you can also run them in a one-off API container. Give them their own database rather than the CRM's, so an interrupted run leaves nothing behind there:

```sh
docker compose -f compose.run.yml exec db sh -c 'createdb -U "$POSTGRES_USER" helot_test'
docker compose -f compose.run.yml run --rm --no-deps \
  -v "$PWD/core-system:/app/core-system:ro" -v "$PWD/database:/app/database:ro" core-system \
  sh -ec 'HELOT_TEST_DATABASE_URL="dbname=helot_test" python -m unittest discover -s tests'
docker compose -f compose.run.yml exec db sh -c 'dropdb -U "$POSTGRES_USER" helot_test'
```
