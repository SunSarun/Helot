<div align="center">
  <img src="ui/src/assets/logo.webp" alt="Shalom Solution Co., Ltd" width="110" />
  <h1>Helot CRM</h1>
  <p>Client, tax-service, document, deadline, communication, and billing management for Shalom Solution Co., Ltd.</p>
</div>

## What it does

- Manage client companies, contacts, consultations, and role-scoped access.
- Track tax and advisory services through milestones, documents, tasks, and deadlines.
- Communicate with clients and staff using separate, private chat areas with attachments.
- Manage invoices, payments, follow-ups, calendars, reports, and account settings.
- Give invited clients a portal to follow assigned services, upload required documents, and message their team.
- Run outreach campaigns. Telegram campaigns go to people who pressed Start in the bot, and Email campaigns are sent through a self-hosted Stalwart mail server.
- Open the CRM inside Telegram as a Mini App, for clients and staff, once the CRM has a public HTTPS address.

The staff roles are Administrator, Manager, Agent, and Finance Employee. The client portal role is User. Authorization is enforced by the API and applies to records as well as navigation.

## Technology

| Layer | Technology | Location |
| --- | --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS v4, React Router | [`ui/`](ui/) |
| API | Python 3.12, Flask, Gunicorn, REST JSON | [`core-system/`](core-system/) |
| Production-shaped storage | PostgreSQL 18 and Redis 8 | [`compose.run.yml`](compose.run.yml) |

## Install on a server

On Ubuntu, Arch Linux or Alpine Linux, without Docker:

```sh
curl -fsSL https://raw.githubusercontent.com/SunSarun/Helot/slop/install.sh | sudo bash
```

It asks for the settings, writes `/opt/helot/.env` and starts the services. See [Install without Docker](docs/install.md).

## Local preview

The default Compose stack runs the API, PostgreSQL, and Redis. It does not seed production data or create an administrator automatically. Every setting lives in the root `.env`. Copy the template, which lists them all with their defaults, then set strong local-only `POSTGRES_PASSWORD` and `REDIS_PASSWORD` values in `.env` before first startup:

```sh
cp .env.example .env
chmod 600 .env
```

Build the backend images and start the backend services:

```sh
docker compose build core-system db
docker compose -f compose.run.yml up -d --no-build --wait core-system db redis
curl -fsS http://127.0.0.1:5001/api/health
```

Add `telegram-bot` to the `up` command to also run the worker that reads the Telegram bot's /start messages.

By default, project image builds create both `:0.1.0` and `:latest` tags, and the runtime defaults to `latest`. Set `HELOT_VERSION` for a new build version or `HELOT_IMAGE_TAG` to run a specific version. See [image versioning](docs/build.md#image-versions) for the API, UI, PostgreSQL and worker workflow.

Create the first administrator. This command prompts for a password and does not put it in shell history:

```sh
docker compose -f compose.run.yml exec core-system \
  python -m scripts.create_admin --name "CRM Administrator" --email "crm-admin@example.com"
```

Run the UI with Vite:

```sh
cd ui
npm ci
npm run dev -- --host 127.0.0.1 --port 8081
```

Open `http://127.0.0.1:8081`. To use the packaged nginx UI instead, see [Deployment](docs/deployment.md). Vite proxies `/api` to `127.0.0.1:5001` by default. Local settings include English, Khmer, Simplified Chinese, and light, dark, or system appearance.

## Local demo accounts and sample records

The optional PostgreSQL preview seed adds fictional records, one account per staff role, and two client portal logins for the same company: its company admin and a colleague. See the [database guide](database/README.md) for the import command and preview credentials.

## Documentation

- [Documentation hub](docs/README.md)
- [User guide](docs/user-guide.md)
- [Developer guide](docs/developer-guide.md)
- [System design](docs/system_design.md)
- [Project naming and migration](docs/project-naming.md)
- [Build guide](docs/build.md)
- [Deployment and production-readiness checklist](docs/deployment.md)
- [Database and seed guide](database/README.md)

The deployment guide describes a production-shaped preview and lists the work still required before a public production launch. This repository has not been deployed publicly.

## Authors

- [@Sun Sarun](https://sarun.dev/)
- @Cheat Chanlyhour
- @So Meta
- [@Math Ly](https://lymath.online)
