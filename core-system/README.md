# Helot CRM API

The API uses PostgreSQL for records, files, and sessions. Redis optionally caches staff workspace reads. The API checks each cached entry against the current PostgreSQL snapshot and falls back to PostgreSQL when Redis is unavailable.

Use [Docker Compose](../docs/deployment.md) to start the API with PostgreSQL and Redis. For a direct run, install [requirements.txt](requirements.txt), set `HELOT_DATABASE_URL`, and run `python -m api` from this directory. The default direct API address is `127.0.0.1:5000`. Invoice, receipt and exported-table PDFs use WeasyPrint, which needs the Pango library on the system (on Debian, `libpango-1.0-0` and `libpangoft2-1.0-0`), and Noto Sans, Noto Sans Khmer and a Chinese font for Khmer and Chinese text. The Docker image includes them.

Under Compose these come from the project-root `.env` (all settings are listed in `../.env.example`).

| Variable | Purpose |
| --- | --- |
| `HELOT_DATABASE_URL` | PostgreSQL connection string |
| `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | PostgreSQL connection settings used when there is no connection URL |
| `HELOT_REDIS_URL` | Optional Redis connection URL. Use `rediss://` for TLS |
| `HELOT_REDIS_PASSWORD` | Redis password when supplied separately from the URL |
| `HOST`, `PORT` | Direct API bind address and port |
| `HELOT_SECURE_COOKIE` | Set to `1` when serving behind HTTPS. Telegram Mini App sessions then also work inside Telegram Web |
| `HELOT_TELEGRAM_BOT_TOKEN` | Optional bot token fallback. Administrators normally paste the token in Settings |
| `HELOT_TELEGRAM_TOKEN_FILE` | Where a token saved in Settings is stored (owner-only file) |
| `HELOT_TWO_STEP_KEY_FILE` | Where the key for two-step sign-in codes is stored (owner-only file, created on first use). Back it up with the database |
| `HELOT_STALWART_SMTP_HOST`, `HELOT_STALWART_SMTP_PORT`, `HELOT_STALWART_SMTP_SECURITY` | Stalwart SMTP endpoint for Email campaigns. Defaults: `stalwart`, `465`, `tls` |
| `HELOT_STALWART_SMTP_PASSWORD` | Password of the CRM's Stalwart mailbox |
| `HELOT_STALWART_SMTP_CA_PEM` | Optional CA certificate (PEM) for a privately signed Stalwart certificate |

See the [API reference](api/README.md), [database and preview guide](../database/README.md), and [developer guide](../docs/developer-guide.md).
