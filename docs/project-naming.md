# Helot project naming

Helot is the software project's name. Shalom Solution remains the consulting company's name in the customer interface, logos, invoices, receipts and messages.

| Internal identifier | Current name |
| --- | --- |
| Application environment variables | `HELOT_*` |
| Health response service | `helot-crm` |
| Docker images | `helot-crm-api:latest`, `helot-crm-ui:latest`, `helot-crm-postgres:latest` (also release tags such as `:0.1.0`) |
| Default PostgreSQL database and role | `helot_crm`, `helot` |
| Session cookie | `helot_session` |
| Redis workspace namespace | `helot:workspace:v3:*` |
| Browser language preference | `helot-language` |
| Telegram tab storage | `helot.telegramLaunch` |
| Direct-run secret directory | `~/.local/state/helot-crm` (or under `XDG_STATE_HOME`) |
| CSV exports | `helot-clients-export.csv`, `helot-crm-report.csv` |

The Compose project and volumes keep their existing names, including `helot_pgdata` and the private credential volume. Uploaded files remain under `~/helot-data`; tokens stored through Docker remain under `/app/secrets` inside the private volume.

## Existing installations

Rename `SHALOM_*` keys in the root `.env` or Compose environment to `HELOT_*`, preserving their values. Standard PostgreSQL and Redis variables (`POSTGRES_*`, `PG*`, `REDIS_PASSWORD`) keep their names. The backend's `crm/environment.py` also accepts the previous application prefix for direct-run compatibility. Explicit Helot values, including empty strings that disable an optional connection, take priority.

Changing `POSTGRES_DB` or `POSTGRES_USER` does not rename a database or role already stored in a PostgreSQL volume. For an existing installation, either keep those two explicit settings pointed at its existing database and role, or perform a planned database/role rename while its API and database workers are stopped. Do not replace or initialize its data volume to change a project name.

The local preview was migrated in place on 2026-12-20: its existing database and role were renamed to `helot_crm` and `helot`, and the API, database, UI and existing workers were recreated with Helot image names. A private custom-format backup was taken first under `~/helot-data/backups`, and the client, user, task, invoice, payment, report, uploaded-file and engagement counts were checked afterward. No business records or passwords were rewritten.

## Saved sessions and settings

- The API issues `helot_session` and accepts an existing `shalom_session` until its stored session expires or is revoked. A present Helot cookie takes priority.
- Browser language and Telegram launch values move to their Helot keys when read.
- Direct-run secret reads can fall back to the previous state directory. Saving uses the Helot directory; clearing a credential removes the former copy too. Explicit credential file paths and Docker credential volumes are retained.
- The fixed prefix used to validate historical password records remains part of their stored format. New passwords use the existing salted password format.
- Earlier Agent history retains the names that were actually used at the time. Other remaining Shalom identifiers are company branding or explicit compatibility code and its tests.

After updating the running preview, refresh browser tabs to load the Helot frontend bundle.
