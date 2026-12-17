# Shalom Solution CRM API

Choose the database profile in [config.toml](config.toml) by setting `mode` to `test` or `production`, then restart the API. The `SHALOM_DB_MODE` environment variable overrides the file. `/api/health` reports the active profile as `databaseMode`.

| Profile | Storage | Initialization |
| --- | --- | --- |
| `test` | `shalom_crm.db` in this directory by default | Applies the SQLite schema and sample SQL |
| `production` | PostgreSQL | Applies the PostgreSQL schema and starts with an empty workspace on a new database |

The API source and endpoint examples are in the [API folder](api/README.md). See the [SQL template guide](../database/README.md) for the schema and fixture files.

## Run in test mode

~~~sh
cd core-system
python3 -m api
~~~

Use Python 3.11 or newer. The default API address is `127.0.0.1:5000`. The standard-library server runs the SQLite profile without third-party packages. Vite can also start the API for local review.

| Test email | Password | Access |
| --- | --- | --- |
| `admin@email.com` | `admin` | Administrator |
| `user@email.com` | `user` | Service employee assigned to ABC Company and Mekong Trading |

Set `SHALOM_DB_PATH` to use a separate SQLite file. The fixture initialization preserves current records and account passwords.

## Run in production mode

Install [requirements.txt](requirements.txt), set `SHALOM_DATABASE_URL` to the PostgreSQL connection string, and select `production`. Create the first administrator with `python3 -m scripts.create_admin --name "CRM Administrator" --email "crm-admin@example.com"`. The command prompts for a password. Start the API with `python3 -m api` or Gunicorn as shown in the [deployment guide](../docs/deployment.md).

| Variable | Purpose |
| --- | --- |
| `SHALOM_DB_CONFIG` | Optional path to an alternate TOML file |
| `SHALOM_DB_MODE` | Overrides the profile in the TOML file |
| `SHALOM_DB_PATH` | Overrides the SQLite path in test mode |
| `SHALOM_DATABASE_URL` | PostgreSQL connection string in production mode. The TOML file can specify a different environment variable name |
| `HOST`, `PORT` | Local API bind address and port |
| `SHALOM_SECURE_COOKIE` | Set to `1` when serving the API behind HTTPS |
