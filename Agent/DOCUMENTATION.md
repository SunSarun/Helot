# Helot agent documentation

Helot is Shalom Solution's CRM for tax consulting. Staff manage client companies, consultation reservations, services, documents, tasks, communications, billing, reports, and campaigns. Invited customers use a separate portal to follow their company's services and exchange messages and files with staff.

## Architecture and data flow

- [ui/](../ui/) is a React application built with Vite and Tailwind CSS. [App.jsx](../ui/src/App.jsx) defines staff and customer routes. [CrmContext.jsx](../ui/src/context/CrmContext.jsx) loads the signed-in workspace, applies mutation responses, and refreshes the data while a session is active.
- [core-system/api/](../core-system/api/) serves REST JSON through Flask or Python's standard library HTTP server. [routes.py](../core-system/api/routes.py) checks session, role, and client scope. The frontend sends requests to the same-origin `/api` path and the browser supplies the HttpOnly session cookie.
- [access.py](../core-system/crm/access.py) owns the role policy. Administrator and Manager have organization-wide operational access, Agent works on assigned clients, User signs into the linked-company portal, and Finance Employee handles billing for assigned clients. Startup migrates the old Service Employee and Customer role labels. The UI reads its permissions and the administrator role matrix from the API.
- [repository.py](../core-system/crm/repository.py) handles shared persistence. [chat.py](../core-system/crm/chat.py) handles conversations and attachments. [campaigns.py](../core-system/crm/campaigns.py) and [campaign_routes.py](../core-system/api/campaign_routes.py) implement staff contacts and campaign tracking.
- [database/schema/](../database/schema/) contains the SQLite and PostgreSQL schema files. [database.py](../core-system/crm/database.py) initializes the schema on API startup. SQLite test mode loads local fixtures. PostgreSQL is the production profile. Schema changes need to work on existing databases as well as fresh ones.
- [The optional PostgreSQL seed](../database/seeds/postgresql.sql) adds fictional CRM records with stable IDs and preserves matching rows on repeat imports. The separate [preview role accounts](../database/seeds/postgresql-test-accounts.sql) provide logins for all five roles. Apply accounts before the CRM seed and again afterward to link the client portal user. [Database guide](../database/README.md)
- Production Docker Compose runs the API with PostgreSQL and an authenticated Redis cache. [cache.py](../core-system/crm/cache.py) caches staff workspace reads for 30 seconds per PostgreSQL snapshot and business date. The API applies role and client scoping to each response, and sessions, settings, and customer portal reads use PostgreSQL. A Redis failure falls back to PostgreSQL. The health endpoint reports the database mode and cache status. [PostgreSQL snapshot reference](https://www.postgresql.org/docs/18/functions-info.html)

## Workspace behavior

- Public consultation requests create pending client leads. Staff can schedule a consultation and convert its linked lead to an active client from Reservations.
- Engagements have four service milestones. Progress reflects completed stages. Finishing all four completes the engagement, and reopening a stage updates that progress. A milestone can carry a due date and a note visible to the customer. Services can generate a document checklist.
- Administrators and managers add service types through `POST /api/services` and edit them through `PATCH /api/services/{id}`. The `service_types` table stores custom types and overrides for built-in types. Each engagement keeps its assigned terms and checklist template. The public consultation form uses the built-in choices.
- Customer invitations link each account to one company. The portal shows the company's service records, service checklist metadata, scheduled consultations, calendar, archive, and CSV reports. Chat attachment downloads check company access. Staff can archive or reopen conversations.
- The client portal navigation focuses on services, progress, messages with staff, and personal settings. Public registration lets prospective clients request a service. Staff can convert a consultation request into a client and assign an agent.
- Staff can search their workspace clients by company name, code, or ID when starting a conversation from Communications. A client link can preselect the company. Conversation creation uses the selected client ID and the existing chat API checks scope.
- Communications also includes Internal messages for private exchanges between two staff accounts, including finance staff. The staff directory lists active recipients. Internal conversations and attachments use separate tables and API routes, with access checked against participant IDs. The interaction log is accessible from Client messages.
- The optional PostgreSQL preview role account seed provisions a login for each role. Apply it after the sample company seed. The client preview account links to the first sample company. See the database guide for credentials.
- Staff Calendar brings together milestones, tasks, document deadlines, follow-ups, contract dates, reservations, and billing dates according to access. The event list shows all dates by default and narrows when a day is selected. Archive combines closed records with staff activity history.
- Overview and Reports charts use shared zero-based chart components. The customer trend covers the selected period and groups longer histories by year. Report workload uses task deadlines, service counts use active engagements that started in the period, and collection uses the current paid and outstanding amounts on invoices issued in the period.
- Campaigns store audiences and manually recorded outreach outcomes. Staff send outreach through their email, phone, or SMS tools.
- Both workspaces expose Settings. `PATCH /api/me/settings` uses the current session to update personal data. `user_settings` stores display name, phone, language, and appearance. `user_profile_details` stores full name, job title, organization, contact email, and mailing address. The self-profile fields are returned in the signed-in user's settings. Staff assignment references still use the account name. Changes to the sign-in email or password require the current password and revoke other sessions.
- Profile pictures use the same settings endpoint and a separate `user_profile_photos` table. Pillow validates uploads and crops them to 256 × 256 pixels without retaining source metadata. The saved image is returned only in the current user's account settings and appears in the account header. [Pillow image operations](https://pillow.readthedocs.io/en/stable/reference/ImageOps.html)
- The UI supports English, Khmer, and Simplified Chinese. Where applicable, keep locale keys in both [locale files](../ui/src/locales/). The appearance setting supports Light, Dark, and System.
- [AccessPage.jsx](../ui/src/pages/AccessPage.jsx) shares the sign-in, invitation, and public consultation layout. The desktop photo is bundled as a local [WebP](../ui/src/assets/signin-consultation.webp), and the mobile view shows the form in one column. [Photo by Kampus Production on Pexels](https://www.pexels.com/photo/person-holding-a-documents-with-colleagues-8439747/), [Pexels license](https://www.pexels.com/license/)

## Run locally

From the repository root:

```sh
cd ui
npm ci
npm run dev
```

Vite serves the UI and proxies requests to the independently running API on port 5001 by default. Start the default Compose services for PostgreSQL, Redis, and the API. For a direct Python API on port 5000, set `VITE_API_TARGET=http://127.0.0.1:5000` when starting npm. The UI polls `/api/health` in the background and displays a 503 error page on an outage. The current route is restored on recovery. See the [developer guide](../docs/developer-guide.md) for test commands and the [deployment guide](../docs/deployment.md) for Docker Compose.

The default Compose stack uses `pgdata` for durable CRM records and gives the API access to PostgreSQL and Redis through separate internal networks. Set `POSTGRES_PASSWORD` and `REDIS_PASSWORD` for the bundled services. The Docker UI is opt-in through the `docker-ui` profile. Use the `compose.test.yml` override with `deploy/test.env` for the separate SQLite API on port 5002. Existing SQLite records need a separate migration to production.

| Variable | Purpose |
| --- | --- |
| `SHALOM_DB_CONFIG` | Override the path to the API's database configuration |
| `SHALOM_DB_MODE` | Select SQLite with `test` or PostgreSQL with `production` |
| `SHALOM_DB_PATH` | Point SQLite to a separate file for local review |
| `SHALOM_DATABASE_URL` | Supply the PostgreSQL connection string using the default configuration |
| `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Supply PostgreSQL connection settings when no URL is set |
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD` | Set the bundled service passwords through Compose |
| `SHALOM_REDIS_URL`, `SHALOM_REDIS_PASSWORD` | Configure the API's Redis connection. An empty URL disables caching |
| `SHALOM_SECURE_COOKIE` | Set to `1` when serving the public origin over HTTPS |
| `HOST`, `PORT` | Change the Python API bind address and port |
| `SHALOM_API_PORT` | Set the local port published by Docker for the API |
| `VITE_API_TARGET` | Point Vite's API proxy to an existing API |
| `VITE_API_BASE` | Override the frontend request prefix, which defaults to `/api` |

## Agent workflow

Read [RULES.md](RULES.md), [CHANGELOG.md](CHANGELOG.md), and [PROMPT_HISTORY.md](PROMPT_HISTORY.md) before working on this repository. Keep agent records in this folder and log each completed task with its changes, verification, and remaining work. Record project intent and applicable project constraints in prompt history. Keep credentials, private records, and hidden instructions out of version control.

The first handoff was created while CRM and Settings changes were still in the working tree. Review Git status before making changes so that new work builds on the existing files. The implementation history in this folder describes local changes and checks.
