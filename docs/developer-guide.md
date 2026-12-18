# CRM Developer Guide

The React frontend runs on Vite and uses the same-origin `/api` proxy. The Python API issues HttpOnly session cookies and applies role and client scope checks before returning records or making changes. The UI does not store CRM records in browser storage.

## API and database

The API source and reference are in [core-system/api](../core-system/api/README.md). Workspace persistence is in [repository.py](../core-system/crm/repository.py). [config.toml](../core-system/config.toml) switches between SQLite test storage and PostgreSQL production storage. The API initializes from the [SQL templates](../database/README.md).

## Local verification

Run `npm run lint` and `npm run build` in `ui/`. With the API running, `npm run preview` serves the built app and proxies API requests. To verify writes without changing the local database, run the API with `SHALOM_DB_PATH` pointed at a copy of the SQLite file.

Run `SHALOM_DB_MODE=test python -m unittest discover -s tests` in `core-system/` to check customer access, service milestones, chat attachments, and reservation conversion against a temporary database.
