# CRM database templates

Set the database profile in [core-system/config.toml](../core-system/config.toml). The API applies the SQL schema for the selected profile on startup.

| SQL file | Database | Contents |
| --- | --- | --- |
| [schema/sqlite.sql](schema/sqlite.sql) | SQLite test | CRM tables and a fixture initialization marker |
| [seeds/sqlite.sql](seeds/sqlite.sql) | SQLite test | Sample clients, engagements, documents, tasks, communications, invoices, payments, activity, and local review accounts |
| [schema/postgresql.sql](schema/postgresql.sql) | PostgreSQL production | CRM tables and constraints for a fresh production database |
| [seeds/postgresql.sql](seeds/postgresql.sql) | PostgreSQL | Optional fictional CRM records, including clients, service milestones, invoices, and a campaign draft |
| [seeds/postgresql-test-accounts.sql](seeds/postgresql-test-accounts.sql) | PostgreSQL preview | Separate repeatable logins for all five CRM roles |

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

## Load optional PostgreSQL sample records

Apply the seed explicitly to the running Compose database after schema initialization:

~~~sh
docker compose exec -T db sh -ec 'exec psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/seeds/postgresql.sql
~~~

Sample companies have a `(Sample)` suffix. The seed uses dates relative to the first import and preserves existing matching records on repeat runs. Accounts and invitations are managed separately.

For local review, apply the optional [employee account seed](seeds/postgresql-test-account.sql) after the sample records. It provisions the same review employee login as SQLite and assigns two sample clients and their tasks.

~~~sh
docker compose exec -T db sh -ec 'exec psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/seeds/postgresql-test-account.sql
~~~

Apply `seeds/postgresql-test-accounts.sql` before and after the sample records. The first application creates the preview users so the CRM sample records assign tasks to the Agent. The second links the client login to the first sample company. Logins are `admin.preview@shalom.example` / `admin-preview`, `manager.preview@shalom.example` / `manager-preview`, `agent.preview@shalom.example` / `agent-preview`, `finance.preview@shalom.example` / `finance-preview`, and `client.preview@shalom.example` / `client-preview`. These are preview credentials. Sign-in upgrades their legacy password hashes.
