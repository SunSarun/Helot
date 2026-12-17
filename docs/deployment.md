# Deployment

The API reads [core-system/config.toml](../core-system/config.toml) at startup. Select `production` or set `SHALOM_DB_MODE=production` for PostgreSQL. Test mode uses the local SQLite file and sample accounts.

## PostgreSQL configuration

Create a PostgreSQL database for the CRM and give the API account permission to initialize its schema. Set `SHALOM_DATABASE_URL` to the connection string in the API environment. Keep credentials in your environment or secret store. To initialize the schema separately, follow the [database guide](../database/README.md).

Install the Python dependencies and create the first administrator:

~~~sh
cd core-system
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
export SHALOM_DB_MODE=production
python3 -m scripts.create_admin --name "CRM Administrator" --email "crm-admin@example.com"
gunicorn --bind 127.0.0.1:5000 --workers 2 api.server:app
~~~

The administrator command asks for a password. `/api/health` should report `databaseMode` as `production`. Serve the UI and `/api` on the same origin. Set `SHALOM_SECURE_COOKIE=1` when the public origin uses HTTPS.

## Local test deployment

From the repository root, use [deploy/test.env](../deploy/test.env) to build and start an isolated SQLite stack.

~~~sh
docker compose --env-file deploy/test.env build
docker compose --env-file deploy/test.env -f compose.run.yml up -d --no-build --wait
~~~

Open `http://127.0.0.1:8081`. The test stack is bound to loopback, uses its own `shalom-test_shalom_data` volume, and loads the [SQLite seed](../database/seeds/sqlite.sql) on first start. Sign in with `admin@email.com` / `admin` or `user@email.com` / `user`. The employee account has a sample sales register review task and the register is available for download through the administrator account.

Stop the test stack and retain its data volume:

~~~sh
docker compose --env-file deploy/test.env -f compose.run.yml down
~~~

## Docker Compose

Build the images from the project root and start the SQLite review stack:

~~~sh
docker compose build
docker compose -f compose.run.yml up -d --no-build
~~~

Open `http://127.0.0.1:8080`. SQLite is stored in the `shalom_data` volume.

For a local PostgreSQL stack, add these settings to the project-root `.env` file and replace `REPLACE_ME` with a strong password. In the connection URL, percent-encode any special characters in the password.

~~~dotenv
POSTGRES_DB=shalom_crm
POSTGRES_USER=shalom
POSTGRES_PASSWORD=REPLACE_ME
SHALOM_DB_MODE=production
SHALOM_DATABASE_URL=postgresql://shalom:REPLACE_ME@db:5432/shalom_crm
~~~

Build all three images. Start PostgreSQL before the API, then provision the administrator:

~~~sh
docker compose --profile postgres build
docker compose -f compose.run.yml up -d --no-build --wait db
docker compose -f compose.run.yml up -d --no-build ui core-system
docker compose -f compose.run.yml exec core-system python -m scripts.create_admin \
  --name "CRM Administrator" --email "crm-admin@example.com"
~~~

The `db` service is in the `postgres` profile. Use the explicit `db` command above to start it, or supply a connection string for an existing PostgreSQL server. PostgreSQL data uses the `pgdata` volume. Select the test profile again to reopen the SQLite workspace.
