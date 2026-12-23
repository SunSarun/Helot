# PostgreSQL schema and preview data

The API applies [the PostgreSQL schema](schema/postgresql.sql) at startup. The database image also applies it when initializing a fresh volume. Create the first administrator interactively for an empty deployment. See the [deployment guide](../docs/deployment.md).

## Load the local preview

[preview.sql](seeds/preview.sql) adds 12 fictional Cambodian companies and examples of active and completed services, document checklists, work deadlines, consultations, invoices with their lines, payments, a service request waiting for an answer, and client and staff chats. Dates are relative to the initial import. The seed runs in a single transaction and preserves existing rows and passwords on repeat use.

From the repository root, with the local PostgreSQL stack running:

```sh
docker compose exec -T db sh -ec 'exec psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/seeds/preview.sql
```

Use the seed only in a local preview or isolated test database. These example credentials are public. The four staff logins ask you to set up an authenticator app the first time (see [Two-step sign-in](../docs/user-guide.md#two-step-sign-in)).

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@email.com` | `admin` |
| Manager | `manager@email.com` | `manager` |
| Agent | `agent@email.com` | `agent` |
| Finance Employee | `finance@email.com` | `finance` |
| Client, company admin | `client@email.com` | `client` |
| Client, colleague | `colleague@email.com` | `colleague` |

Both client logins open the Lantern Supply portal: `client@email.com` is its company admin (the primary contact's login), and `colleague@email.com` is a User who can see the company's records but not change its details or colleagues. The Agent and Finance accounts have limited company assignments. PostgreSQL and the API image do not load the seed at startup. Use an empty, separately provisioned PostgreSQL database for deployment.
