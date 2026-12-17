# CRM database templates

Set the database profile in [core-system/config.toml](../core-system/config.toml). The API applies the SQL schema for the selected profile on startup.

| SQL file | Database | Contents |
| --- | --- | --- |
| [schema/sqlite.sql](schema/sqlite.sql) | SQLite test | CRM tables and a fixture initialization marker |
| [seeds/sqlite.sql](seeds/sqlite.sql) | SQLite test | Sample clients, engagements, documents, tasks, communications, invoices, payments, activity, and local review accounts |
| [schema/postgresql.sql](schema/postgresql.sql) | PostgreSQL production | CRM tables and constraints for a fresh production database |

## Build a separate SQLite test database

From the project root:

~~~sh
sqlite3 -bail /tmp/shalom-test.db \
  '.read database/schema/sqlite.sql' \
  '.read database/seeds/sqlite.sql'
~~~

Point the API at the new file with `SHALOM_DB_PATH=/tmp/shalom-test.db` in test mode. The fixture script preserves matching records and existing passwords when applied again. The API applies it once to the configured test database.

The fixture includes `admin@email.com` / `admin` and `user@email.com` / `user`. The employee account is assigned to ABC Company and Mekong Trading.

## Initialize PostgreSQL

Create a PostgreSQL database and set `SHALOM_DATABASE_URL` to its connection string. Start the API in production mode to apply `schema/postgresql.sql`, or apply the schema separately:

~~~sh
psql "$SHALOM_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/schema/postgresql.sql
~~~

For the Compose PostgreSQL service, the [database Dockerfile](Dockerfile) also installs the schema during first initialization. Production starts with an empty workspace, and switching profiles keeps records in their original databases. See the [deployment guide](../docs/deployment.md) to create the first administrator.
