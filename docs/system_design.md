# Helot CRM: system design

This document explains how the system works end to end: what runs where, how a request flows, how data is stored, how the web app is built, and how to run, deploy, and test it. It describes the code as of 2026-12-20. When behaviour changes, update the matching section, and record the change in `Agent/CHANGELOG.md` as usual.

For task-level guides, see [docs/README.md](README.md). For the API field reference, see [core-system/api/README.md](../core-system/api/README.md).

## Contents

1. [Overview](#overview)
2. [Where to change what](#where-to-change-what)
3. [Backend service and API](#backend-service-and-api)
4. [Data model and persistence](#data-model-and-persistence)
5. [Frontend application](#frontend-application)
6. [Running, deploying and testing](#running-deploying-and-testing)

## Overview

Helot CRM serves Shalom Solution, a consulting firm. It has two front doors in one web app:

- **Staff workspace** (`/overview`, `/clients`, `/communications`, …) for Administrators, Managers, Agents, and Finance Employees. It manages clients, contacts, services, reservations, documents, tasks, billing, campaigns, reports, and users, and it holds client and internal conversations.
- **Client portal** (`/portal/...`) for client users (role `User`). They see their own company's services, documents, and invoices, upload requested documents, and message their consulting team.

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -->|/api JSON, session cookie| P[nginx in ui container<br/>or Vite dev proxy]
  P --> A[core-system<br/>Python API: dispatch in api/routes.py]
  A --> R[crm/ repository, chat, campaigns]
  R --> D[(PostgreSQL)]
  R -.workspace snapshot cache.-> C[(Redis, production only)]
```

**How a request flows**

1. The browser calls a same-origin `/api/...` URL with JSON and the `helot_session` cookie. In production, nginx in the `ui` container proxies the call. In development, the Vite dev server does.
2. `dispatch()` in `core-system/api/routes.py` checks the content type and parses the body. It resolves the session to a user, and that user's role determines the permissions in `crm/access.py`.
3. The router applies role checks and **client scoping**. Staff see only the clients their role and assignments allow, and portal users see only their own company.
4. Persistence functions in `core-system/crm/` read and write the database. Writes that need ordering take `lock_writes()`.
5. Most workspace writes return a fresh role-scoped snapshot, so the UI updates from the response. Messenger pages fetch their own data and poll for updates.

**Core rules that hold everywhere**

- The API speaks JSON and uses GET, POST, PATCH, and PUT, with no DELETE. Files up to 1 GB stream as raw bytes to `POST /api/uploads` and are stored on disk in `~/helot-data`. Downloads stream as forced file downloads. JSON requests are capped at 14 MB.
- All environments use PostgreSQL. The schema is reapplied at every start, so new tables and indexes must use `IF NOT EXISTS`, and new columns need explicit upgrade code.
- Permissions always come from the server. The UI hides what a role cannot do, and the API enforces it.
- Chat bodies are plain text. The server never stores HTML. Formatting is an escaped markup marked with U+2063, rendered by React.
- Every user-visible string is in English in the code, with matching keys in `ui/src/locales/km.json` and `zh-CN.json`.
- A running Docker API keeps its old code until its image is rebuilt and the service recreated. Build explicitly with `docker compose build core-system db`, then start the backend through `compose.run.yml`; a UI-only rebuild should use `--no-deps` to avoid restarting backend services.

## Where to change what

| To change… | Look in |
| --- | --- |
| An API endpoint, its access rules or client scoping | `core-system/api/routes.py` (contacts and campaigns: `campaign_routes.py`) |
| Role permissions | `core-system/crm/access.py`, plus display metadata in `ui/src/data/accessRoles.js` |
| Business logic and SQL for workspace records | `core-system/crm/repository.py` |
| Client and internal conversations, replies, drafts | `core-system/crm/chat.py` |
| Campaigns and contacts | `core-system/crm/campaigns.py` |
| Spreadsheet import and export (columns, checks, duplicate rules) | `core-system/crm/imports.py`, `ui/src/lib/dataTransfer.js`, `ui/src/lib/spreadsheet.js`, `ui/src/components/transfer/` |
| PDF exports (page layout, column widths, Khmer line breaks) | `core-system/crm/export_documents.py`, `core-system/crm/document_assets/export.html`, `core-system/crm/printing.py`, `ui/src/components/transfer/ExportDialog.jsx` |
| Telegram bot token, /start subscribers and campaign delivery | `core-system/crm/telegram.py`, `core-system/crm/telegram_bot.py`, `core-system/scripts/telegram_bot.py` |
| Telegram Mini App | `core-system/crm/telegram_app.py`, `ui/src/pages/TelegramMiniApp.jsx`, `ui/src/lib/telegramWebApp.js`, `ui/src/components/layout/TelegramTabBar.jsx` |
| Two-step sign-in (Google Authenticator) | `core-system/crm/two_step.py`, `core-system/scripts/reset_two_step.py`, `ui/src/components/auth/`, `ui/src/pages/TwoStepSettings.jsx`, `ui/src/components/layout/TwoStepAlert.jsx`, `ui/src/components/modals/MemberTwoStep.jsx` |
| How long a sign-in lasts | `core-system/crm/repository.py` (`SESSION_HOURS`, `_signed_in`, `save_session_settings`), `ui/src/pages/SignInExpirySettings.jsx` |
| Email campaign delivery (Stalwart SMTP) | `core-system/crm/stalwart_settings.py` |
| Updates to the person who booked a consultation | `core-system/crm/consultation_messages.py` (checks and delivery shared with `contact_messages.py`), `ui/src/lib/consultationMessages.js` (ready-made messages), `ui/src/lib/useConsultationUpdate.js`, `ui/src/components/consultations/ConsultationUpdate.jsx` |
| Admin sending settings | `ui/src/pages/SettingsPage.jsx`, `TelegramSettings.jsx`, `TelegramMiniAppSettings.jsx`, `EmailConnectionSettings.jsx` |
| Government tax deadlines | `core-system/crm/tax_calendar.py`, `core-system/scripts/sync_tax_deadlines.py` |
| Tables and indexes | `database/schema/postgresql.sql` |
| Database selection and connections | `core-system/crm/config.py`, `core-system/crm/database.py` (settings in the project-root `.env`) |
| Routes and page guards in the UI | `ui/src/App.jsx` |
| Sidebar groups and labels | `ui/src/components/layout/WorkspaceLayout.jsx` (staff), `ui/src/components/layout/PortalLayout.jsx` (portal) |
| Dashboards and charts | `ui/src/pages/OverviewPage.jsx`, `ui/src/pages/portal/PortalRecords.jsx` (`PortalOverviewPage`), `ui/src/components/dashboard/DashboardParts.jsx`, `ui/src/lib/dashboard.js`, `ui/src/pages/ReportsPage.jsx` |
| Shared client state and actions | `ui/src/context/CrmContext.jsx`, `ui/src/lib/workspaceApi.js` |
| The messenger (portal Messages and staff Messages) | `ui/src/pages/portal/PortalMessagesPage.jsx`, `ui/src/pages/CommunicationsPage.jsx`, `ui/src/components/chat/` |
| Chat formatting format | `ui/src/lib/richText.js` |
| Translations | `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json` |
| Containers, ports and environment | `compose.yml`, `compose.run.yml`, the Dockerfiles |
| API tests | `core-system/tests/test_workspace_flows.py` |

## Backend service and API

The backend is a single Python process in `core-system/`. It serves a JSON-only HTTP API under `/api`. It has no web framework layer of its own. Every request goes through one function, `dispatch()` in `core-system/api/routes.py`. That function parses the request, works out who the caller is, applies role checks and client scoping, and calls into `core-system/crm/` (`repository.py`, `chat.py`, `campaigns.py`) for persistence.

### Files at a glance

| File | Role |
| --- | --- |
| `core-system/app.py` | Compatibility entry point. It re-exports `app` and `run` from `api.server`, and `python app.py` calls `run()`. |
| `core-system/api/__main__.py` | `python3 -m api` (run from `core-system/`) calls `run()`. |
| `core-system/api/server.py` | Transport adapter. It runs `init_db()` at import time and exposes a Flask `app` when Flask is installed. Otherwise it uses a stdlib `ThreadingHTTPServer` handler. It sets the request size cap `MAX_REQUEST`. |
| `core-system/api/routes.py` | `dispatch()`, `_route()`, auth and session cookies, the role-scoped workspace snapshot (`_access_snapshot`), client scoping (`_visible_clients`), and the chat, internal-chat and portal-upload sub-routers. |
| `core-system/api/campaign_routes.py` | Sub-router for `/api/contacts*` and `/api/campaigns*`. It returns `(status, body)` tuples. |
| `core-system/api/README.md` | Endpoint summary and write-field reference for API consumers. |
| `core-system/crm/billing_files.py` | **Invoices and receipts in Files**: the ones exported or shared. A row names the record and keeps its signature; the PDF is printed from the record each time (`save`, `listing`, `document`, `signature`, `remove`, and `add_shared` for links that worked before 0.1.16). |
| `core-system/crm/drive.py` | **Files**: My files, team folders, All staff, client folders and sharing. Works out access per request from an item and its parent folders (`browse`, `create_folder`, `add_file`, `rename`, `delete`, `download`, `sent_file`, `share_targets`, `get_shares`, `set_shares`), and which files may have a public link (`linkable`, `public_file`). |
| `core-system/crm/imports.py` | **Spreadsheet imports** for clients, contacts, services and tasks (`run`). Checks each row with the matching form's rules, skips rows that match an existing record or an earlier row of the file, and with `commit` adds the ready rows in one transaction under table locks. `PERMISSIONS` names each kind's permission and `FIELDS` its columns and length limits. |
| `core-system/crm/export_documents.py` | **PDF exports** of a table chosen in the export window (`export_pdf`). `checked` validates the request; `layout` sizes the page, text and columns from the text itself (`_measure`, `_balance`); `_breakable` marks where Khmer lines may wrap. |
| `core-system/crm/printing.py` | Shared WeasyPrint printing for invoices, receipts and exported tables: the Jinja environment for `document_assets/` (autoescaped, with `money` and `day` filters), the logo as a `data:` URL, and `print_pdf`, which prints one or several documents into one PDF, one print at a time, and fetches nothing but `data:` URLs. |
| `core-system/crm/signatures.py` | A staff member's handwritten signature on exported PDFs: `process` (picture to a PNG cut to its ink, blank refused), `sign` (what a request prints, and keeping it), `saved`, `forget`, and `printed` (the block in the document's language, `document_assets/signature.html`). |
| `core-system/crm/access.py` | Role names, the permission sets per role, legacy role aliases, and `permissions()`, `allows()` and `migrate_roles()`. |
| `core-system/crm/config.py` | Reads `HELOT_DATABASE_URL` (or libpq's `PG*` variables) into a frozen `DatabaseConfig`, stored as module-level `DATABASE` and evaluated at import. |

### Process startup

1. **Entry.** There are three ways to start the service:
   - `python3 -m api`, or `python app.py`, calls `run()`. It reads `HOST` (default `127.0.0.1`) and `PORT` (default `5000`).
   - The container (`core-system/Dockerfile`) runs `gunicorn --bind 0.0.0.0:5000 --workers 2 api.server:app`.
2. **Config resolution.** Importing `crm.config` runs `load_database_config()`:
   - The PostgreSQL DSN is read from `HELOT_DATABASE_URL`. If that is empty, all of `PGHOST`, `PGDATABASE`, `PGUSER` and `PGPASSWORD` must be set, or startup fails with `RuntimeError`. An empty DSN lets libpq read the `PG*` variables.
   - `postgres_dsn` is declared `repr=False` so the DSN, which can contain credentials, never appears in a logged `repr`.
3. **Driver imports.** `crm/database.py` requires `psycopg`. `crm/cache.py` imports `redis` when `HELOT_REDIS_URL` is set. The Redis password comes from the URL or from `HELOT_REDIS_PASSWORD`.
4. **Schema setup (`init_db()`, called at import of `api/server.py`).**
   - **PostgreSQL:** takes `pg_advisory_xact_lock(410921507322)` so several Gunicorn workers do not race on first boot. It then runs `database/schema/postgresql.sql` and `migrate_roles()`.
   - `migrate_roles()` rewrites the legacy role labels `Service Employee` to `Agent` and `Customer` to `User`.
5. **Server choice.** If `flask` imports, `run()` calls `app.run()`, which is Flask's development server. Otherwise it serves with `ThreadingHTTPServer(..., _CrmHandler)`. Production always uses Gunicorn with the Flask `app`.

Deployment topology (`compose.run.yml`, `ui/docker/nginx.conf.template`):
- The UI container's nginx serves the SPA and proxies `/api/` to `CRM_API_UPSTREAM` (default `core-system:5000`). It uses `client_max_body_size 14m` for JSON (matching `MAX_REQUEST`) and `1025m` for `location = /api/uploads`, and sets `X-Forwarded-Proto`.
- The API port is published on host `127.0.0.1:5001` (`HELOT_API_BIND`, `HELOT_API_PORT`).
- The Vite dev and preview proxy targets `VITE_API_TARGET` from the project-root `.env` (default `http://127.0.0.1:5001`). A bare `python3 -m api` listens on 5000, so for local development set `PORT=5001` or `VITE_API_TARGET`.

### HTTP server model

`api/server.py` contains two adapters. Both call the same function:

```
dispatch(method, path_with_query, content_type, raw_body_bytes, cookie_header, secure) -> (status, json_body, headers)
```

| Aspect | Flask adapter | Stdlib adapter (`_CrmHandler`) |
| --- | --- | --- |
| Routes | `GET /` (path `""`) and `/api/<path:path>` for GET, POST, PATCH and PUT. Flask also answers OPTIONS on its own and maps HEAD onto GET routes. Other methods get a Flask 405. | `do_GET`, `do_POST`, `do_PATCH` and `do_PUT` for any path. HEAD and DELETE get the stdlib 501. |
| Size limit | `MAX_CONTENT_LENGTH = 14 MiB`. A custom 413 handler returns JSON `{"error": "The attachment exceeds the upload limit."}`. | Reads `Content-Length` and returns the same 413 before reading the body. |
| Query string | Re-attached to the path and decoded as latin-1. | `self.path` is passed through unchanged. |
| `secure` flag | `request.is_secure` | Always `False` |
| Body encoding | `jsonify(data)` | `json.dumps(data)`, `Content-Type: application/json` and `Content-Length` |

No endpoint uses DELETE. Removal is modelled as a status change (users `Inactive`, campaign `archive`) or as an empty draft.

`MAX_REQUEST` (14 MiB) applies to JSON requests, including small base64 `fileData` attachments (10 MB, `repository.MAX_FILE_BYTES`). `POST /api/uploads` is handled before `dispatch` by `api/server.py`, which raises the per-request limit to 1 GiB and streams the body to `routes.upload`. File downloads are returned from `dispatch` as `files.FileBody` and streamed by the server layer.

### Request parsing and limits (`dispatch`)

1. **Content type.** For any method other than GET or HEAD, the media type (before `;`) must be exactly `application/json`. Otherwise the response is **415**. This includes body-less actions such as `POST /api/auth/logout` and `POST /api/tasks/{id}/remind`, which must send `{}` or an empty body with the JSON content type.
2. **Body.** The body is parsed with `json.loads(raw)`. An empty body becomes `{}`. A top-level value that is not an object returns **400** `The request must contain a JSON object.` Invalid JSON raises `JSONDecodeError`, a `ValueError`, so it returns **400** with the parser message verbatim (for example `Expecting value: line 1 column 1 (char 0)`).
3. **URL.** `urlsplit()` separates path and query. The query goes through `parse_qs(..., max_num_fields=20)`, and more than 20 fields raises `ValueError`, which returns 400. The only query parameter in use is `before`, a history cursor. `_before_cursor()` requires 1–19 digits with `0 < n < 2**63`, otherwise 400 `Invalid history cursor.`
4. **Session token.** `_session_token()` reads `helot_session` from the `Cookie` header with `SimpleCookie`.
5. **Field limits** are enforced in the repository layer, not in the router. Examples:
   - Message and draft bodies: at most 5,000 characters, no NUL.
   - `requestId`: `[a-zA-Z0-9-]{16,64}`.
   - Attachment names: at most 255 characters, no control characters.
   - Passwords: 8–256 characters for new passwords.
   - Reservation fields: at most 255 characters, message at most 4,000.
   - Dates: `YYYY-MM-DD`.

### Authentication and sessions

**Credentials and hashing (`crm/repository.py`).**
- `hash_password()` uses PBKDF2-HMAC-SHA256 with 600,000 iterations and a 16-byte random salt, stored as `salt:hexdigest`.
- `_valid_password()` also accepts the legacy unsalted format (SHA-256 of a fixed prefix plus the password, with no `:`). `authenticate_user()` rehashes a legacy hash to PBKDF2 on the next successful login.
- The update is guarded with `WHERE id = ? AND password_hash = ? AND email = ? AND status = 'Active'`. A concurrent password or email change or a deactivation therefore makes the login fail instead of overwriting it.

**Session tokens.**

| Property | Value |
| --- | --- |
| Token | `secrets.token_urlsafe(32)`, sent only in the cookie |
| Storage | `sessions(token_hash PK, user_id FK users ON DELETE CASCADE, expires_at BIGINT)`. Only the SHA-256 of the token is stored (`_token_hash`). |
| Lifetime | Hours from `session_settings`: `client_hours` for `User`, `staff_hours` for every other role; 12 by default. Absolute, with no sliding renewal. The cookie `Max-Age` is the same. |
| Validation | `session_user()` joins `sessions` to `users` where `expires_at > now` and `users.status = 'Active'`. |
| Cookie | `helot_session=<token>; Max-Age=<seconds the session has>; Path=/; HttpOnly; SameSite=Lax`, plus `Secure` when the request was HTTPS (Flask `is_secure`) or `HELOT_SECURE_COOKIE=1`. Telegram Mini App sign-ins use `SameSite=None; Secure; Partitioned` when cookies are secure, so the session survives inside Telegram Web's frame. |

**Session lifecycle.**
- **Login and accept** (`_signed_in`) create a new token, unless the account still needs its second step (below). In the same transaction they delete every expired session and the caller's previous session token, which rotates the session on login.
- **Changing the lifetime** (`save_session_settings`, `PUT /api/admin/sessions`, `userAdmin`) accepts only the values in `SESSION_HOURS` (1 hour to 30 days). Open sessions are cut to at most the new time from now; they are never extended, because the browser drops the cookie at the time it was given. It locks `users`, and `_signed_in` updates `users` before it reads the setting, so a sign-in under way cannot keep the old time. The change is recorded in the activity.
- **Logout** deletes the session row and returns `Set-Cookie` with an empty value and `Max-Age=0`.
- **Telegram Mini App** (`crm/telegram_app.py`). `initData` is checked with HMAC-SHA256 keyed by `HMAC("WebAppData", bot token)`, must be at most 24 hours old, and may not repeat a field. A Telegram account linked in `telegram_app_links` signs in through `_signed_in` without a password. Linking requires the account's password. Unlinking (Mini App sign-out) also deletes the session. An account with two-step sign-in enters a code for each new session (its own valid session is reused), and is linked only once the code is right. Staff without an app are told `linked: false`, so they type their password before they set one up.
- **Status change:** setting a user to any status other than `Active` (`update_user`) deletes all of that user's sessions. `Inactive` also deletes pending invitations. Every place that ends sessions uses `end_sessions(conn, user_id, keep)`, which also deletes sign-ins still waiting for a code.
- **Email or password change** (`update_own_settings`) requires `currentPassword` and deletes all of the user's other sessions. The current session is kept.

**Two-step sign-in (`crm/two_step.py`).** Time-based codes (TOTP, RFC 6238: SHA-1, 6 digits, 30 s) from Google Authenticator or any app like it. `required(role)`: every staff role must use it; for `User` it is a choice in Settings, offered once after accepting an invitation.
- **No session before the code.** Password sign-in, accepting an invitation, and opening or linking the Mini App all call `begin(conn, user, purpose)`. It returns `None` (nothing more needed), or a `Step`, which the API answers with **401** and `twoStep: {step, challenge, …}`: `code`, or `setup` for staff without an app, with the new key as text, `otpauth://` address and QR code. `POST /api/auth/two-step` (`finish`) takes the challenge and a code, and only then calls `_signed_in`. The 401 keeps pages from an older release working: they show its `error`.
- **Challenges** are in `two_step_challenges`: a hashed random token, 10 minutes for a code and 30 for a set-up, for one account and one purpose. One started in Settings cannot sign anyone in, and a set-up is refused once the account has an app, so a password alone never replaces one.
- **The secret** is not stored. It is an HMAC of a random `seed` in the database with a server key in `HELOT_TWO_STEP_KEY_FILE`, a file outside the database made on first use. A copy of the database alone cannot make codes. `key_id` names the key a row was made with: with another key, or none, codes are refused and the log says why. The QR code is drawn by the API (`segno`), so the secret reaches no other service.
- **Checking.** One step either way counts (a phone's clock may be 30 s off). `last_step` lets each code be used once. From the fifth wrong code in a row, each doubles the wait from 1 minute up to 1 hour (**429** with `minutes`). The refusal is raised after the transaction, so the count is saved. Digits of other scripts (Khmer) are read as 0–9.
- **Recovery codes**: ten of 10 letters and digits, each used once, stored as HMACs. They are not counted as tries and still work during a wait.
- **Settings** (`/api/me/two-step`): the first app needs the current password; another phone, new recovery codes and (clients only) turning it off need a code. A new app ends the account's other sessions.
- **Reset**: an Administrator in User accounts (not for themselves), or `python -m scripts.reset_two_step --email …` on the server. It removes the app and codes, ends the sessions and is recorded in the activity.

**Invitations instead of self-signup.**
- `POST /api/users` (`create_invitation`) creates a user with status `Invited`. The invitation token is `token_urlsafe(32)`, stored hashed in `invitations`, and expires after 7 days.
- The API sends no email. The raw token is returned once in the 201 response for the administrator to deliver. `POST /api/users/{id}/invitation` issues a fresh token, replacing the old hash.
- `POST /api/auth/accept` checks the token hash, expiry and `status = 'Invited'`. It sets the password (8–256 characters), sets the user `Active`, deletes the invitation, and signs the user in, staff after they set up their authenticator app.
- **Editing an account** (`repository._update_account`): fields sent unchanged change nothing. Clients (`assigned_manager`), tasks (`assignee`), engagements (`owner`, `owners`) and communications (`employee`) name staff rather than point to an ID, and an Agent sees only work under their own name, so `_move_staff_work` renames them in the same transaction. Activities, messages, reports, links and signatures are records of the time and keep the old name. Staff names must differ, deleted accounts included; if two accounts already share one, the work stays because nobody can tell whose it is. A display or full name that matched the old name follows it. A new email deletes a pending invitation, which went to the old address; sessions stay. `newPassword` replaces the password, ends the person's sessions and is recorded as "set a new password for" (never the password itself); an account without a password yet must accept its invitation. On their own account an Administrator also sends `currentPassword` for a new email or password, and their other sessions end (`own_session`). Everything else is recorded as "updated the account of".
- An `Invited` member cannot be set `Active` through `PATCH /api/users/{id}`. They must accept the invitation.
- An `Inactive` member with no password cannot be reactivated until the invitation is restored.

**CSRF and origin.**
- There is no CSRF token and no `Origin` or `Referer` check.
- Cross-site protection relies on two things together:
  1. `SameSite=Lax`, so the cookie is not sent on cross-site POST, PATCH or PUT.
  2. The mandatory `application/json` content type. A cross-origin `fetch` with that type triggers a CORS preflight, and the API emits no CORS headers, so the preflight fails.
- Both properties are load-bearing. Relaxing the content-type check or adding permissive CORS would open CSRF.
- `docs/deployment.md` requires the UI and API to be served on the same origin.

**Login throttling.** Codes of two-step sign-in are limited (above); passwords are not. There is no attempt counter, lockout, delay or CAPTCHA on `/api/auth/login`, `/api/auth/accept` or the public `POST /api/reservations`.
- A failed login always returns the same 401 `Invalid email or password.` A right password on an account with two-step sign-in returns a different 401, with `twoStep`.
- An unknown or inactive email returns before PBKDF2 runs, so response time differs from a wrong password for a real account.
- Login accepts passwords of 1–256 characters, so legacy seeded accounts still work. Only accept and password change enforce the 8-character minimum (also used by `scripts/create_admin.py`).

### Roles and permissions (`crm/access.py`)

Permissions are flat strings. Each role maps to a fixed set in `ROLE_PERMISSIONS`. The sets live in code and cannot be edited at runtime.
- `allows(role, perm)` is the only check the routes use.
- `permissions(role)` returns `{perm: True}` for the UI.
- `normalize_role()` maps the legacy labels `Service Employee` to `Agent` and `Customer` to `User` everywhere, including role values sent by API clients.

| Permission | Administrator | Manager | Agent | Finance Employee | User (portal) |
| --- | :-: | :-: | :-: | :-: | :-: |
| `clientsView` | ✓ | ✓ | ✓ | ✓ | |
| `clientsAll` (no client scoping) | ✓ | ✓ | | | |
| `clientsEdit` | ✓ | ✓ | | | |
| `confidentialDocs` (documents module) | ✓ | ✓ | | | |
| `servicesManage` (engagements read, service list) | ✓ | ✓ | ✓ | | |
| `contractsManage` (engagement write, service types, fees) | ✓ | ✓ | | | |
| `tasksManage` (task read, own-task edit) | ✓ | ✓ | ✓ | | |
| `tasksAssign` (task create and full edit) | ✓ | ✓ | | | |
| `communicationsManage` (communications, client chat) | ✓ | ✓ | ✓ | | |
| `contactsManage`, `campaignsManage` | ✓ | ✓ | | | |
| `reservationsManage`, `historyView` | ✓ | ✓ | | | |
| `recordsDelete` (soft-delete clients, services, documents, tasks, interactions, contacts, campaigns) | ✓ | ✓ | | | |
| `reportsExport` (checked only by the UI `/reports` route) | ✓ | ✓ | | ✓ | |
| `billingManage` | ✓ | | | ✓ | |
| `userAdmin` | ✓ | | | | |
| `internalChat` | ✓ | ✓ | ✓ | ✓ | |
| `portalAccess` | | | | | ✓ |

`chat.STAFF_ROLES` is derived from `internalChat`. It decides who appears in the staff internal-chat directory. Portal users use the same one-to-one chat with colleagues from their own company (`chat._eligible_peer`).

### Client scoping

Scoping happens on the server. The UI only ever receives records the caller may see. Two functions in `routes.py` do the work.

**`_visible_clients(user, clients, agent_name)`**
- A role with `clientsAll` sees every client.
- Otherwise a client is visible if one of these holds:
  - Its `id`, `code` or `companyName` (case-insensitive) is in the user's comma-separated `users.assigned_clients`.
  - `agent_name` is set and equals `client.assignedManager`.

**`_agent_assignment_name(user)`**
- Returns the user's `name` only if the role is `Agent` and `repository.has_unique_staff_name(name)` is true, meaning exactly one non-portal user has that name.
- **Why:** client manager assignment (`clients.assigned_manager`) and task assignee (`tasks.assignee`) are stored as display names, not user IDs. If two staff share a name, the Agent loses name-based scoping instead of seeing the other person's clients and tasks.
- `create_invitation` rejects a new staff account whose name duplicates an existing staff name.

**`_access_snapshot(user)` builds the role-filtered workspace.** It is returned by bootstrap, login and most writes.
- Every snapshot adds `user.settings` and `user.twoStep` (`user_with_settings`; true when the account has an authenticator app) and `user.permissions`.
- **Portal `User`:** returns `repository.get_customer_workspace(user)` instead. It contains:
  - One client, `{id, code, companyName}`, resolved through `portal_memberships`.
  - `company`: that company's editable details `{id, code, companyName, registrationNumber, taxVatTin, businessType, contactPerson, phone, email, companyEmail, address}`, and `profileRequest`: its waiting change request, or else the last answered one, as `{id, changes, status, requestedBy, requestedAt, decidedAt, response}` (`null` when there is none).
  - Engagements without `fee` or `owner`.
  - Only the documents that match a checklist item of the company's engagements.
  - Reservations as `{id, status, appointmentDate, serviceInterest}`.
  - Empty arrays for every staff collection.
- **Staff:** starts from `repository.get_bootstrap()`, the full unfiltered workspace, then filters:
  - `clients`: `_visible_clients`, or `[]` without `clientsView`. Without `clientsAll`, `registrationNumber`, `taxVatTin` and `notes` are blanked.
  - `engagements`, `documents`, `tasks`, `communications`, `invoices`: `[]` unless the role has the module permission in `MODULES`. Without `clientsAll`, records are kept only if `clientId` is in the visible set. Tasks also allow an empty `clientId`, and tasks additionally require `assignee == agent_name`. For roles that are not Agents, `agent_name` is `None`, so they see no tasks unless they have `clientsAll`.
  - `engagements[].fee` is blanked without `contractsManage`.
  - `activities`: only with `historyView`. Entries whose text contains "payment" or "invoice" are removed for roles without `billingManage`, which means Managers.
  - `users`: the full list for `userAdmin`, with `twoStep` (true when they have an authenticator app). Managers get `{id, name, status, department}` for non-portal users only, enough for assignment pickers.
  - `profileRequests`: waiting company detail changes from the portal (`{id, clientId, clientName, changes, previous, status, requestedBy, requestedAt, …}`), only for `clientsEdit`, within client scope.
  - Pictures: `clients[].logo`, `users[].photo` (also in Managers' reduced list), `portalAccounts[].photo`, and `staffPhotos` (`{account name: path}` for staff with a picture), each a versioned `/photos/...` path or `""`. The UI uses `staffPhotos` and `portalAccounts` (`photoByName` in `CrmContext`) for names without an ID: task assignees, service agents and activity `actor`s. `activities.actor` stores the account name; older entries without one keep initials only.
  - `portalAccounts`: portal (User) accounts whose company is in the visible client set, as `{id, initials, name, email, status, lastLogin, clientId}`, for every staff role. This feeds the client page's **Users** tab. The portal workspace never includes it. Deleted accounts are already excluded from `get_bootstrap()`.
  - `rolePermissions`: the full matrix, only for `userAdmin`.

**Caching.** In production with Redis, `get_bootstrap()` caches the unfiltered workspace for 30 s (`crm/cache.py`), up to 2 MiB. The key is a SHA-256 of `current_database()`, `current_schema()`, the postmaster start time, `pg_current_snapshot()` and the Asia/Phnom_Penh date.
- Any committed write changes the snapshot and therefore the key.
- Role filtering always runs after the cache, so one cache entry is safe to share across roles.

**Scoping in sub-routers.**
- **Chat** (`_chat_route`): `client_ids` is:
  - the portal user's single membership client;
  - `None` (everything) for `clientsAll`;
  - the visible-client set for `communicationsManage` (Agents).
  
  Any other role, which means Finance, gets 403. `chat.py` filters every thread read and write by `client_ids`.
- **Internal chat:** access is limited to the two participants of a thread. The check is in `chat._staff_thread_row`.
- **Campaign routes** receive a lazy `visible_clients()` callable. Audience and contact edits are limited to visible clients.
- **Generic modules:**
  - A record ID is looked up only inside the caller's snapshot. A record that exists but is out of scope returns **404, not 403**, so existence is not leaked.
  - Any `clientId` in a write payload must belong to a visible client, otherwise **404** `Client not found.`

### Routing order

`_route()` is evaluated top-down. The order matters. Public endpoints come before the session check. The chat, internal-chat and portal branches come before the `clientsView` gate, so portal users reach them and are refused everything after.

```mermaid
flowchart TD
  A[dispatch: JSON content-type + object body] --> B{public?<br/>GET / or /api/health<br/>POST auth/login, auth/accept, auth/two-step, auth/logout<br/>POST /api/telegram/app/session, /link<br/>POST /api/reservations<br/>PATCH /api/me/settings}
  B -- yes --> P[handle without session_user]
  B -- no --> C{session_user token}
  C -- none --> E401[401]
  C -- ok --> D[payload.actor = user.name]
  D --> F[GET /api/bootstrap]
  D --> S[/api/telegram/app/unlink<br/>/api/admin/sessions, /api/admin/telegram*, /api/admin/email/stalwart* -> userAdmin]
  D --> G[/api/chat* -> _chat_route]
  D --> H[/api/internal-chat* -> _staff_chat_route]
  D --> I[/api/portal/documents/id]
  D --> I2[/api/portal/service-requests*]
  D --> I4[/api/portal/company*]
  D --> I3[/api/portal/files*]
  D --> I5[/api/photos/*, /api/drive* -> _photo, _drive]
  D --> J{clientsView?}
  J -- no --> E403[403]
  J -- yes --> K[imports -> services -> history/reservations -> contacts/campaigns -> generic MODULES]
```

After authentication the router overwrites `payload["actor"]` with `user["name"]`. Any client-supplied `actor` is ignored, so activity attribution cannot be spoofed.

### Routing table

The "Who" column is the gate the code actually enforces. Data scoping always applies on top of it. "Snapshot" means the response is the caller's full `_access_snapshot`, the same shape as `GET /api/bootstrap`. The UI replaces its state wholesale from it.

**Public, session and workspace**

| Method and path | Purpose | Who | Success response |
| --- | --- | --- | --- |
| `GET /`, `GET /api/health` | Liveness. Runs `SELECT 1` (answered within about 2 s, see `healthy()`) and pings Redis. | Public | 200 `{status:"ok", service:"helot-crm", databaseMode, cacheStatus}`, or **503** `status:"unavailable"` if the DB check fails. `cacheStatus` is `disabled`, `ready` or `unavailable`. The Docker `HEALTHCHECK` uses this. |
| `POST /api/auth/login` | `{email, password}` | Public | 200 snapshot + `Set-Cookie`. 401 on failure, or with `twoStep` when a code is needed (see "Two-step sign-in"). |
| `POST /api/auth/accept` | `{token, password}` to accept an invitation | Public | 200 snapshot + `Set-Cookie`. 400 if invalid or expired. 401 with `twoStep` for staff, who then set up their app. |
| `POST /api/auth/two-step` | `{challenge, code}` to finish a sign-in, also in the Mini App | Public, with a challenge | 200 snapshot + `Set-Cookie`, plus `recoveryCodes` (ten after a set-up, else `null`). 400 for a wrong code, 429 with `minutes` after too many, 401 when the challenge is over. |
| `POST /api/auth/logout` | End the session | Public; cookie optional | 200 `{}` + clearing cookie |
| `POST /api/reservations` | Public consultation request. Name, email, phone number and company name are required. It creates a `Pending` client owned by the first active Administrator, a `reservations` row (with `language`: `en`, `km` or `zh-CN` from the form, otherwise empty; and an optional `telegramUsername`, saved without `@`, 400 when it is not a valid username), and a "Portal Reservation" follow-up communication. | Public, unthrottled | 201 `{reservation, telegramLink}`. `telegramLink` is a one-time `t.me/<bot>?start=<invite>` link for the booking's own new contact (`primary-<client id>`), or `''` when no bot token is set or the worker has not learned the bot's name yet. It never calls Telegram, and a Telegram problem never fails the booking. |
| `GET /api/public/receipts/{token}`, `GET /api/public/receipts/{token}/pdf` | A receipt opened from its share link: the receipt, its invoice and the company as JSON, or the receipt PDF. See "Share links". | Public: anyone with a working link | 200 `{receipt, invoice, company, expiresAt}` or the PDF. 404 with one message for an expired, stopped or malformed link, a POST, or a deleted client or invoice. Both send `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: no-referrer`. |
| `GET /api/public/files/{token}`, `GET /api/public/files/{token}/download` | A file from Files opened from its share link: `{file: {name, size, bytes, createdAt}, expiresAt}`, or the file as a download. | Public: anyone with a working link; anything else is 404 |
| `GET /api/public/invoices/{token}`, `GET /api/public/invoices/{token}/pdf` | An invoice opened from its share link, with today's payments and balance, as JSON or the invoice PDF. A receipt link answers 404 here, and the other way round. | Public: anyone with a working link | 200 `{invoice, company, expiresAt}` or the PDF. Otherwise as for receipts. |
| `PATCH /api/me/settings` | Own display name, phone, language, theme, profile fields, profile photo; email or password with `currentPassword` | Any active session, portal included. The session is checked inside `update_own_settings`. | 200 snapshot. 401 without a valid session. |
| `POST /api/telegram/app/session` | `{initData}` signed by Telegram for the Mini App. Verified with the bot token (`crm/telegram_app.py`). | Public | 200 snapshot + Mini App `Set-Cookie` for a linked account, or 200 `{linked: false, firstName}`. 401 with `twoStep` when a code is needed. 400 for invalid, expired or repeated-field launch data. |
| `POST /api/telegram/app/link` | `{initData, email, password}`. Checks the password, then links the Telegram account to that CRM account (one to one). | Public | 200 snapshot + Mini App `Set-Cookie`. 401 on a wrong password, or with `twoStep` when a code is needed (it links after that). |
| `GET /api/bootstrap` | Role-scoped workspace | Any signed-in user | 200 snapshot |
| `GET /api/me/two-step`, `POST /api/me/two-step/setup`, `…/confirm`, `…/recovery-codes`, `…/off` | The caller's two-step sign-in. `setup` takes `{currentPassword}`, or `{code}` when they already have an app, and returns `{challenge, account, key, uri, qr}`; `confirm` takes `{challenge, code}`; the others `{code}`. | Any signed-in user; `off` only for `User` | 200 `{required, enabled, since, recoveryCodesLeft}`, plus `recoveryCodes` when new ones were made. 400 or 429 for a refused code. |
| `POST /api/telegram/app/unlink` | Remove the caller's Telegram link and end the session (Mini App sign-out) | Any signed-in user | 200 `{}` + clearing cookie |
| `GET`, `PUT /api/me/telegram`, `POST /api/me/telegram/connect`, `POST /api/me/telegram/disconnect` | The caller's Telegram notifications: `{available, connected, enabled, telegramName, messages}`. `PUT {messages}` switches news of messages, in the CRM and on Telegram, and needs no connected chat. `PUT {enabled}` switches Telegram notifications; switching on sends a test message first (400 when Telegram refuses it). `connect` returns `{link, minutes}`, a one-time `t.me` link valid for 15 minutes. | Any signed-in user |

**Administrator settings** (checked before the `clientsView` gate)

| Method and path | Purpose | Who |
| --- | --- | --- |
| `GET`, `PUT /api/admin/sessions` | How many hours a sign-in lasts: `{staffHours, clientHours}`, each one of 1, 4, 8, 12, 24, 72, 168, 336 or 720. 400 for anything else. | `userAdmin` |
| `GET`, `PUT /api/admin/telegram`, `POST /api/admin/telegram/check`, `POST /api/admin/telegram/disconnect` | Save and verify the bot token with `getMe`, check it, or remove the saved token. `GET` includes the polling worker status. | `userAdmin` |
| `GET`, `PUT /api/admin/telegram/app`, `POST /api/admin/telegram/app/disconnect` | Mini App public address and linked-account count. `PUT {publicUrl}` accepts a public `https://` domain and calls `setChatMenuButton` for `<publicUrl>/tg`. `disconnect` restores the default menu button. | `userAdmin` |
| `GET`, `PUT /api/admin/email/stalwart`, `POST …/check`, `POST …/disconnect` | Stalwart mailbox username and sender address. `check` verifies TLS and the SMTP login without sending mail. | `userAdmin` |

**Clients, services, engagements, documents, tasks, communications, billing and users (generic module router).**

`MODULES` gives the read permission and `WRITE_MODULES` the write permission. All of these require `clientsView` first. PUT is accepted wherever PATCH is.

| Method and path | Purpose | Who |
| --- | --- | --- |
| `GET /api/clients`, `GET /api/clients/{id}` | List or read visible clients | `clientsView` |
| `POST /api/clients` | Register a client. `companyName`, `registrationNumber`, `contactPerson`, `phone` and `email` must be non-empty strings. Returns 201 snapshot. | `clientsEdit` |
| `PATCH /api/clients/{id}` | Edit a profile. `status` must be one of `Active`, `Pending`, `Inactive`. | `clientsEdit` |
| `GET /api/services` | Service catalog | `servicesManage`. Finance gets 403 here but receives `services` in the snapshot. |
| `POST /api/services`, `PATCH /api/services/{id}` | Add or edit service types (defaults, fee, required docs). Returns 201 or 200 snapshot. | `contractsManage` |
| `GET /api/engagements[/{id}]` | Service engagements | `servicesManage` |
| `POST /api/engagements`, `PATCH /api/engagements/{id}` | Assign a service and edit status or contract. `status` must be one of `Active`, `Pending`, `Completed`. | `contractsManage` |
| `PATCH /api/engagements/{id}/progress` | Update one milestone: `stageId` plus `status`, `dueDate`, `customerNote` | `servicesManage`, so **Agents included**. This branch returns before the write-permission check and the `clientId` check, but the engagement must still be in the caller's snapshot. |
| `GET /api/documents[/{id}]` | Document checklist | `confidentialDocs` |
| `POST /api/uploads` | Raw file body (up to 1 GiB) to disk; returns `{uploadId, fileName, fileSize, bytes}` for a later `uploadId` field | any session |
| `GET /api/documents/{id}/attachment` | The file as a streamed download | `confidentialDocs` |
| `POST /api/documents`, `PATCH /api/documents/{id}` | Create or update a checklist item and optional file. `status` must be one of `Received`, `Pending`, `Missing`. | `confidentialDocs` |
| `GET /api/tasks[/{id}]` | Tasks | `tasksManage` |
| `POST /api/tasks` | Create or assign a task | `tasksAssign` |
| `PATCH /api/tasks/{id}` | Edit a task. `status` must be one of `Not Started`, `In Progress`, `Review`, `Completed`. | `tasksAssign`, **or** a `tasksManage` holder editing only `status` and/or `notes` on a task they can see. The repository re-checks the assignee with `expected_assignee=user.name`. |
| `POST /api/tasks/{id}/remind` | Stamp `reminderSentAt`. Returns 400 if the task is `Completed`. | `tasksAssign` |
| `GET`, `POST /api/communications`, `GET`, `PATCH /api/communications/{id}` | Interaction log and follow-ups. `statusType` must be one of `completed`, `awaiting`, `followup`. Without `clientsAll`, `employee` is forced to the caller's name. | `communicationsManage` |
| `GET /api/invoices[/{id}]`, `POST /api/invoices` | Invoices. Create takes `{clientId, lines, vat, dueDate}`: lines are completed services `{engagementId, amount?}` or extra lines `{description, amount}`; `vat: true` adds 10%. 400 for a service of another client, not completed, already billed or listed twice, a past due date or a bad amount. | `billingManage` |
| `POST /api/clients/{id}/payments` | One payment across a company's open invoices `{invoiceIds (2+), paymentType, amount?, method, date}` (the Billing page's combined invoice). `record_client_payment` locks invoices, refuses drafts, settled or unknown invoices (400/404), and applies the money earliest due date first (undated last, then invoice number). Each invoice reached gets its own `payments` row (`Full` when settled, else `Partial`), with one shared `reference` and `batch_id`; issued invoices are never merged or rewritten. One activity entry: "recorded a $X full/partial payment across N invoices". | `billingManage`, client in scope |
| `POST /api/invoices/{id}/payments` | Record a payment `{paymentType, amount, method, date}`. `Full` settles the balance; `Partial` must be under it. Refused (400) for a draft, a paid invoice or a future date. | `billingManage`. PATCH on invoices returns 404 by design, because invoices change only through payments. |
| `POST /api/invoices/{id}/issue` | Issue an older per-task draft `{total, dueDate}`: it takes the next `INV-YYYY-###` number, status `Unpaid`. 400 for an amount that is not positive, a past due date, or an invoice already issued. | `billingManage` |
| `POST /api/invoices/{id}/delete` | Discard a draft (marks it deleted). Issued invoices return 400. | `billingManage` |
| `GET /api/invoices/{id}/document`, `GET /api/invoices/{id}/receipts/{paymentId}` | The invoice or one of its receipts as a PDF attachment (`INV-….pdf`, `RCT-….pdf`). 404 for a draft, a deleted invoice or client, or a payment of another invoice. | `billingManage`, for clients the user can see (`_visible_clients`); 404 otherwise |
| `POST /api/invoices/documents/pdf` | One PDF of `{documents: [{invoiceId, paymentId?}], signature?}`, 1–30 of them in the order sent; a `paymentId` prints that receipt. Named after the document, or `helot-billing-<date>.pdf` for several, with `-signed` when signed. 400 for a wrong list or signature, 404 when any is missing or outside the user's clients. | `billingManage` |
| `GET /api/me/signature`, `POST /api/me/signature/remove` | The signed-in account's kept signature, `{signature: {image, title}}` or `{signature: null}`; remove deletes it. | Any staff account; 403 for portal accounts |
| `GET`, `POST /api/invoices/{id}/receipts/{paymentId}/link`, `POST …/link/stop`; the same under `/api/invoices/{id}/document/link` | The receipt's or the invoice's share link. GET returns `{link}` or `{link: null}`; POST returns the working link or makes one with the configured lifetime (default 30 days); stop turns it off and returns `{link: null}`. `link` is `{token, createdAt, expiresAt, createdBy}`. | Same as the PDFs |
| `GET /api/users[/{id}]` | Members; one member also has `details` (display name, phone, language, theme, job title, organization, contact email, address) | `userAdmin` |
| `POST /api/users` | Invite a member. Returns 201 `{user, token}`. Role `User` needs `customerClientId`. | `userAdmin` |
| `PATCH /api/users/{id}` | Name, sign-in email, `newPassword`, `profilePhoto`, the `details` fields, role, department, status, assigned clients. See "Editing an account" under invitations. Several rules apply: an administrator cannot demote or deactivate themselves; `Invited` cannot become `Active`; nobody can switch roles to or from `User`; a portal user's company cannot change. | `userAdmin` |
| `POST /api/users/{id}/invitation` | Renew the invitation and return `{token}` | `userAdmin` |
| `POST /api/users/{id}/two-step/reset` | Turn off someone's two-step sign-in and sign them out. 400 for the caller's own account, 404 when they have none. | `userAdmin` |

**Portal**

| Method and path | Purpose | Who |
| --- | --- | --- |
| `GET /api/portal/files` | Every file the company's portal users sent: checklist uploads that are still the customer's file, and attachments they sent in Messages. Each has `kind` (`document` / `message`), `fileName`, `fileSize`, `title` and `serviceName` (checklist item), `status`, `uploadedBy`, `uploadedAt`. | Portal user | 200 `{files}`, newest first |
| `GET /api/portal/files/{document\|message}/{id}` | Download one of those files | Portal user | 200 `{fileName, fileData}`. 404 for anything not in the company's list. |
| `POST /api/portal/service-requests` | `{serviceId, note}`: ask for a catalog service. One waiting request per service, at most 10 waiting per company, note up to 2,000 characters. | Portal user | 201 snapshot |
| `PATCH /api/portal/company` | The company details the customer wants, any of the 9 fields in `company`. Contact fields (`contactPerson`, `phone`, `email`, `companyEmail`, `address`) are saved at once. Legal fields (`companyName`, `registrationNumber`, `taxVatTin`, `businessType`) that differ from the record become the company's one waiting request; a legal field left out keeps its waiting value, and sending the record's values withdraws the request. Company name, registration number, contact person, phone and contact email stay required, and emails must be valid. | Portal user | 200 snapshot. 400 for an empty required field, a bad email or a value that is too long. |
| `POST /api/portal/company/cancel-request` | Withdraw the waiting request | Portal user | 200 snapshot. 404 when nothing is waiting. |
| `POST /api/portal/service-requests/{id}/cancel` | Cancel one of the company's waiting requests | Portal user | 200 snapshot. 404 for another company's request, 400 once answered. |
| `POST /api/portal/documents/{id}` | Upload or replace the file for one of the company's checklist items, with `fileName` and base64 `fileData` up to 10 MB. Returns 200 portal snapshot. | `portalAccess` only (others get 403). The ID must appear in the caller's portal snapshot, otherwise 404. Only POST is routed. |

`repository.submit_customer_document` holds `lock_writes("documents")`. It updates the row only `WHERE status <> 'Received'`, so a concurrent staff verification cannot be overwritten. If the item is already received the request returns 400. A successful upload:
- sets `status = 'Pending'` and `received_date = '—'`;
- stores the file in `document_files`;
- upserts `document_submissions`, which feeds `clientSubmitted` and `submitted` in snapshots;
- updates `clients.last_activity`.

Staff marking the item `Received` or `Missing`, or attaching their own file, deletes the submission row.

**Client chat** (`_chat_route`; scoping is described in "Client scoping")

| Method and path | Purpose | Extra gate |
| --- | --- | --- |
| `GET /api/chat` | `{threads}` with each thread's `draft` snippet for the caller | |
| `POST /api/chat` | `{clientId}` returns the client's latest open conversation, or starts one when none is open. `{clientId, new: true, subject?}` (New chat) starts a new conversation, unless an open one with the same topic has no messages yet. `subject` is up to 120 characters on one line. Returns `{thread}` with `subject`, `createdAt`, `archivedAt` and `endedBy`. | |
| `GET /api/chat/{id}?before=` | Thread detail, paged messages and the caller's `draft` | |
| `PATCH /api/chat/{id}` | End (`{archived: true}`) or reopen (`{archived: false}`) a conversation. Ending stores the time and `ended_by`. | `communicationsManage`, so portal users get 404 |
| `POST /api/chat/{id}/messages` | Send `body`, optional `replyToId`, `fileName` and `fileData`, and `requestId`. Returns 200 `{message}`. | An ended thread rejects new messages with 400 ("This conversation has ended. Start a new conversation to continue."). |
| `PUT /api/chat/{id}/draft` | Autosave the caller's draft `{body, replyToId}`. An empty body with no reply deletes it. | |
| `GET /api/chat/{id}/messages/{messageId}/attachment` | `{fileName, fileData}` | |

**Internal chat** (`_staff_chat_route`; staff with `internalChat`, or portal users with a company membership; participants only). Two groups share it and never mix: staff with staff, and portal users with colleagues of the same company. Staff and customers talk only in the company chat.

| Method and path | Purpose |
| --- | --- |
| `GET /api/internal-chat` | `{threads, members}`. For staff, `members` lists active staff in `STAFF_ROLES`; for a portal user, the active portal users of the same company. |
| `POST /api/internal-chat` | Open a one-to-one thread with `{recipientId}`, who must be in the caller's group (404 otherwise). Without `new` it returns the pair's latest open thread or starts one; `{new: true, subject?}` starts a new one as for client chat. The pair is stored sorted. `canSend` turns false when the peer is deactivated or leaves the company. |
| `PATCH /api/internal-chat/{id}` | End or reopen `{archived: bool}`. Either staff participant may; portal colleague chats get 404. |
| `GET /api/internal-chat/{id}?before=` | Thread detail and the caller's draft |
| `POST /api/internal-chat/{id}/messages`, `PUT /api/internal-chat/{id}/draft`, `GET /api/internal-chat/{id}/messages/{messageId}/attachment` | Same semantics as client chat |

Two chat invariants matter for clients:
- **Idempotent send.** The message ID is `MSG-` + SHA-256 of `thread:user:requestId`. A retry with the same `requestId` returns the stored message, even on an archived thread, instead of inserting a duplicate.
- **Drafts.** A draft is private to `(user_id, thread_id)`, and sending a message deletes the sender's draft. `replyToId` must match `MSG-[0-9a-f]{64}` and belong to the same thread.

**Imports, history, reservations, contacts and campaigns** (all require `clientsView` first)

| Method and path | Purpose | Who |
| --- | --- | --- |
| `POST /api/{clients\|engagements\|documents\|tasks\|communications}/{id}/delete` | Soft-delete the record (`deletion.delete_record`). Returns the snapshot. Invoices answer 400. | `recordsDelete`, record visible |
| `POST /api/users/{id}/delete` | Soft-delete and deactivate an account. Not your own (400). | `userAdmin` |
| `POST /api/{contacts\|campaigns}/{id}/delete` | Soft-delete a contact (client in scope) or campaign. Primary contacts are client fields and answer 404. | `contactsManage`/`campaignsManage` and `recordsDelete` |
| `POST /api/chat/{id}/messages/{messageId}/delete`, `POST /api/internal-chat/{id}/messages/{messageId}/delete` | The author soft-deletes their own message. Others get 404. | thread participant |
| `POST /api/portal/files/{document\|message}/{id}/delete` | Withdraw an unreviewed checklist upload (archived), or delete your own message file. Returns `{files}`. | `portalAccess` |
| `POST /api/portal/service-requests/{id}/delete` | Hide a request; a pending one is cancelled first. | `portalAccess` |
| `GET /api/photos/{users\|clients}/{id}?v=` | A profile picture or company logo (WebP) as a download with `Cache-Control: private, max-age=86400`; `v` is the picture's version and only busts caches. Staff pictures: anyone signed in. A portal account's picture or a logo: staff who can open that company, or that company's portal users. 404 otherwise or when there is no picture. | Signed in |
| `POST /api/clients/{id}/logo` | `{logo}`: base64 JPG/PNG/WebP up to 5 MB, or `""` to remove. Recorded in the activity log. | `clientsEdit`, client in scope |
| `POST /api/portal/company/logo` | `{logo}`, as above, for the portal user's own company (no review). | Portal user |
| `GET /api/drive?place=` / `?folder=` | **Files.** One place (`mine`, `shared`, `team`, `role:<Role>`, an Administrator's `user:<id>` for a deleted account, `clients`, a client folder `client:<id>`, `sent:<id>` for what that client sent, or `billing` and `billing:<id>` for exported and shared invoices and receipts, all or one client's) or one folder: `{places, place, folderId, path, items, canEdit, canShare, sharedWith}`. Items carry `kind`, `name`, `size`, `bytes`, `createdAt`, `updatedAt`, `addedBy`, `canEdit`, `canManage`, `canShare`, `itemCount` (folders), `sharedBy`/`sharedAt` (Shared with me) and, for staff only, `sharedWith` and `clientFolder`. Entries that open another place carry `place` (`client` and `code` for a company, `sent` and `translate` for Sent by the client); sent files carry `source` (`document`/`message`), `title`, `serviceName` and `download`; invoices and receipts carry `download` and `billing` (`kind`, `number`, `invoiceId`, `paymentId`, client, `amount`, `balance`, `isOverdue`, `signature` with `changed`, `link`). Path crumbs with `plain` are names shown as written. In a client folder `sharedWith` starts with the company (view, `inherited`). 404 when the viewer cannot see it. | Staff; portal users see `shared`: their company's folder, then items shared with the company |
| `GET`/`POST /api/drive/items/{id}/link`, `POST /api/drive/items/{id}/link/stop` | A file's share link `{link: {token, createdAt, expiresAt, createdBy} \| null}`: read, make (or get the working one), stop. A folder is 400; link sharing turned off is 403. | Staff who may share the file (403 when they only see it, 404 when hidden) |
| `POST /api/drive/folders`, `POST /api/drive/files` | New folder `{name, parentId \| place}`, or attach an upload `{uploadId, parentId \| place}` (`files.claim`). Needs edit access there (403 view only, 404 hidden); names up to 255 characters without slashes; folders nest 20 levels. | Staff |
| `PATCH /api/drive/items/{id}` `{name}`, `POST /api/drive/items/{id}/delete` | Rename, or mark deleted (everything inside a deleted folder is hidden with it; the disk file stays). The person who added it, the owner of the My files it is in, or an Administrator in team folders. | Staff |
| `GET /api/drive/items/{id}/download` | The file as a download. | Anyone who can see it, including the company's portal users for client shares and their company's folder |
| `GET /api/drive/billing/{id}/download`, `POST /api/drive/billing/{id}/delete` | An invoice or receipt in Files: its PDF from the record as it is now, signed when it was signed; or taking it out, which drops the signature and stops its link. | `billingManage` (else 403) and a client the user can see (else 404) |
| `GET /api/drive/sent/{clientId}/{document\|message}/{id}` | A file the client sent (`repository.get_customer_file`), for **Sent by the client**. | Staff who work with the client: `document` needs `confidentialDocs`, `message` needs `communicationsManage`; otherwise 404 (portal 403) |
| `GET`/`PUT /api/drive/items/{id}/shares`, `GET /api/drive/share-targets` | Who it is shared with (`shares`, plus `inherited` from folders above), replaced with `{shares: [{type: user\|role\|staff\|client, id, access: view\|edit}]}` (up to 100; client companies view only and must be in the sharer's scope; staff roles only). Removed or changed shares are marked (`removed_at`), and client shares are recorded on the client's activity. Items in a client folder take no client companies (400); their `inherited` list starts with the folder's company. Targets: active staff (not yourself), the four staff roles, and the clients you can see. | The owner (My files), the person who added it or an Administrator (team and client folders) |
| `POST /api/imports/{clients\|contacts\|engagements\|tasks}` | Spreadsheet import (`crm/imports.py`). `{rows: [{row, values}], commit, options}`: 1–2,000 rows, where `row` is the sheet's row number and `values` maps field keys (`FIELDS`) to text; unknown keys are ignored. `commit: false` checks every row and writes nothing. `commit: true` checks again under table locks and adds the ready rows in one transaction (all or none). Returns `{rows: [{row, label, status: ready\|duplicate\|error, message, params}], counts, imported}`; `message` is an English template with `{0}` placeholders, and a `{"t": …}` param is a label and a `{"date": …}` param a date, both shown in the reader's language. A row is `duplicate` when it matches a record that is not deleted (clients: client ID, registration number or company name; contacts: contact ID or email, else the same name at the same client; services: service ID, or the same client and service starting the same day or both open; tasks: task ID, or the same client, title and due date) or an earlier row; duplicates never change anything. Options: clients `startService` (default true: the first service and its document checklist, as Register New Client does); services `generateChecklist` (default true, open services only) and `billCompleted` (default false, so completed services stay out of Ready to bill). | `clientsEdit` / `contactsManage` / `contractsManage` / `tasksAssign`; client references limited to clients in scope |
| `POST /api/exports/pdf` | A table chosen in the export window, printed as a PDF (`crm/export_documents.py`). `{kind, language, title, subtitle, sections: [{title, columns: [{header, type, wrap}], rows: [[text]]}]}`: `kind` is `clients`, `contacts`, `engagements`, `tasks`, `billing` or `reservations` and names the file `helot-<clients\|contacts\|services\|tasks\|billing\|consultations>-<date>.pdf`; 1–2 sections, 1–20 columns each, at most 1,000 rows in all (else 400 with what to do instead), cells cut at 1,000 characters; `type` is `text`, `date`, `number` or `money` (right-aligned), and `wrap: false` keeps a column on one line. Text is printed as sent, already in the reader's language. Anything else is 400. | `reportsExport` (else 403); the browser sends only rows the viewer can see |
| `GET /api/history?before=` | Activity log, 100 per page, newest first, with `nextBefore` (a `created_seq` value). Payment and invoice entries are excluded without `billingManage`. | `historyView` |
| `GET /api/reservations` | Consultation requests | `reservationsManage` |
| `PATCH /api/reservations/{id}` | `status` (`New`, `Contacted`, `Scheduled`, `Converted`, `Closed`), `appointmentDate`, `notes`. Returns `{reservation}`. `Converted` is terminal and activates the client. | `reservationsManage` |
| `GET /api/reservations/{id}/messages` | `{options: {channels: {Email: {ready, recipient, sender, reason, settings}, Telegram: {ready, linked, recipient, reason, settings}}, canInvite, messages}}`. Email goes to the booking's address; Telegram to the active subscriber linked to the booking's contact. `settings` is true when the fix is in Settings (mailbox server or bot token). `canInvite`: a bot is set and the person is not linked. `messages`: the last 50 updates sent, newest first, as `{id, channel, status, recipient, subject, message, error, sentBy, createdAt}`. No chat ID, token or mail password is returned. | `reservationsManage` |
| `POST /api/reservations/{id}/messages` | `{requestId, channel: Email\|Telegram, subject, message}`, with the same checks as contact messages (`contact_messages.validate`). Claims a `Sending` row, commits, then delivers (`contact_messages.deliver`). Returns `{message}` with status `Sent`, `Failed` (definitely refused, with a reason) or `Unknown` (may have gone out). A repeated `requestId` returns the first result and never sends again; reusing it for different content is a 400. A sent update records "sent a consultation update by email" or "… by Telegram". | `reservationsManage` |
| `GET /api/reservations/{id}/messages/{requestId}` | The caller's own send with that request ID, `{message}`, or 404 when it was never recorded | `reservationsManage` |
| `POST /api/reservations/{id}/telegram-link` | `{invite: {link, botUsername, contactName}}`: the one-time Start link for the booking's contact (`telegram_bot.invite_link`, so client scope applies) | `reservationsManage` |
| `GET /api/contacts` | Contact directory for visible clients. Notes are included only with `contactsManage`. | `clientsView` |
| `POST /api/contacts` (201), `PATCH`/`PUT /api/contacts/{id}` | Maintain contacts | `contactsManage` |
| `GET /api/campaigns[/{id}]` | List or detail | `campaignsManage` |
| `POST /api/campaigns` (201), `PATCH`/`PUT /api/campaigns/{id}` | Create, edit a draft, or apply an `action` (`archive`, `restore` and `complete` skip client scoping) | `campaignsManage` |
| `PATCH`/`PUT /api/campaigns/{id}/recipients/{contactId}` | Record a recipient outcome (`Pending`, `Sent`, `Skipped`) | `campaignsManage` |
| `POST /api/profile-requests/{id}/approve`, `POST /api/profile-requests/{id}/decline` | `{response?}`: apply a waiting company detail change to the client record (through `repository.apply_client_update`, so a new company name also renames the company on its records and staff assignments), or decline it with an optional reply. Answered requests return 400. | `clientsEdit`, client in scope |
| `POST /api/service-requests/{id}/decline` | `{response}`: decline a waiting portal request with an optional reply. To approve, assign the service with `POST /api/engagements` and `requestId` (plus optional `requestResponse`); the engagement and the approval are saved in one transaction. | `contractsManage`, client in scope |
| `POST /api/campaigns/{id}/send` | Deliver an In Progress campaign: Telegram to pending recipients who started the bot, Email to each pending recipient through Stalwart SMTP. Returns `{result: {campaign, sent, unavailable, failed}}`. Other channels return 400. | `campaignsManage` |
| `GET /api/telegram/subscribers`, `POST /api/telegram/sync`, `PUT /api/telegram/subscribers/{chatId}`, `POST /api/telegram/invites` | People who pressed /start, applying waiting /start messages now, linking a subscriber to a contact, and one-time `t.me` invite links | `campaignsManage` or `contactsManage` |

Any path or method combination not listed returns **404** `Record or page not found.` (or `Conversation or page not found.` under the chat prefixes).

### Error handling and status codes

All error bodies are `{"error": "<human-readable message>"}`. Messages are written for display in the UI.

| Status | Source |
| --- | --- |
| 200 / 201 | Success. 201 is used for creates: generic `POST` without an ID, `POST /api/services`, `POST /api/users`, `POST /api/reservations`, contacts and campaigns. Chat sends and opens return 200. |
| 400 | Any `ValueError` raised anywhere in routing or the repository returns its message. This covers validation, bad JSON, bad cursors and business rules such as "already received". `TypeError` and `AttributeError`, typically from a wrong JSON type such as a number where a string is expected, return the generic `Invalid request fields.`, and so do `VALUE_ERRORS` (`psycopg.DataError`): a value no column can hold, such as a NUL character. A non-object body returns 400 too. |
| 401 | No valid session, or a failed login. |
| 403 | Signed in but the role lacks the permission. The messages are `...does not have access to this area.` for reads and `...does not allow that change.` for writes. |
| 404 | Unknown route, a record missing **or outside the caller's scope**, a `clientId` outside scope, or a missing attachment. |
| 409 | `INTEGRITY_ERRORS` (`psycopg.IntegrityError`): `This conflicts with an existing record. Refresh and try again.` |
| 413 | Body over 14 MiB. Raised by the adapter, not `dispatch`. |
| 415 | A request that is not GET or HEAD and lacks the `application/json` content type. |
| 500 | Any other exception (for example a `KeyError` from a missing required key). It is logged with `LOGGER.exception("CRM request failed")` and returns a generic message. No stack trace reaches the client. |
| 503 | Health check only, when the database is unreachable. |

Each repository function runs in one transaction (`get_connection()`). A raised error rolls back the whole change, including its activity row. Writes that depend on a prior read take `lock_writes(table)`: `LOCK TABLE ... IN SHARE ROW EXCLUSIVE MODE`.

### Security headers

- `response()` adds `Cache-Control: no-store` to every `dispatch` response, so authenticated JSON is never cached by browsers or proxies. The Flask 413 handler bypasses `response()` and does not set this header.
- The bundled nginx template sends `Content-Security-Policy: frame-ancestors 'self' https://web.telegram.org` for UI pages, so only the CRM and Telegram Web (which frames Mini Apps) can embed them. Otherwise the API and nginx set **no** `X-Frame-Options`, `Strict-Transport-Security`, `X-Content-Type-Options` or `Referrer-Policy`. Add these at the edge proxy if they are needed.
- Stored files are served as raw bodies, but always as downloads: `application/octet-stream`, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`. The browser never renders uploaded content from the API origin. Inline image previews fetch the bytes and build a blob only after checking the image magic bytes.
- `POST /api/uploads` requires the custom `X-File-Name` header and `application/octet-stream`, so a cross-site page cannot send it without a CORS preflight, which the API never grants.
- Flask is not wrapped in `ProxyFix`, so `X-Forwarded-Proto` from nginx is ignored and `request.is_secure` is false behind the proxy. With HTTPS at the edge, set `HELOT_SECURE_COOKIE=1`, or the cookie will not carry `Secure`.

### Audit and activity recording

**Staff activity feed (`activities` table).**
- `repository._record_activity(conn, actor, action_text, target, client_id="")` inserts:
  - `id = ACT-<uuid4>`;
  - initials and avatar colours derived from the actor;
  - `text = "<actor first name> <action>"`;
  - `target`, `client_id`, and `time` as a date only (`%d %b %Y`, Asia/Phnom_Penh).
- `created_seq` (identity or autoincrement) orders the feed and is the history cursor.
- The insert runs in the same transaction as the change it describes.
- Recorded actions:
  - client created or updated;
  - service type added or updated;
  - service assigned, engagement updated, milestone updated;
  - document uploaded, added, or verified (only on status `Received`), and portal document uploads;
  - task assigned, and task completed (only on status `Completed`);
  - interaction logged;
  - invoice issued, payment recorded;
  - invitation created;
  - reservation updated;
  - an update sent to the person who booked a consultation ("sent a consultation update by email" or "… by Telegram"), only once it was sent;
  - chat thread archived or reopened;
  - a public reservation, recorded as "added a new client".
- Surfaced through `snapshot.activities` (latest 12, `historyView` only) and `GET /api/history`.

**Campaign events.** These go to a separate `campaign_events(campaign_id, action, actor, detail, created_at)` table through `campaigns._event`: created, draft updated, state transitions, and recipient outcomes. They appear in campaign detail, not in the activity feed.

**Limits of the audit trail** (current behaviour, relevant when using it as evidence):
- Attribution is by **name string**, not user ID. The router injects `user.name` as `actor` into every write, and the repository requires it.
- Public reservations are attributed to the submitter's free-text name.
- These events are not recorded:
  - logins, logouts and failed logins;
  - session revocations;
  - own settings, email or password changes;
  - `PATCH /api/users/{id}` (role or status changes) and invitation renewals;
  - task reminders;
  - chat messages and drafts. The messages themselves are stored with timestamps in the chat tables.
- The activity text is built with fixed wording. The Manager billing filter matches the words "payment" and "invoice" in that text, so new billing actions must keep one of those words to stay hidden from non-billing roles.

### Non-obvious rules and known gaps

- **Client delivery.** `crm/client_delivery.py` publishes a single report for a completed client task under a row lock. The dedicated task report route requires `tasksManage`, a visible assigned task, and either a unique matching assignee or `tasksAssign`. Reports snapshot results explicitly authored for the client; they never copy internal task notes. `task_reports` stores optional attachments using the existing uploader-owned file system. Client report, invoice and receipt routes are company-scoped and occur before the general staff gate. Issued invoice reads exclude drafts and deleted records. Receipts have stable numbers derived from payment IDs. Invoice and receipt downloads are PDFs (see "Invoice and receipt PDFs" below); the portal routes are `GET /api/portal/invoices/{id}/document`, `GET /api/portal/invoices/{id}/receipts/{paymentId}` and that receipt's `/link` and `/link/stop`, matched before the other portal invoice routes. Portal Pay is guarded by `HELOT_PREVIEW_PAYMENTS=1` and an explicit confirmation. It calls the shared `record_payment` function with a client-selected Full or Partial type, a validated partial amount, and the server-selected Preview payment method; company ownership is checked inside the invoice write lock. `payments.is_preview` persists the simulation marker. Partial requests require `requestId`; `(recorded_by, portal_request_id)` has a partial unique index, and retries return the current invoice state without duplicating the record. Reusing an ID for another invoice/type/partial amount is refused. Legacy Full requests remain compatible; settled-invoice retries add no further payment.

- **Imports only add.** `/api/imports/*` never updates or deletes existing records; to change one, edit it in Helot. Invoices, payments and reservations can be exported but not imported.
- **Cost of writes.** Most writes return a full `_access_snapshot`, and every generic-module request, GETs included, recomputes that snapshot to resolve visibility. Request cost grows with the size of the whole workspace. The 30 s Redis cache helps only in production and only between writes.
- **Portal users and staff endpoints.** Portal users can call only bootstrap, `me/settings`, chat, `portal/documents`, `portal/files`, `portal/service-requests`, `portal/company`, `portal/reports`, `portal/invoices`, `calendar/tax-deadlines`, logout and the public endpoints. Every other path returns 403 at the `clientsView` gate or a dedicated staff permission check. Portal report and invoice routes use the authenticated user's membership and never accept a company ID from the request body.
- **Finance Employee** has `clientsView` but neither `clientsAll` nor Agent name-matching. It sees only clients listed in its `assigned_clients`, and invoices for those clients. It has no client chat (403), but it does have internal chat.
- **HEAD requests** are not handled as GET in `_route`. Under Flask they fall through to 401 or 404. Under the stdlib server they get 501.
- **Stdlib adapter edge cases.** It trusts `Content-Length`. A non-integer value raises inside the handler before `dispatch`, and the client gets no JSON response. The stdlib adapter is a fallback for environments without Flask, not a production path.
- **Local API port.** The direct Python server defaults to port 5000. Vite defaults to the Docker API on port 5001.

## Data model and persistence

All persistence goes through a small hand-written data layer in `core-system/crm/`. There is no ORM and no migration framework. Each function opens its own transaction, runs plain SQL with `?` placeholders, and converts rows into the camelCase dicts the API returns.

| Module | Responsibility |
| --- | --- |
| `crm/config.py` | Reads the environment to choose the database once, at import time (`DATABASE`). |
| `crm/database.py` | Connections, placeholder conversion, `lock_writes`, `healthy()`, `init_db()`. |
| `crm/repository.py` | Clients, services, engagements, documents, tasks, communications, invoices and payments, users, sessions, invitations, settings, reservations, activity, the staff bootstrap, and the portal workspace. |
| `crm/chat.py` | Client conversations (portal and staff) and private staff-to-staff conversations, including replies, drafts and attachments. |
| `crm/campaigns.py` | Client contacts and manually tracked outreach campaigns. |
| `crm/cache.py` | Optional Redis cache for the staff bootstrap payload. |
| `crm/telegram.py` | Bot token storage and verification, and Bot API calls (`call`, `send_message`). The token never leaves the module. |
| `crm/telegram_bot.py` | `getUpdates` long polling, /start and /stop, subscriber linking, invites and the per-campaign send lock. |
| `crm/telegram_app.py` | Telegram Mini App: `initData` verification, account links, sign-in and the menu-button setting. |
| `crm/two_step.py` | Two-step sign-in: codes, their key file, challenges, recovery codes, Settings and reset. |
| `crm/telegram_alerts.py` | Telegram notifications: who hears about an update, the queue, the texts in three languages, the connection and on/off switch, and sending (run by the bot worker). |
| `crm/stalwart_settings.py` | Stalwart mailbox settings, the SMTP login check, and SMTP delivery for Email campaigns. |
| `crm/secret_files.py` | Owner-only secret files written atomically (the saved Telegram token, the two-step sign-in key). |
| `crm/provider_http.py` | `NoRedirects` handler for outbound HTTPS calls. |
| `crm/tax_calendar.py` | Imports the public GDT tax-deadline schedule. |
| `crm/profile_requests.py` | Company details from the portal: `submit` (contact fields saved, legal fields queued), `cancel`, `decide` (approve or decline in one transaction), `list_pending` for staff and `latest` for the portal. |
| `crm/service_requests.py` | Portal service requests: submit, cancel, decline, and `approve` (called by `create_engagement` when the payload has `requestId`). |
| `crm/access.py` | Role names, permission sets, and `migrate_roles()`, which runs on every `init_db`. |

### PostgreSQL configuration and transactions

`crm/config.py` reads `HELOT_DATABASE_URL`. With an empty DSN, psycopg connects using `PGHOST`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`.

`get_connection(*, snapshot=False)` opens one psycopg connection with a five-second connect timeout and dictionary rows. The context manager commits on normal exit, rolls back on exceptions, and closes the connection. Snapshot reads use `REPEATABLE READ READ ONLY` for staff and portal workspaces, chat, attachments, and campaigns.

`PostgresConnection.execute()` translates repository `?` placeholders into `%s`. Pass literal question marks and percent signs as parameters when practical. Statements with no parameters pass through unchanged, including the schema script. Insertion-ordered lists sort by `created_seq`. Single-record updates can use `FOR NO KEY UPDATE` to coordinate concurrent writes.

### Schema application and evolution (`init_db`)

`init_db()` runs at API import and when the administrator command initializes the database. It acquires `pg_advisory_xact_lock(410921507322)`, executes `database/schema/postgresql.sql`, and updates legacy role names. The PostgreSQL image also runs the schema on first initialization of an empty volume. The preview seed is a separate, explicit import.

**Schema changes for existing databases.** The schema runs on every startup. Idempotent table and index creation reaches existing databases automatically. A new column on an existing table needs an explicit upgrade, such as the `ADD COLUMN IF NOT EXISTS telegram_username` statement for campaign contacts. The schema uses side tables keyed by the parent’s primary key when the record has an independent lifecycle. Examples:

- `document_submissions`
- `chat_message_replies` and `staff_chat_message_replies`
- `chat_drafts` and `staff_chat_drafts`
- `reservation_updates`
- `engagement_stages`
- `engagement_service_checklists`
- `user_settings`, `user_profile_details`, `user_profile_photos`, `client_logos`
- `portal_memberships`

`migrate_roles()` rewrites the legacy role names Service Employee to Agent and Customer to User. PostgreSQL stores attachments as `BYTEA` and uses identity columns for record ordering.

**Column-order invariant.** Several inserts are positional, with no column list: `INSERT INTO clients VALUES (23 values)`, and likewise `engagements` from `create_client` (13 of 15 columns; `created_seq` and `owners` take their defaults), `documents` (12), `tasks` (14), `communications` (19), `invoices` (12), `payments` (6), `users` (10) and `sessions` (3). They work on Postgres only because `created_seq` is the trailing column and gets its default. Preserve column order for these inserts or update them to name the columns before changing the schema. New columns are added at the end with `ALTER TABLE … ADD COLUMN IF NOT EXISTS … DEFAULT`, so positional inserts keep working. `create_engagement` names its columns.

### Concurrency guards

`lock_writes(connection, table)` serializes read-then-write sequences:

- **PostgreSQL:** `LOCK TABLE <table> IN SHARE ROW EXCLUSIVE MODE`. This mode conflicts with itself and with INSERT/UPDATE/DELETE, so it blocks other writers to that table. Plain reads are not blocked.

The table name works as a named mutex for a domain:

| Lock | Callers | What it protects |
| --- | --- | --- |
| `users` | `create_invitation`, `renew_invitation`, `accept_invitation`, `update_own_settings`, `update_user`, `scripts/create_admin.py` | Unique emails, unique staff names, invitation state |
| `clients` | `create_client` (standalone), `create_reservation`, `update_reservation` | Sequential `CL-###` IDs. A reservation creates a client and a communication atomically: `create_client(..., connection)` skips its own lock because the caller already holds it. |
| `invoices` | `create_invoice`, `_invoice_lines`, `_unbilled_services`, `_stamp_completion`, `issue_invoice`, `record_payment` | Sequential `INV-YYYY-###` IDs; line items from completed services, billed once per completion; optional 10% VAT; Full and Partial payments |
| `service_types` | `save_service_type` | Unique names across built-in and custom types |
| `documents` | `submit_customer_document` | A portal upload cannot overwrite a concurrent staff verification. |
| `tasks`, `engagements` | `update_task`, `_lock_engagement` | Read-modify-write of a single row |
| `chat_threads`, `staff_chat_threads` | `send_message`, `update_archive`, `send_staff_message` | An archive and a send on the same thread cannot interleave. |
| `client_contacts`, `campaigns` | `save_contact`, `save_campaign` | Audience and state transitions |

Other guards:

- **Idempotent message send.** The message ID is `MSG-` + `sha256("{thread_id}:{user_id}:{requestId}")`. `requestId` is supplied by the client and must match `[a-zA-Z0-9-]{16,64}`. A retry returns the stored message. The duplicate check runs before the "ended" and "peer unavailable" checks, so a retry still succeeds after the thread is ended.
- **Several conversations per client or pair.** Since 2026-12-20 a client or a pair of colleagues can have several threads, because ended conversations stay and New chat starts another. The former `UNIQUE (client_id)` and `UNIQUE (first_user_id, second_user_id)` constraints are dropped (`DROP CONSTRAINT IF EXISTS`); indexes on (`client_id`, `created_at`) and (`first_user_id`, `second_user_id`, `created_at`) serve the lookups.
  - `open_thread` and `open_staff_thread` take `lock_writes` on their thread table, then reuse the latest open thread (plain open) or an open thread with the same subject and no messages (New chat) before inserting, so double clicks and concurrent requests start one thread.
  - Staff threads sort the two user IDs into `(first_user_id, second_user_id)` with `CHECK (first_user_id <> second_user_id)`.
  - Earlier preview images used `ON CONFLICT (client_id)` and cannot start conversations on a database that has this change.
- **Compare-and-swap updates:**
  - `authenticate_user` updates `last_login` and the upgraded password hash only `WHERE password_hash = <value read> AND email = ... AND status = 'Active'`, and fails if no row changed.
  - `submit_customer_document` updates only `WHERE status <> 'Received'`.
  - `update_task(expected_assignee=...)` rejects the update if the task was reassigned.
- **Money in integer cents.** `cents()` validates the amount (positive, at most 2 decimal places, up to 100,000,000). `record_payment` compares `round(balance*100)` and rejects overpayment. Invoice amounts are `NUMERIC(12,2)` but pass through Python floats at the edges.

### Conventions that apply across tables

- **Deletion is soft.** Nothing is removed by a delete action. `crm/deletion.py` sets `deleted_at` (UTC ISO time) and `deleted_by` (actor name) on `clients`, `engagements`, `documents`, `tasks`, `communications`, `client_contacts`, `campaigns`, `users`, `service_requests`, `chat_messages` and `staff_chat_messages`. Every read filters `deleted_at IS NULL`.
  - `get_bootstrap` also hides the engagements, documents, tasks, communications, invoices and service requests of a deleted client. `customer_client_id` and the portal snapshot treat a deleted client as no company, so its portal users see an empty portal. Chat threads of a deleted client drop out of `THREAD_SELECT`.
  - A deleted user is also set to `Inactive`, with sessions and invitations removed. The email stays taken (UNIQUE), and re-inviting it fails with "This email belongs to a deleted account."
  - A deleted chat message disappears from the transcript, the thread preview, reply quotes, drafts, attachments and **My files**. Resending its `requestId` is refused. Only the author can delete: `staff_chat_messages.sender_id`, or the new `chat_messages.sender_user_id` (blank on older messages, which therefore cannot be deleted).
  - A portal user can withdraw a checklist upload that staff have not reviewed yet (status `Pending` with a `document_submissions` row and a `customer_uploaded_at` value). The bytes are copied to `deleted_document_files`, and the document goes back to waiting for a file.
  - Invoices and payments are never deleted.
  - Every staff deletion writes an activity ("deleted a client", and so on).

- **IDs are text with a prefix.**

  | Format | Entity |
  | --- | --- |
  | `CL-###` (sequential; `code` is `CL-####`) | client |
  | `ENG-<hex>` | engagement |
  | `DOC-<hex>` | manually added document |
  | `DOC-<engagement hex>-<index>` | checklist document generated for an engagement |
  | `TSK-<hex>` | task |
  | `COM-<hex>` | communication |
  | `INV-<year>-###` (sequential) | invoice |
  | `PAY-<hex>` | payment |
  | `USR-<hex>` | user |
  | `ACT-<hex>` | activity |
  | `VSP-<10 hex, uppercase>` | reservation |
  | `CHT-<hex>` | client thread |
  | `INT-<hex>` | staff thread |
  | `MSG-<sha256>` | message (both kinds) |
  | `CT-<hex>` | client contact |
  | `CMP-<hex>` | campaign |
  | `srv-<code>` or `srv-<hex>` | service type |

  Seed data uses readable IDs (`CL-001`, `ENG-001`, `USR-001`).
- **Dates.** Most business dates are stored as display strings in `"%d %b %Y"` format (for example `05 Jan 2026`), produced by `full_date()`. `'—'` means "none". Task and invoice tables also keep a short `"%d %b"` copy. `parse_date()` accepts either ISO dates or that format. The business timezone is `Asia/Phnom_Penh`.

  Exceptions:
  - chat timestamps: UTC ISO-8601 with milliseconds;
  - campaign timestamps: UTC ISO-8601 to the second;
  - `engagement_stages.due_date`, `completed_at` and `reservation_updates.appointment_date`: ISO dates;
  - `sessions.expires_at` and `invitations.expires_at`: Unix seconds.
- **Derived flags are computed on read, not trusted from storage.** `isNewThisMonth`, `expiringSoon`, `isOverdue` (tasks and invoices) and `isToday` are calculated in the `_row_to_*` mappers against `today()`. The stored `is_new_this_month`, `expiring_soon` and `is_overdue` columns are legacy.
- **Denormalized names.** `client_name` is copied into `engagements`, `documents`, `tasks`, `communications` and `invoices`. `update_client` rewrites all five tables when a company is renamed. It also rewrites matching entries in `users.assigned_clients` to the client ID.
- **Users referenced by name.** `tasks.assignee`, `engagements.owner` (and the `owners` list), `clients.assigned_manager`, `documents.uploaded_by` and the actor text in activities store a user's **name**. That is why staff names must be unique: `create_invitation` rejects duplicates, and `routes._agent_assignment_name` grants an Agent name-based scoping only when `has_unique_staff_name` holds.
- **Enumerations are mostly enforced in Python.** The API checks status values in `routes.py` (`choices`) and the repository constants (`STAGE_STATUSES`, `RESERVATION_STATUSES`, campaign `CHANNELS` and `RECIPIENT_STATUSES`). SQL `CHECK` constraints exist only on:
  - `engagement_stages.status`
  - `user_settings.language` and `theme`
  - `chat_messages.sender_type`
  - `campaigns.status` and `archived`
  - `campaign_recipients.status`
  - `client_contacts.archived`
  - `service_types.default_fee_cents >= 0`

### Entity groups

#### Users, sessions, access

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | `id`, `email` (UNIQUE; compared with `lower(email)`), `role`, `status` (`Active` / `Invited` / `Inactive`), `assigned_clients`, `password_hash`, `last_login` | `role` is one of `access.ROLE_PERMISSIONS`: `Administrator`, `Manager`, `Agent`, `Finance Employee`, `User` (the portal customer). `assigned_clients` is free text: comma-separated client IDs, codes or company names, matched case-insensitively by `routes._visible_clients`. |
| `sessions` | `token_hash` PK, `user_id`, `expires_at` | Stores SHA-256 of the cookie token, never the token itself. Lifetime comes from `session_settings`. `_signed_in` deletes expired sessions and the caller's previous session, then inserts the new one. Changing your email or password deletes your other sessions. A status other than `Active` deletes all of that user's sessions. |
| `session_settings` | singleton: `staff_hours`, `client_hours` (1–720, default 12) | How long a sign-in lasts, set by an Administrator. |
| `invitations` | `user_id` PK, `token_hash` UNIQUE, `expires_at` | One pending invitation per user, valid 7 days. Renewing upserts a new token. Accepting sets the password, sets `status='Active'` and deletes the row. |
| `user_two_step` | `user_id` PK → `users` (cascade), `seed`, `key_id`, `enabled_at`, `last_step`, `failures`, `locked_until` | An account's authenticator app. A row means two-step sign-in is on. `seed` alone does not give the secret; see "Two-step sign-in". |
| `user_recovery_codes` | PK (`user_id`, `code_hash`) | Unused recovery codes, as HMACs. A used one is deleted. |
| `two_step_challenges` | `token_hash` PK, `user_id`, `purpose` (`password`, `telegram`, `link`, `settings`), `seed` (a set-up), `telegram_user_id`, `telegram_name`, `expires_at` | Sign-ins and set-ups waiting for their code. Expired ones are deleted when the next is made. |
| `portal_memberships` | `user_id` PK, `client_id` | Links a `User` account to exactly one client company. Created at invitation time and never changed (`update_user` refuses). |
| `user_settings` | `user_id` PK, `display_name`, `phone`, `language` (`''`, `en`, `km`, `zh-CN`), `theme` | Upserted by `update_own_settings`. |
| `user_profile_details` | `user_id` PK, name, title and address fields | Length limits come from `PROFILE_FIELDS`. |
| `user_profile_photos` | `user_id` PK, `image_data` (base64 text) | See "Files and attachments". |
| `user_signatures` | `user_id` PK → `users` (cascade), `image_data` (PNG, base64 text), `title` | The signature someone keeps to sign exported PDFs (`crm/signatures.py`). |
| `client_logos` | `client_id` PK (FK, cascade), `image_data` (base64 WebP) | A company's logo: the whole image fitted into 224 × 224 on a white 256 × 256 square (`photos.process(…, logo=True)`). Set by `clientsEdit` staff or the company's portal users. |

Passwords: `hash_password` uses PBKDF2-HMAC-SHA256 with 600,000 iterations and a 16-byte random salt, stored as `salt_hex:digest_hex`. A stored value without `:` is a legacy unsalted SHA-256 hash. `_valid_password` still accepts it, and a successful sign-in rewrites it in the PBKDF2 format.

#### Clients, contacts, services, engagements, reservations

| Table | Key columns | Relationships and rules |
| --- | --- | --- |
| `clients` | `id` (`CL-###`), `code`, `company_name`, `status` (`Active` / `Pending` / `Inactive`), `primary_service`, `assigned_manager`, `contact_person`, `email`, `phone`, plus registration, tax and notes fields | Parent of most data, through `ON DELETE CASCADE`. `create_client` also creates one engagement for the primary service, snapshots its checklist, inserts one `Missing` document per required doc (due in 7 days), and records an activity. Non-management roles get `registrationNumber`, `taxVatTin` and `notes` blanked in the API layer. |
| `client_contacts` | `id` (`CT-…`), `client_id`, `name`, `email`, `phone`, `notes`, `archived` | Additional contacts. `campaigns._contacts` also builds a synthetic `primary-<client id>` contact from `clients.contact_person`. This synthetic contact is not stored. |
| `service_types` | `id`, `name` UNIQUE, `cycle`, `default_fee_cents`, `required_docs` (JSON array text) | Custom types, plus overrides of the 8 built-in `SERVICE_CATALOG` entries in `repository.py` (`srv-mt`, `srv-ai`, `srv-bk`, `srv-ta`, `srv-tr`, `srv-cr`, `srv-mf`, `srv-bl`). `list_services` merges the built-in list with this table, and table rows win. |
| `engagements` | `id`, `client_id`, `service_id`, `service_name`, `service_short`, `cycle_label`, `owner` (owner names joined with ", " for display and search), `owners` (JSON list of names; empty on older rows, which use `owner`), `contract_start`, `contract_end`, `status` (`Active` / `Pending` / `Completed`), `fee` (display text such as `$450/mo`) | A client's subscription to a service. `completed_on` holds the time of the latest completion, which billing uses. |
| `engagement_stages` | PK (`engagement_id`, `stage_id`), `status`, `due_date`, `customer_note`, `completed_at` | Milestones are fixed by `DEFAULT_STAGES`: `collection`, `preparation`, `review`, `delivery`. A missing row means `Not Started`, or `Completed` if the engagement is completed. Progress % is computed from these. Completing all stages completes the engagement, and completing the engagement completes all stages (`update_engagement`, `update_engagement_progress`). |
| `engagement_service_checklists` | `engagement_id` PK, `required_docs` (JSON) | Freezes the required-document list an engagement was sold with. It is written when an engagement is created. It is also written for all of a service's existing engagements just before a service type is edited (`_snapshot_service_checklist`, `ON CONFLICT DO NOTHING`), so editing a service never changes existing clients' checklists. |
| `reservations` | `id` (`VSP-…`), contact fields, `service_interest`, `message`, `client_id` (no FK), `created_at`, `language` (`en`, `km`, `zh-CN` or `''`), `telegram_username` (without `@`, or `''`), `profession` (the company type chosen or typed) | Public consultation booking. `language` is the booking form's language, so ready-made updates start in it. `telegram_username` is unverified: staff see it as a `t.me` link, but it is never copied to `client_contacts`, where a username links whoever owns it to the client's messages. Only the Start link connects the person. `create_reservation` creates a `Pending` client and a `Portal Reservation` follow-up communication in the same transaction. The client's manager is the first active Administrator. |
| `reservation_updates` | `reservation_id` PK, `status` (`New`, `Contacted`, `Scheduled`, `Converted`, `Closed`), `appointment_date`, `notes` | Staff workflow state. A missing row means `New`. `Converted` is terminal and activates the client. `Scheduled`, `Converted` and `Closed` complete the reservation's communication. |
| `reservation_messages` | `id` (`CMSG-…`), `reservation_id` FK, `sender_id`, `sender_name`, `request_id` (unique per sender), `channel` (`Email`, `Telegram`), `destination`, `recipient`, `subject`, `body`, `status` (`Sending`, `Sent`, `Failed`, `Unknown`), `error`, `created_at`, `updated_at`, `created_seq` | Updates sent to the person who booked (`crm/consultation_messages.py`). The row is claimed as `Sending` and committed before anything leaves. `destination` (the address or Telegram chat ID) stays on the server; staff see `recipient`. The list's last update per consultation comes from a lateral join in `repository._reservations`. |

#### Documents

| Table | Key columns | Notes |
| --- | --- | --- |
| `documents` | `id`, `client_id`, `service_name`, `document_name`, `status` (`Missing`, `Pending`, `Received`), `file_name`, `file_size` (display text such as `1.2 MB`), `received_date`, `due_date`, `uploaded_by`, `notes` | A checklist item or a staff-added record. The metadata row exists with or without a file. |
| `document_files` | `document_id` PK, `content` (BYTEA; empty for disk files), `storage_key`, `byte_size` | At most one file per document. A new upload repoints the row (upsert); the earlier disk file is kept but no longer referenced. Setting a document back to `Missing` does **not** delete the file. |
| `drive_items` | `id` `DRV-…`, `kind` (`folder`/`file`), `parent_id` (FK, no cascade; folders never move), `space` (`user:<id>`, `role:<Role>`, `team`, `client:<id>`), `name`, `storage_key`, `byte_size`, `created_by`, `created_at`, `updated_at`, `deleted_at`, `deleted_by`, `created_seq` | Files (`crm/drive.py`). A file's bytes are on disk like other uploads. Deleting marks the row; nothing is removed. |
| `billing_files` | `id` `BFL-…`, `invoice_id` or `payment_id` (FKs; a check requires exactly one), `created_by`, `created_by_name`, `created_at`, `updated_at` (last exported or shared; the list's order), `signature_image`, `signed_by`, `signed_by_name`, `signed_title`, `signed_at`, `signed_digest`, `deleted_at`, `deleted_by` | Invoices and receipts in Files (`crm/billing_files.py`). One active row per document (partial unique indexes). No PDF is stored; `signed_digest` is a fingerprint of what the document said when signed. |
| `drive_links` | `id` `RLK-…`, `token` (UNIQUE), `item_id` (FK `drive_items`), `created_by`, `created_by_name`, `created_at`, `expires_at`, `stopped_at`, `stopped_by` | The share link of a file (`crm/receipt_links.py`, `kind` "file"). Same rules as `receipt_links`; a separate table, so an earlier API image still starts on this schema. |
| `drive_shares` | `id` `SHR-…`, `item_id`, `target_type` (`user`, `role`, `staff`, `client`), `target_id`, `access` (`view`/`edit`; a check keeps client shares `view`), `created_by`, `created_at`, `removed_at`, `removed_by` | One active row per target (partial unique index). A removed or changed share is marked, so who had access stays on record. Shares to deleted people or clients are ignored. |
| `file_uploads` | `id` `UPL-…`, `storage_key`, `file_name`, `byte_size`, `sha256`, `uploaded_by` (user ID), `created_at`, `attached_at` | Files streamed to `POST /api/uploads`, waiting to be attached. Never deleted; unattached uploads stay on disk. |
| `documents.customer_uploaded_at` | ISO time of the customer's upload; `''` once staff store a file; NULL for files stored before the column existed (matched by `uploaded_by` against the company's portal members) | Decides which checklist files appear in the portal's **My files**. |
| `document_submissions` | `document_id` PK, `submitted_at` | Marks "a portal customer uploaded this and staff have not reviewed it yet". |

Review flow for a portal upload:

```mermaid
stateDiagram-v2
    Missing --> Pending: portal upload (submit_customer_document)\nfile stored, submission row upserted
    Pending --> Pending: portal re-upload (replaces file)
    Pending --> Received: staff verify (update_document status=Received)\nsubmission row deleted, uploader kept
    Pending --> Missing: staff reject (status=Missing)\nsubmission row deleted
    Received --> Received: portal upload refused ("already received")
```

- `submit_customer_document` checks `client_id` matches the caller's membership, holds the `documents` lock, and sets `status='Pending'`, `received_date='—'` and `uploaded_by=<customer name>`.
- `update_document` deletes the submission row whenever staff attach a file or set the status to `Received` or `Missing`. When staff verify an existing file without uploading a new one, `uploaded_by` keeps the original uploader (`keeps_uploader`).
- The staff bootstrap returns `hasAttachment` and `clientSubmitted` per document. It does not return file bytes.
- `get_customer_workspace` shows the portal only the documents that match a `(service name or short name, document name)` pair from that client's engagement checklists. It prefers the frozen checklist over the live service definition. It derives `engagementId` from the `DOC-<engagement hex>-<index>` ID pattern. It reports `submitted` only while the status is not `Received`. It exposes `fileName` only for the customer's own pending submission, so staff-uploaded file names are never sent to the portal.

#### Tasks, communications, activity

| Table | Key columns | Notes |
| --- | --- | --- |
| `tasks` | `id`, `title`, `client_id` (`''` for internal tasks; **no FK**), `assignee` (user name), `due_full_date`, `priority`, `status` (`Not Started`, `In Progress`, `Review`, `Completed`), `reminder_sent_at`, `notes` | The assignee must be an active non-portal user. Agents see only tasks assigned to their (unique) name. |
| `communications` | `id`, `client_id`, `channel`, `summary`, `meeting_notes`, `pending_request`, `employee`, `follow_up_full_date`, `status` (label), `status_type` (`completed` / `awaiting` / `followup`), `reminder_enabled` | Interaction log. A `followup` needs a follow-up date. Reminders can be toggled only on open follow-ups. |
| `activities` | `created_seq` (autoincrement / identity PK), `id` UNIQUE, `text` (`"<first name> <action>"`), `target`, `time` (display date), `client_id` (no FK) | Append-only audit feed, written by `_record_activity()` inside the same transaction as the change. The bootstrap takes the latest 12. `list_activity_history` pages 100 rows at a time by `created_seq` (`before` cursor). Billing entries are filtered by matching the text against "payment" and "invoice". |

#### Invoices and billing

| Table | Key columns | Notes |
| --- | --- | --- |
| `invoices` | `id` (`INV-YYYY-###`), `client_id`, `service_name`, `issued_full_date`, `due_full_date`, `total`, `paid_amount`, `balance` (`NUMERIC(12,2)`), `status` (`Unpaid`, `Partial`, `Paid`) | Default due date is 15 days. The numbering sequence restarts each year, computed as `MAX(...)+1` under the `invoices` lock. A legacy stored `Overdue` status is mapped to `Partial` or `Unpaid` on read. Overdue is computed from `balance > 0` and the due date. Also `subtotal`, `vat_rate`, `vat_amount`, `task_id` (unique when set), `deleted_at`, `deleted_by`. Status `Draft` rows use a `DRF-…` ID until issued, are never overdue, and take no payments. |
| `invoice_lines` | `id` (`LIN-…`), `invoice_id` (CASCADE), `position`, `description`, `amount` (> 0), `engagement_id`, `completion_key` | Unique (`engagement_id`, `completion_key`) for service lines, so a service completion is billed once. |
| `receipt_links` | `id` (`RLK-…`), `token` (UNIQUE), `payment_id` (FK) or `invoice_id` (FK), `created_by`, `created_by_name`, `created_at`, `expires_at`, `stopped_at`, `stopped_by` | The share link of a receipt or an invoice (`crm/receipt_links.py`); a check requires exactly one of the two IDs. Works while sharing is enabled, `stopped_at` is null and `expires_at` (7, 30 or 90 days after creation) is in the future. Rows are kept after a link is stopped or expires. Partial indexes on `payment_id` and `invoice_id` where `stopped_at IS NULL`. |
| `payments` | `id` (`PAY-…`), `invoice_id` (CASCADE), `date`, `amount`, `method` (default `ABA Bank Transfer`), `payment_type` (`Full`, `Partial`, blank for older rows), `reference` (`REF-#####`, derived from time), `batch_id` (`BATCH-…` shared by the rows of one combined payment, blank otherwise; bootstrap and portal `batchId`) | `record_payment` inserts the payment and updates `paid_amount`, `balance` and `status` in the same locked transaction. |

#### Campaigns (`crm/campaigns.py`)

| Table | Key columns | Notes |
| --- | --- | --- |
| `campaigns` | `id` (`CMP-…`), `name`, `channel` (`Email`, `Phone`, `SMS`, `Telegram`), `planned_on`, `message` (≤ 6000 chars), `status` (`Draft` → `In Progress` → `Completed`), `archived`, `created_at`, `updated_at` | Outreach is tracked manually. Telegram campaigns use a normalized phone number and fall back to a saved username. The campaign links to the conversation in Telegram. Only an active (unarchived) `Draft` can be edited. |
| `campaign_recipients` | PK (`campaign_id`, `contact_id`), `contact_name`, `client_name`, `destination`, `status` (`Pending`, `Sent`, `Skipped`) | A snapshot of the audience. `contact_id` has no FK because it may be a synthetic `primary-…` ID. `_replace_audience` rejects archived contacts, invalid destinations, and duplicate normalized destinations (email or Telegram username casefolded, phone normalized for the selected channel). Starting a campaign re-validates the audience. Completing it requires no `Pending` recipients. |
| `telegram_subscribers` | PK `chat_id`, `telegram_user_id`, `username`, `display_name`, `phone`, `contact_id` (unique when set, no FK because it can be `primary-<client id>`), `status` (`Active`, `Stopped`), `started_at`, `updated_at` | People who pressed /start in the bot. Campaign delivery uses only Active subscribers linked to a contact. See `crm/telegram_bot.py`. |
| `telegram_invites` | PK `token`, `contact_id` UNIQUE, `created_at` | One-time `t.me/<bot>?start=<token>` invites, deleted when used. |
| `telegram_bot_state` | singleton: `bot_id`, `bot_username`, `update_offset`, `last_poll_at`, `last_error` | Polling position and bot identity. The offset resets when the bot ID at the start of the token changes. |
| `telegram_app_links` | PK `telegram_user_id`, `user_id` UNIQUE → `users` (cascade), `linked_at` | Telegram Mini App sign-in. One Telegram account per CRM account. Removed when the person signs out in the app. |
| `telegram_alerts` | PK `user_id` → `users` (cascade), `chat_id` (unique when not empty), `telegram_name`, `enabled` (default true) | Telegram notifications: the account's chat and its on/off choice. Disconnecting empties `chat_id` and keeps the choice. |
| `telegram_chat_reads` | PK (`user_id`, `chat_id`), `message_id` | The newest message each person has seen in a Telegram conversation. `user_settings.message_alerts` (default true) is their choice to hear about new messages. |
| `telegram_alert_links` | PK `user_id`, `token_hash` UNIQUE, `expires_at` | The one-time connect link from Settings; only its SHA-256 hash is stored. |
| `telegram_alert_queue` | `id`, `user_id`, `kind`, `details` (JSON), `path`, `topic`, `attempts`, `created_at`, `send_at` | Notifications waiting for the bot worker, deleted once sent or given up. A partial unique index merges unsent rows with the same user and topic. |
| `client_profile_requests` | `id` (`CPR-…`), `client_id` FK (cascade), `changes` and `previous` (JSON objects keyed by API field name), `status` (`Pending` / `Approved` / `Declined` / `Cancelled`), `requested_by`, `requested_by_name`, `requested_at` (ISO UTC), `decided_by`, `decided_at`, `response` | Legal company details a portal customer asked to change. A partial unique index allows one Pending request per company. Submitting locks the client row, so two people saving at once update the same request. |
| `service_requests` | `id` (`SRQ-…`), `client_id` FK (cascade), `service_id`, `service_name`, `note`, `status` (`Pending` / `Approved` / `Declined` / `Cancelled`), `requested_by`, `requested_by_name`, `requested_at` (ISO UTC), `decided_by`, `decided_at`, `response`, `engagement_id` | Services a portal customer asked for. A partial unique index allows one Pending request per company and service. The staff bootstrap includes them for `contractsManage` within client scope; the portal sees its own company's requests without staff names. |
| `telegram_app_settings` | singleton: `url` | The CRM's public HTTPS address. The bot's menu button opens `<url>/tg`. |
| `campaign_events` | `id` (autoincrement), `campaign_id`, `action`, `actor`, `detail`, `created_at` | Per-campaign history, shown newest first. |

#### Chat (`crm/chat.py`)

There are two parallel table families with the same shape. `_tables(internal)` picks the `staff_` prefix.

| Client conversations | Staff conversations | Notes |
| --- | --- | --- |
| `chat_threads` (`id` `CHT-…`, `client_id`, `created_at`, `archived_at`, `subject`, `ended_by`) | `staff_chat_threads` (`id` `INT-…`, `first_user_id` < `second_user_id`, `created_at`, `archived_at`, `subject`, `ended_by`) | Portal users and staff with access to that client share a client thread. A client or user pair can have several threads; `archived_at` marks an ended one and `ended_by` names who ended it. |
| `chat_messages` (`created_seq` PK, `id` UNIQUE, `thread_id`, `sender_name`, `sender_type` `staff`/`customer`, `body`, `created_at`, `file_name`, `file_content`) | `staff_chat_messages` (same, but `sender_id` instead of `sender_type`) | `created_seq` gives a stable order and is the paging cursor. Index on (`thread_id`, `created_seq`). |
| `chat_message_replies` (`message_id` PK, `reply_to_id`) | `staff_chat_message_replies` | Quoted reply. `_reply_target` checks that `reply_to_id` matches `MSG-[0-9a-f]{64}` (which also keeps NUL bytes out of Postgres) and is in the same thread. Indexed by `reply_to_id`. |
| `chat_drafts` (PK `user_id`, `thread_id`; `body`, `reply_to_id`, `updated_at`) | `staff_chat_drafts` | One autosaved unsent draft per account and conversation. Saving an empty body with no reply deletes it. Sending a message deletes the sender's draft for that thread in the same transaction. |

Rules enforced in the data layer:

- **Visibility.** `routes._chat_route` computes `client_ids`:
  - portal user: `{their membership client}`;
  - role with `clientsAll`: `None`, meaning all clients;
  - Agent: the clients visible to them.

  `_visible_thread` filters every read and write by this set. Staff threads filter on `first_user_id = me OR second_user_id = me`.
- **Ending.** `update_archive` (client) and `update_staff_archive` (staff) set or clear `archived_at` and `ended_by`; the client version logs an activity ("ended / reopened a client conversation"), and starting a New chat logs "started a new client conversation". New sends to an ended thread fail with `chat.ENDED`. A staff thread is also sendable only while the peer is `Active` and their role has `internalChat` (`canSend`). Portal colleague threads cannot be ended.
- **Reads.** `read_thread` returns 100 messages per page, ordered by `created_seq`. It fetches 101 rows to decide `nextBefore`. Each message comes with its quoted reply (snippet up to 160 chars) and the caller's draft. Staff messages are returned with `own` instead of `senderType`.
- **Inbox lists.** Threads are sorted by last message time. `lastMessage` is the body (or the file name), truncated to 160 characters **on the server**. A draft snippet is `body.strip()`, or `…` if blank, also truncated to 160.

### Chat message body format

Bodies are stored as plain text. The server never parses, stores or returns HTML. `_store_message` applies `strip()`, allows up to 5,000 characters and rejects `\x00`. A body may be empty only if there is an attachment. Formatting is a convention between clients, defined in `ui/src/lib/richText.js`:

- A body that starts with `RICH_MARKER` = **U+2063** (INVISIBLE SEPARATOR) is formatted markup. Anything else is legacy plain text and is shown verbatim. Python's `str.strip()` does not remove U+2063, because it is a format character, not whitespace, so the marker survives storage.
- After the marker, each line is one block:
  - `# ` title
  - `## ` subtitle
  - `> ` quoted line (its content is parsed as blocks again, up to depth 3)
  - `- ` bullet
  - `N. ` numbered item
  - blank line for spacing
  - anything else is a paragraph line
- Inline toggles: `*bold*`, `_italic_`, `+underline+`, `~strike~`, `` `code` ``, `[label](url)`.
  - Links render only for `http(s)://` or `mailto:` (`safeHref`).
  - A literal `\n` (backslash followed by n) is a line break inside a block.
  - A backslash before ASCII punctuation escapes that character.
  - The whole body is parsed in one linear pass.
- Writers: `MessageEditor.jsx` calls `serializeEditor()`, which returns `''` when there is nothing to send. Renderers: `RichText.jsx` uses `parseRich()`. Previews, quotes and inbox rows use `plainText()`. Because the server truncates snippets to 160 characters, a snippet can end mid-link, so `plainText()` repairs an unfinished `[label](...` to just its label.
- The 5,000-character limit counts the marker and all markup characters.

### Files and attachments

| What | Where stored | Limits and validation |
| --- | --- | --- |
| Document files | On disk under `HELOT_FILE_DIR`; `document_files.storage_key` and `byte_size` point at it, and `content` stays empty. Older rows keep their bytes in `content`. Name and display size go on `documents`. | `files.claim` |
| Chat attachments | On disk; `chat_messages.file_key` / `staff_chat_messages.file_key` plus `file_bytes` and `file_name`. Older messages keep their bytes in `file_content`. | `files.claim` |
| Withdrawn portal uploads | `deleted_document_files.storage_key` (the disk file is kept) | `deletion.delete_customer_upload` |
| Profile photos | `user_profile_photos.image_data` as **base64 text** (small; stays in the database) | `photos.process` (cropped to 256 × 256 WebP) |
| Company logos | `client_logos.image_data` as base64 text | `photos.process(…, logo=True)` |
| Files (My files, team folders) | On disk; `drive_items.storage_key` and `byte_size` | `files.claim`, `drive.add_file` |

- **Storage (`crm/files.py`).** `HELOT_FILE_DIR` defaults to `~/helot-data`. The API container sets it to `/app/data`, a bind mount of the host's `${HELOT_FILE_DIR_HOST:-$HOME/helot-data}` (`create_host_path: false`, so a missing folder fails the start instead of Docker creating a root-owned one). Files are written as `YYYY/MM/<uuid hex>`, first as `.part`, then fsynced and renamed. Keys are validated against that pattern before any path is built. Completed files are never deleted, by deletion or by replacement: a replaced document file keeps its own disk copy, unreferenced. Back up this folder together with the database.
- **Uploads, two steps.**
  1. `POST /api/uploads` streams the raw body (`application/octet-stream`, URL-encoded name in `X-File-Name`) to disk, up to 1 GiB (`files.MAX_UPLOAD_BYTES`). It records a `file_uploads` row (sha256, uploader user ID) and returns `{uploadId, fileName, fileSize, bytes}`. Rules:
     - it needs a session (401) and the exact content type (415);
     - a length outside 1 byte to 1 GiB gets 413, and a body shorter than its `Content-Length` gets 400 with the partial file removed;
     - it refuses when the disk would have under 2 GiB free (`RESERVE_BYTES`), or when the account has 50 unattached uploads from the last day.
  2. The document or message request sends `uploadId`. `files.claim` attaches it inside the same transaction: only the uploader (the API injects `uploaderId` from the session) and only once (`attached_at`), otherwise 400.
- **Small JSON uploads.** `fileName` + base64 `fileData` (10 MiB, `MAX_FILE_BYTES`) is still accepted and also written to disk. JSON bodies stay capped at 14 MiB (`MAX_REQUEST`).
- **Downloads** (`repository.get_attachment`, `get_customer_file`, `chat.get_attachment`, `chat.get_staff_attachment`) return a `files.FileBody`. `api/server.py` streams it (Flask `send_file`, with Range support) as `application/octet-stream` with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` and `Cache-Control: private, no-store`. List and bootstrap payloads carry only `hasAttachment`, `fileName`, and messages' `fileBytes`, never content.
- **Profile photos:**
  - The base64 input is length-checked before decoding.
  - The decoded image must be at most 5 MiB (`MAX_PROFILE_PHOTO_BYTES`) and at most 20 megapixels.
  - Only JPEG, PNG and WebP are opened.
  - EXIF orientation is applied, and the image is center-cropped to 256×256 WebP at quality 84 with Pillow.
  - The result is returned as a `data:image/webp;base64,...` URL.
- **Throughput.** gunicorn's request reader copies the body in 1 KiB steps, so the API takes in roughly 30 MB/s. Because nginx buffers the whole upload first, a 1 GiB upload adds about 35 s after the browser has finished sending, and the UI shows "Finishing upload…" then.

### Task board

- **Drag and drop.** `ui/src/pages/useTaskDrag.js` moves board cards between columns with pointer events, so mouse, pen and touch all work.
  - A mouse drag starts after a 5 px move. A touch drag starts after a 320 ms press, so a quick swipe still scrolls; once a touch drag starts, `touchmove` is prevented.
  - Near the top or bottom edge the page keeps scrolling (`requestAnimationFrame`) while the card is held there, so a card can reach a column stacked below on phones.
  - Columns carry `data-task-column`. The drop column is found with `elementFromPoint`. Escape cancels, and the click that ends a drag does not open the task.
  - The card shows in its new column while `moveTask` (PATCH `/tasks/{id}` `{status}`) saves.
  - Keyboard: Shift + ←/→ moves a focused card one column.
  - Cards move only for `tasksAssign` or the task's assignee, which matches the API's own-task rule.
- **Cards per column.** Each column shows the first 5, 10 (default), 20 or 50 cards, or all of them, chosen in the toolbar and kept in `localStorage` (`helot-task-board-limit`). The header then reads "10 of 34", and **Show N more** / **Show fewer** expands one column. Open columns sort by nearest deadline (`dateKey(dueFullDate)`), Completed by latest. A card moved on the page stays visible in its new column even past the limit. The list view is not limited.
### Billing completed services

- **Completion stamp.** An engagement's first move into `Completed` stores the UTC time in `engagements.completed_on` (`_stamp_completion`). That happens when its status is set to Completed (`create_engagement`, `update_engagement`) or when its last milestone completes (`update_engagement_progress`). Reopening and completing again writes a new stamp.
- **Ready to bill.** `_unbilled_services` lists completed engagements whose current stamp is on no invoice line, with the fee parsed from text such as `$1,200` (0 when missing). The bootstrap carries the list as `unbilledServices`; `_access_snapshot` gives it only to `billingManage` roles, scoped to assigned clients for a Finance Employee, and never to the portal. `billedBefore` names the earlier invoice when a reopened service is completed again.
- **One bill, many lines.** `create_invoice` takes `{clientId, lines, vat, dueDate}`. A line is `{engagementId, amount?}` (this client's completed, unbilled service; the amount defaults to the fee) or `{description, amount}` (up to 200 characters). One to 50 lines, a service at most once. Each service line stores `engagement_id` and `completion_key` (the stamp); the partial unique index `invoice_lines_completion_idx` makes a second bill for the same completion fail, so each completion is billed once even if two people bill at the same moment. The legacy payload `{clientId, serviceName, total}` still makes a one-line bill.
- **VAT.** With `vat: true` the invoice stores `subtotal`, `vat_rate` 10 and `vat_amount` (rounded half up to the cent); `total` = subtotal + VAT. Without it, VAT is 0. Older invoices read as one line with the subtotal equal to the total.
- **Payment types.** `record_payment` takes `paymentType` `Full` or `Partial` (stored in `payments.payment_type`). Full settles the balance whatever amount is sent; Partial must be under the balance; a blank type is inferred from the amount. Payment dates cannot be in the future, and a paid invoice takes no more payments.
- **Service balances and receipts.** `crm/billing_allocations.py` enriches staff and portal invoice reads with per-line gross `total`, `vatAmount`, `paidAmount`, `balance`, and Paid/Partial/Unpaid `status`. All sums are whole cents. VAT is split proportionally, distributing leftover cents by largest fractional remainder with original-position ties. Payments settle the smallest remaining charge first, with original line order breaking ties. Issued line amounts are immutable, so replaying cumulative payments in ascending original gross-charge order gives the same result. Payment arrays carry `allocations` with applied amount and balance after that payment, replayed in record order (`created_seq`), independent of backdated payment dates. Any legacy paid credit without a payment row is treated as opening credit. Paid lines leave collection lists but remain in history and invoice documents. The shared UI `InvoiceServices.jsx` shows balances and a paid-line toggle; `lib/paymentPlan.js` previews the next allocation. Printable receipts include historical allocations plus clearly labelled current service balances.
- **Invoice and receipt PDFs.** `crm/billing_documents.py` lays out both with one Jinja template, `crm/document_assets/billing.html`, and `crm/printing.py` prints them with WeasyPrint: A4, with the company name, document number and "Page X of Y" in the footer. The letterhead carries the Shalom Solution logo (`crm/document_assets/shalom-logo.png`, a 9.5 KB palette PNG made from `ui/src/assets/logo.webp`), and the client's logo from `client_logos` sits beside its name when it has one. Jinja autoescaping escapes every value. Images are embedded as `data:` URLs and WeasyPrint's URL fetcher allows only `data:`, so printing never reads a file or a network address. One document prints at a time (`_PRINTING` lock in `crm/printing.py`, shared with exported tables). A receipt shows the amount, payment date, type, method and reference, the services this payment paid with what is still owed on each, then the invoice total, what was paid before this receipt, this payment and the balance after it; when later payments changed the balance, it adds the balance today. `receipt_figures` works these out from the invoice's payments in record order, counting any legacy paid credit as paid before. Preview receipts say no money was charged. An invoice shows its lines, subtotal, VAT (only when charged), total, paid, balance due and every receipt. PDFs are in English. The API image includes Noto Sans, Noto Sans Khmer and Droid Sans Fallback, so Khmer and Chinese names and services print correctly.
- **Share links.** `crm/receipt_links.py` keeps the links of invoices and receipts in `receipt_links`, and of files in `drive_links`; its `kind` argument ("invoice", "receipt" or "file") picks the record, and one policy covers them all. File links: `drive.linkable` decides who makes, sees and stops one (whoever may share the file), `drive.public_file` opens it unless the file, a folder above it or its client is deleted, and `FILE_WORKS` stops a My files link while the account that made it is not active, because nobody else could. The page shows only name, size, date and expiry, never who added the file or where it is kept. An invoice link shows the invoice as it stands when opened (`public_invoice`), never notes, tasks or staff names. A link is a 32-character `secrets.token_urlsafe(24)` token with a configurable lifetime (default 30 days). Stopped links remain revoked. The sharing-off policy pauses all public links. Each invoice, payment and file has at most one working link: `share` locks its row (`SELECT … FOR UPDATE`) and returns the working link if there is one, so the company and billing staff see the same link and two simultaneous requests make one. `stop` sets `stopped_at` and `stopped_by`; rows are never deleted. Making and stopping a link record the activities "shared a payment receipt link" and "stopped sharing a payment receipt link" (for invoices "shared an invoice link" and "stopped sharing an invoice link"), with the receipt number as the target; Managers do not see them, as with other payment activities. The public routes check the token's format, then join a working link to its payment, an invoice that is not deleted and a client that is not deleted; anything else is 404 with the same message. The public JSON holds only what the receipt shows. The UI's `/invoice/:token`, `/receipt/:token` and `/file/:token` routes (lazy `pages/SharedDocumentPage.jsx`, outside the workspace guard) show the document in the browser's language with a download button, set a `noindex` robots meta tag, and do not call the server for a malformed token; nginx adds the matching headers for these three addresses. `components/billing/DocumentActions.jsx` (Download PDF, Share link) and `ShareLinkDialog.jsx` (create, copy, share, open, stop with confirmation) serve the portal and staff, and `components/files/FileLink.jsx` opens the same window from Files.
- **Signed PDFs.** `POST /api/invoices/documents/pdf` prints invoices and receipts together, and `POST /api/exports/pdf` a table; both take an optional `signature` (`{image?, title, save}`). The name always comes from the account and the time from the server. Without `image` the kept signature in `user_signatures` prints; only its owner can read, use or remove it. The signature is also kept with the document in `billing_files`, so Files and the share link (page and PDF) show it; `GET …/document` stays unsigned. It is a picture, not a cryptographic signature. Signing an invoice or receipt records an activity ("signed an invoice PDF", "signed a payment receipt PDF"), hidden from Managers like other billing activity. UI: `SignatureField` and `PdfDialog` in `components/billing/`, `lib/signature.js`, `lib/billingDocuments.js`; portal accounts get 403 on `/api/me/signature` and never see the button.
- **Who is who in Telegram conversations.** `telegram_chat._who` calls a subscriber `client` (linked contact, or a portal account), `staff` (with the role) or `unknown`. Accounts are found through `telegram_alerts` and `telegram_app_links` (`ACCOUNT`); a linked contact wins over a staff account. This only labels a chat: which chats an Agent may see still depends on the linked contact.
- **New Telegram messages in the CRM.** `telegram_chat.unread` fills `telegramUnread` in the staff workspace, so it arrives with the 30-second refresh: messages from the last 30 days that this person has not opened and nobody has answered, for the clients they work with (everyone's with `clientsAll`). The conversation page sends `?reading=1` while it is on screen, which marks it read and cancels a waiting Telegram notification.
- **Telegram notifications.** Functions that change records call `telegram_alerts.staff` (a permission plus the client scope of `access.sees_client`), `colleague` (a task's assignee), `person` or `company` (the portal accounts) in their own transaction. Rows are queued only for connected, active accounts that are switched on, never for the person who made the change, and never from spreadsheet imports. Conversations wait 20 seconds and services 60, so a burst becomes one notification; reading the conversation in the CRM cancels it. The worker checks every 3 seconds in its own thread, claims rows with `SKIP LOCKED`, retries an outage after 2, 8, 18 and 32 minutes, drops anything older than 12 hours, and turns the switch off when the person blocks the bot. A send that timed out may arrive twice. Texts name the record but never quote a message, note or file. When the Mini App address is set, an **Open** button opens `/tg?to=<path>`; `TelegramMiniApp.jsx` follows only paths inside the CRM.
- **Billing page.** `ui/src/pages/BillingPage.jsx` opens on **Clients to collect** (`lib/receivables.js`): one row per client with an open balance or completed services to bill, never anyone else. Columns are Client, Ready to bill, Due, Balance due and Action, with monetary totals. Due uses the earliest unpaid invoice's date; expanding a row shows each open invoice (`OpenInvoices`) with its remaining services, its own **Record payment** and **Share link**, and the unbilled services. With two or more open invoices, **Record payment** beside the client opens `CombinedPaymentModal` (`components/modals/BillingModals.jsx`): a checkbox per invoice (all ticked at first; one ticked invoice pays through `recordPayment`, more through `recordClientPayment`), remaining services, Invoiced / Paid / Balance due, and the shared `PaymentForm` (also used by `RecordPaymentModal`) with a preview from `combinedPlan` in `lib/receivables.js` (`openInvoicesOf` matches the server's oldest-due-first order). An invoice's payment history notes "Part of one $X payment across …" for rows that share a `batchId`. **All invoices** still lists each issued invoice, and **Receipts** (`ReceiptList`) one row per payment. Selecting rows in either shows `DocumentTools` in the selection bar (`SelectableList` `tools`): `PdfDialog` for one PDF of up to 30 documents, signed or not, and a window that makes and copies their share links. `components/ui/InvoiceDue.jsx` displays a due date plus whole calendar days overdue, Due today, or days remaining. `daysPastDue` uses Cambodia's current date and UTC date arithmetic; missing or invalid due dates show a dash. Paid invoices show their original date without a running count. The same component is used by **All invoices** and the invoice/payment window. KPIs: Ready to bill, Outstanding, Overdue amount, Paid with the share collected. Sums run in whole cents (`lib/money.js`).
- **Dialogs** (`components/modals/BillingModals.jsx`). `CreateBillModal` ticks the client's unbilled services (amounts editable), adds extra lines, toggles 10% VAT and shows Subtotal, VAT and Total before **Issue bill**. `RecordPaymentModal` shows the invoice as the client would read it (lines, subtotal, VAT, total, paid, balance due), **Download invoice PDF**, **Sign PDF** and **Share link**, the payment history with each type and, for each payment, its receipt number with the same three actions, and a Full or Partial payment form.
- **Reminders.** The sidebar Billing badge counts clients with services to bill (plus any old drafts), and the bell lists "Ready to bill" per client, linking to `/billing?bill=CLIENT_ID`.
- **Older drafts.** Completing a task no longer creates an invoice: per-task drafts billed a full fee for every task. Drafts made before this change still show under **Drafts to review** (`pages/DraftInvoices.jsx`) and can be issued (`POST /api/invoices/{id}/issue`) or discarded.

### Redis workspace cache (`crm/cache.py`)

The cache covers only `repository.get_bootstrap()`. That function builds the full, **unfiltered** staff workspace: clients, services, engagements, documents, tasks, communications, invoices with payments, users, and the latest activities. Role filtering happens afterwards in `routes._access_snapshot`, so a cached payload must never be returned to a client directly.

- **Enabled only** when `HELOT_REDIS_URL` is set. `HELOT_REDIS_PASSWORD` is optional. Client timeouts are 0.25 s with no retries (`Retry(NoBackoff(), 0)`). Any `RedisError` is treated as a cache miss, so Redis is never required for correctness. `cache.status()` (`disabled`, `ready`, `unavailable`) appears in `GET /api/health` as `cacheStatus`.
- **The key is the database snapshot, so there is no explicit invalidation.** Inside the bootstrap's `REPEATABLE READ READ ONLY` transaction, `read_workspace` hashes `current_database()`, `current_schema()`, `pg_postmaster_start_time()`, `pg_current_snapshot()` and the business day into `helot:workspace:v5:<sha256>`. Read-only transactions don't advance the snapshot. Any committed write anywhere advances it, and that includes sign-ins (`sessions`), chat messages and drafts. After a write, the next reader computes a new key. A cached entry therefore always matches exactly what the same snapshot's queries would return. The cache only helps bursts of reads with no write in between.
- **Bounds.** TTL is 30 s (`WORKSPACE_TTL`). Entries are skipped if the JSON is larger than 2 MiB (`MAX_WORKSPACE_BYTES`). The value is not stored if the business day changed while it was being built (`today() == day`), because derived flags such as overdue depend on the day.
- Bump the version in the key prefix (`v5`) whenever the bootstrap payload shape changes, so old entries are ignored.

### Preview seed and administrator

`database/seeds/preview.sql` adds the fictional review workspace and six sample logins in one transaction: four staff roles, Lantern Supply's company admin and one colleague. It uses stable IDs and runs only when explicitly imported with PostgreSQL. Deployment images contain the schema and exclude the seed. See the [database guide](../database/README.md) for the import command and role logins.

Run `python -m scripts.create_admin` from `core-system/` or through Docker Compose to create the first deployment administrator. The command prompts for a password and refuses duplicate emails.

## Frontend application

The frontend lives in `ui/`. It is a single-page React app that serves two products from one bundle: the **staff workspace** (`/overview`, `/clients`, …) and the **client portal** (`/portal/...`). It has no state library and no TypeScript. All server state comes from one context (`CrmContext`) plus a few hooks that fetch data for a single page.

### Stack and build

| Concern | Choice | Where |
| --- | --- | --- |
| UI | React 19 (`StrictMode`, `ref` passed as a plain prop, no `forwardRef`) | `ui/package.json`, `src/main.jsx` |
| Routing | `react-router` v8 (`BrowserRouter`, nested `<Routes>`) | `src/App.jsx` |
| Styling | Tailwind CSS 4 through `@tailwindcss/vite`, plus hand-written CSS files | `src/index.css`, `src/appearance.css`, page `.css` files |
| Icons | `lucide-react` | everywhere |
| Build/dev | Vite 8 (Rolldown) and `@vitejs/plugin-react` | `ui/vite.config.js` |
| Lint | ESLint 10 flat config: `@eslint/js` recommended, `eslint-plugin-react-hooks` flat recommended, `eslint-plugin-react-refresh` vite | `ui/eslint.config.js` |

The scripts are `npm run dev`, `build`, `lint` and `preview`. The UI has no unit test runner. Backend integration tests are in `core-system/tests/`.

- **API proxy.** `vite.config.js` reads its `VITE_` settings from the project-root `.env` (`envDir`; a value set in the shell wins) and proxies `/api` to `VITE_API_TARGET`, which defaults to `http://127.0.0.1:5001`, for both `dev` and `preview`. The browser always calls a same-origin prefix: `VITE_API_BASE`, default `/api`, read in `src/lib/workspaceApi.js`.
- **Code splitting.**
  - Every page except sign-in (`AccessPage`) and the 503 page is a `React.lazy` chunk, as is the messenger, so sign-in and the client portal never download the staff workspace. `page(load, ...lists)` in `App.jsx` registers each page in `staffPages` or `portalPages` (Settings in both). Once a signed-in workspace is on screen, `usePreloadedPages` downloads that workspace's other pages in idle time (`requestIdleCallback`, else after 1.5 s), so moving between pages never waits for a download. A staff account never preloads portal pages, nor a client account staff pages.
  - Each dictionary (`km.json`, `zh-CN.json`) is its own chunk, fetched the first time its language is shown (see Translations). An English page loads neither.
- **Production image** (`ui/Dockerfile`).
  - A multi-stage build: `node:22-alpine` runs `npm ci && npm run build`, and `nginx:stable-alpine` serves `dist/`.
  - `ui/docker/nginx.conf.template` proxies `/api/` to `${CRM_API_UPSTREAM}` (default `core-system:5000`). It falls back to `index.html` for SPA routes (`try_files ... /index.html`).
  - It sets `client_max_body_size 14m` for JSON, and `1025m` with 300 s timeouts on `location = /api/uploads`. nginx buffers the whole upload before passing it on, and `proxy_max_temp_file_size 1100m` lets it buffer a 1 GB download, so slow clients never hold an API worker.
- **Static assets.**
  - `public/logo-white.png` and the self-hosted Noto fonts in `public/fonts/` (with their OFL licenses). `ui/scripts/subset-chinese-font.py` rebuilds the Chinese one (see Localization).
  - `src/assets/*.webp` holds the sign-in photo.
  - Inter loads from Google Fonts in `ui/index.html`.

### Provider tree and app shell

`src/main.jsx` renders:

```
StrictMode > BrowserRouter > CrmProvider > LanguageProvider > App
```

`LanguageProvider` sits inside `CrmProvider` because the language and theme come from the signed-in user's settings (`activeUser.settings.language` / `.theme`).

`App` (in `src/App.jsx`) handles failures in two layers:

1. **Backend offline.** If `backendStatus === 'offline'` (from `useBackendStatus`) and nobody is signed in, `App` renders only `ServiceUnavailablePage`. A signed-in session keeps its page instead: `CrmContext` sets `changesLocked`, changes are refused before they are sent, and `ConnectionNotice` appears at the top centre of the page (see the layout below). The rest of this item is about the 503 page. Nothing under `<Routes>` is mounted, so the URL stays as it was. When health recovers, the same route renders again, `CrmProvider` refreshes the bootstrap data, and a "Connection restored." toast appears.
   - **Reconnect status.** A live panel shows "Checking the connection…", "Reconnecting automatically. Next attempt in N s." (counting down to `nextCheckAt`), or "Waiting for this device to come back online." when `navigator.onLine` is false. Below that it lists failed attempts since the last success, how long the server has been unavailable, the last connected time, and whether the server answers. **Retry now** runs a check at once.
   - **Connection log.** A list of up to 50 entries, newest first, kept only in that browser tab's memory: time, source (health check or loading the workspace), likely cause, HTTP status and duration. Causes, from `checkHealth` in `lib/workspaceApi.js`:
     - `offline`: the device has no network;
     - `network`: the server could not be reached;
     - `timeout`: no answer within 3 s;
     - `proxy`: nginx answered 502, so the API is not running;
     - `gateway-timeout`: 504;
     - `database`: the API answered 503 `unavailable`;
     - `not-crm`: something else answered;
     - `http`: any other error status.

     Failed checks are always logged; successful ones only when the connection comes back. **Copy log for support** copies the entries with ISO times, the page origin and the browser's user agent. Server logs are not shown: the page is public and appears exactly when the API cannot serve anything.
2. **Route guard.** The `Workspace({ portal })` element wraps both route groups.

### Routing and guards

The public routes are `/login` and `/registration`. Both render `pages/AccessPage.jsx`, which also handles `?invite=<token>` for accepting an invitation, and shows `components/auth/SecondStep.jsx` when the account needs a code (`TelegramMiniApp.jsx` does too): the code, or setting up an authenticator app and its recovery codes. `CrmContext.authenticate` resolves to `{user, recoveryCodes}` or `{twoStep}`. `/invoice/:token`, `/receipt/:token` and `/file/:token` (lazy `pages/SharedDocumentPage.jsx`) show an invoice, receipt or file opened from its share link, without signing in. `/tg` (lazy `pages/TelegramMiniApp.jsx`) is the Telegram Mini App entry: it reads the launch data, signs in a linked account or shows the one-time link form, then opens `/portal` or `/overview`.

`Workspace` decides what to render in this order:

| Condition | Result |
| --- | --- |
| No user, `connection === 'loading'` | "Opening your workspace…" status message |
| No user, `connection === 'unavailable'` | `ServiceUnavailablePage` (Retry runs `refresh`). The failed bootstrap is logged as a workspace entry, and `CrmProvider` calls `refresh` again after every health check that passes. |
| No user | `<Navigate to="/login" state={{ from: path+search+hash }}>`, or to `/tg` inside the Telegram Mini App |
| Staff without `clientsView` | "Access restricted" |
| `permissions.portalAccess` does not match the route group | Redirect to `/portal` (customers) or `/overview` (staff) |
| Otherwise | `PortalLayout` or `WorkspaceLayout`, with an `<Outlet>` inside `<Suspense>` |

A user counts as a customer exactly when `activeUser.permissions.portalAccess` is true. That is the `User` role in `core-system/crm/access.py`. A customer can never render a staff page, and staff can never render a portal page.

After sign-in, `AccessPage` sends the user to `location.state.from`. It only accepts a value that starts with `/` and not `//`, which blocks open redirects. Otherwise it uses `/portal` or `/overview`.

**Sign-in pages.** From 960 px wide, `AccessPage` shows a brand panel (the photo under a plum gradient, a headline and three points) beside the form. Narrower screens show the form alone under the wordmark. Every one of these pages has `AuthPreferences` (`components/layout/AuthPreferences.jsx`) at the top right: a language menu with each language's own name, and the dark mode button.
- Signed out, a choice applies at once. `rememberLanguage` writes `helot-language` and `rememberTheme` writes `helot-theme`, and both tell `LanguageProvider`, so the page keeps the choice after a reload and `index.html` paints the theme before anything is drawn.
- The choice is also held in `sessionStorage` `helot-signin-picks` (`lib/signinPicks.js`). The account that signs in next in that tab, with a password or by accepting an invitation, takes it: `keepPicks` saves whatever differs from the account in one `updateOwnSettings`, behind `chooseLanguage` and `chooseTheme`, so the workspace opens the way the page looked and never flashes the account's old settings. Picks end with the tab, and only picks count, so a choice left on a shared computer is never saved into the next person's account.
- Signed in (the pages then link back to the workspace), the controls save to the account straight away, like the top bar.

**Staff routes.** Each page is wrapped in `<Access permission=...>`. `Access` reads `activeRole.permissions`, and those permissions come from the server.

| Path | Page | Permission |
| --- | --- | --- |
| `/` → `/overview`, `dashboard/*` → `/overview`, `*` → `/overview` | redirects | none |
| `/overview` | `OverviewPage`: the **Dashboard** (see [Dashboards](#dashboards)) | none |
| `/settings` | `SettingsPage` (lazy), opened from the account menu | none |
| `/clients`, `/clients/:id` | `ClientsPage`, `ClientDetailPage`. The client page's back button returns to the list with its filters, through router state. The page heading is the company name on its profile card, with an **All clients** back button. The detail tabs are Overview, Services (`servicesManage`), Documents (`confidentialDocs`), Tasks (`tasksManage`), Notes (id `communication`, `communicationsManage`: call and meeting notes), Billing (`billingManage`) and Users (all staff). The open tab (`?tab=`) and its list's filters are in the address; another tab starts without filters. `LISTS` in `ClientDetailPage` gives each tab's filters and searched texts. **Users** (`ClientUsersTab.jsx`) merges the company's contact persons (`GET /api/contacts`, including the primary contact from the client record) with its portal accounts from `portalAccounts` in `lib/companyPeople.js`. A contact and an account are one person when the email matches, otherwise when the name matches. Accounts that match no contact are listed as "Portal account, not saved as a contact". Counts show People, Can sign in (Active), Invited and No login. Each row shows job title, email, phone, last sign-in (and "Signs in as" when the login email differs), and status or "No login". The order is primary contact, then active, invited and inactive logins, then contacts without a login. With `userAdmin`, **Invite user** and a row's **Invite to portal** open the member invitation with role User, this company and the contact's name and email preselected, and each status badge opens Edit member access. The profile header shows the portal login count (and pending invitations) in place of the primary contact. Selecting it opens the Users tab. Next to the status badge, **Agent:** or **Agents:** lists `assignedManager` (the client form's **Agent** field, formerly called Account Owner) and then the `owners` of the client's services that are not Completed, without repeats, as person chips. | `clientsView` |
| `/calendar`, `/contacts` | `CalendarPage`, `ContactsPage` (lazy) | `clientsView` |
| `/services` | `ServicesPage`: the engagements table with a service-type filter and search. Users with `contractsManage` open the **Service catalog** window (add and edit service types) and select an Agent cell to change the agents (stored as `owners`). | `servicesManage` |
| `/documents` | `DocumentsPage` | `confidentialDocs` |
| `/tasks` | `TasksPage` | `tasksManage` |
| `/files?place=` / `?folder=` | `FilesPage` → `components/files/FileBrowser.jsx`: places rail (a menu on phones), path, search, New folder, Upload files (drop files too; the files go one after another under one bar that fills once for all of them), and per item preview (images), download, share (`ShareDialog.jsx`), rename and delete. A banner lists who an open folder is shared with, in amber when a client company can see it. **Clients** lists a folder per client (`place=client:<id>`, then `sent:<id>`), and the rail keeps Clients selected inside them; the share dialog offers no client companies for items in a client folder. | Any staff role |
| `/communications` | `CommunicationsPage` (**Messages**) | `internalChat` |
| `/campaigns` | `CampaignsPage` (lazy) | `campaignsManage` |
| `/reservations` | `ReservationsPage` (lazy; **Consultations**) | `reservationsManage` |
| `/archive` | `ArchivePage` (lazy; **History**) | `historyView` |
| `/billing` | `BillingPage` (**Billing**) | `billingManage` |
| `/reports` | `ReportsPage`: all charts (see [Dashboards](#dashboards)) | `reportsExport` |
| `/users` | `UsersAccessPage` (**User accounts**). **Members** has two tabs: **Staff** (by name, filtered by role: All roles / each role, with counts) and **Portal logins** (client users by company, **Company admin** marked). Both search, with an empty state. **Access roles** shows each role's permissions as cards. | `userAdmin` |

**Contacts.** Each visible contact, including primary and read-only contacts, has Contact client. `lib/contactChannels.js` offers usable phone/SMS links and Email/Telegram composer buttons. `ContactMessageComposer.jsx` reads server sending options and sends only when the user submits. Email uses the saved email and configured Stalwart server; Telegram uses only the linked active subscriber. Company-scoped routes allow `communicationsManage` or `billingManage`, so Finance can send to assigned contacts without gaining company-chat access. `contact_messages` stores the actor, contact/company, destination, subject/body and status under a unique sender/request key. A durable Sending claim commits before provider delivery. Duplicate requests never call the provider again; definite refusals become Failed, confirmed acceptance Sent, and ambiguous provider/network outcomes Unknown. The composer locks an uncertain payload and uses GET status rather than resubmitting it. Settings/subscription errors are explained without returning credentials. A Client messages link remains limited to `communicationsManage` and opens `/communications?client=ID`. Phone/SMS still open device apps.

**Consultations.** `ReservationsPage` opens a consultation in a window (`?record=ID`). Changing the status (to Contacted, Scheduled, Converted or Closed) or the date of an open consultation adds **Let the client know** (`components/consultations/ConsultationUpdate.jsx`), and **Message client** adds it for a message written from scratch (`noticeKind` in `lib/consultationMessages.js` picks which). The panel is ticked by default and holds a ready-made message (`consultationMessage`) in the booking's language, or the workspace language for older bookings. It uses `translator(language)`, so it can differ from the screen's language, and dates come from fixed word tables (`appointmentLabel`), because some browsers have no Khmer date data. The text follows the template until edited; a new kind, date (for dated messages) or language writes it again. `useConsultationUpdate` holds the channel (Telegram when the person is connected, otherwise Email), the draft and the send, which uses the contact composer's request-ID rules: Failed gets a fresh request ID, and Sending/Unknown lock the text and offer **Check send status**. **Save and send** saves first (quietly), then sends; on Sent it closes with one toast. If the save worked but the send did not, the window stays open with the reason and the fields locked. When Helot cannot send (no mailbox settings, the person not on Telegram), the tick box is off and **Send it yourself** opens the text in the staff member's email app (`mailto:`) or SMS app (`sms:…?&body=`), or copies it. **Copy Telegram link** appears on the Telegram option while a bot is set and the person is not connected. **Updates sent** lists earlier sends with status, sender and Cambodia time, and each list row shows the latest one under the name. After booking, `AccessPage` sends the form's `language` and shows **Get updates on Telegram** when the response has a `telegramLink`.

**Staff calendar.** `CalendarPage` is shared by Administrator, Manager, Agent and Finance Employee accounts with `clientsView`; it consumes the role-scoped workspace snapshot and only requests Reservations when `reservationsManage` is allowed. It follows the client portal calendar layout: full-width month grid with leading/trailing days and colored event chips (colored dots on narrow screens), a type legend, and a month agenda grouped by date. Selecting a date narrows the agenda; clicking an adjacent-month day switches the month. Type, completed-event and GDT visibility filters apply to both the grid and agenda. Events are sorted by date before grouping, so each day forms one agenda group (and one React key). Agenda entries retain links to their source records or the official GDT schedule. The agenda is restricted to the visible month, and the selected date when one is active.

**Portal routes.** All are lazy. The portal pages except Settings, Calendar, and Messages are named exports of `pages/portal/PortalRecords.jsx`.

| Path | Page |
| --- | --- |
| `/portal` | `PortalOverviewPage`: the client **Dashboard** (see [Dashboards](#dashboards)) |
| `/portal/services` | `PortalServicesPage` (includes the `#documents` checklist anchor). **Request a service** opens `RequestServiceModal` (`pages/portal/PortalServiceRequests.jsx`), and **Your service requests** (`#requests`) lists each request with its status, the team's reply, and Cancel while waiting. The portal snapshot's `services` is the catalog without fees. |
| `/portal/services/:id` | `PortalServicePage` with `#progress` and `#documents` anchors |
| `/portal/calendar` | `PortalCalendarPage`: full-width month grid (leading and trailing days from the adjacent months) with colour-coded event chips per day (up to 3, then "+N more"; dots on phones), a legend, and an agenda below grouped by date. Selecting a day filters the agenda. Colours per event type are in `EVENT_STYLES`. Filters: event type and service. |
| `/portal/documents` | `PortalDocumentsPage`: one filter bar for its three groups; while it filters, empty groups are hidden |
| `/portal/files` | `PortalFilesPage` (**Files**): every file the client sent, with search, filters, review status and Download; below it **Shared with you**, a view-only `FileBrowser` of what staff shared with the company |
| `/portal/reports` | `PortalReportsPage`: published completed-task results, author/date, next steps and downloadable report attachments |
| `/portal/invoices` | `PortalInvoicesPage` (**Invoices**): company-issued invoices, line items, balances and receipts; invoice and receipt PDFs; invoice and receipt share links (`DocumentActions`); preview Pay with explicit confirmation when enabled by the server |
| `/portal/messages` | `PortalChatPage`: tabs **Shalom Solution team** (`PortalMessagesPage mode="portal"`) and **Colleagues** (`?view=colleagues`, `mode="colleagues"`), styled with `CommunicationsPage.css` |
| `/portal/archive` | `PortalArchivePage` (**History**): completed services, received documents, and a link to archived messages. Reached from **Completed services** on the Services page. |
| `/portal/settings` | `SettingsPage` |
| `/portal/*` | redirect to `/portal` |

Client-side guards only shape the UI. The API checks role and client scope on every request again (see `core-system/api/routes.py`).

### Roles and static data

- **`src/data/accessRoles.js`.** `ACCESS_ROLES` holds display metadata only: name, description, badge colours for Administrator, Manager, Agent, Finance Employee and User. `CrmContext` finds the entry whose `name` matches `activeUser.role` and builds `activeRole = { ...role, permissions: activeUser.permissions }`. The permission map always comes from the server. If the server sends a role name that is missing from this list, `activeRole` is undefined and every `Access` check fails closed.
- **Role-aware page controls.** Pages read `activeRole.permissions` to hide what a role cannot use, so no button leads to a 403. Clients **Export** needs `reportsExport`, and its row menu appears only with `clientsEdit` or `contractsManage`. Without `tasksAssign`, an Agent sees only their own tasks, so Tasks shows "Assigned to you", has no team-member filter, and its **List** view has no assignee or Remind column. Without `clientsAll`, the Services KPI reads "Across your assigned clients". Reports shows and exports pending documents only with `confidentialDocs`, deadlines and completed tasks only with `tasksManage`, and active services only with `servicesManage`. The staff Calendar offers only event types the role loads (`TYPE_ACCESS`); without `tasksManage` (Finance) its subtitle names invoices and tax deadlines.
- **`src/data/serviceCatalog.js`.** `SERVICE_CATALOG` lists the built-in service types. Only the public consultation form in `AccessPage` uses it. Custom and overridden service types come from the API in `services`.
- **`src/data/companyTypes.js`.** `COMPANY_TYPES` lists the company types on the public consultation form. The English name is saved as the reservation's `profession` and the new client's `businessType`; screens translate it. **Other** opens a text field instead. The API accepts any text.

### Layouts

**`components/layout/WorkspaceLayout.jsx` (staff)**

- **Sidebar.** Built from a static `navigation` array, filtered by `activeRole.permissions[access]` and grouped by `section`: **My work** (Dashboard, Tasks, Messages, Calendar, Files), **Clients** (Clients, Services, Documents, Consultations, Contacts) and **Business** (Billing, Reports, Campaigns, History, User accounts). A group with no visible link is not shown, so an Agent sees two groups and eight links. Settings is not in the sidebar: it is in the account menu.
  - On large screens it is a sticky `<aside>`.
  - Below `lg` it is a native `<dialog>` drawer opened with `showModal()`. `onCancel` (Escape) and a backdrop click close it, and focus returns to the menu button.
- **Global search** ("Search clients, tasks, invoices…"). Runs only in the browser, over the bootstrap arrays: clients, engagements, documents, tasks, communications, invoices.
  - It shows at most 8 results, and Enter opens the first.
  - Results deep-link with `?record=<id>` (documents, tasks, communications, billing) or `/services?progress=<id>`. Each page reads that parameter to open the matching record.
- **Reminders bell.** Shows two kinds of item:
  - tasks whose `assignee === activeUser.name` and that are due within 3 days or have `reminderSentAt` set;
  - communications whose `employee === activeUser.name` that have `reminderEnabled` and a follow-up due within 3 days.

  Assignment is matched by account **name**, not by ID.
- **Header.** Search, today's date, the reminders bell, and the account menu (name and role; Settings, Sign out). There is no breadcrumb: the page heading says where you are.
  - The popovers share one `panel` state. A `pointerdown` outside the header or Escape closes them.
- **Page remount.** `App.jsx` (`Workspace`) keys a plain `<div className="page-enter">` with `pageKey` **inside** the `Suspense` boundary. Navigation runs as a transition (React Router's default), so the page on screen stays until the next page's code is ready; then it goes at once and the new page fades in (`.page-enter`, 0.16 s), so two pages never show through each other. The "Opening your workspace…" placeholder only shows on the first page after sign-in. Before 0.1.5 the page sat in a React `<ViewTransition>` that cross-faded old and new pages, which flashed both on tab and folder clicks. `usePageKey` decides when a page starts afresh (remounts and resets its local state):
  - another path always restarts the page;
  - in the staff workspace, a push or back/forward that changes the query string restarts it too, because several pages read the query only when they open (`?record=`, `?progress=`, `?tab=`), so a search result for a record on the page you are on still opens it;
  - a **replace** keeps the page: a page tidying its own address (dropping `?record=` when a record closes) or a filter writing to it (Campaigns, Contacts). Before 0.1.3 these remounted the page, so the campaign search lost focus after every character and closing a record reset the page;
  - the parameters a page follows by itself never count (`FOLLOWED_PARAMS`): on `/communications` the messenger's `view`, `thread`, `chat`, `tab` and `client`, and on `/files` the `place` and `folder`. Choosing a messenger tab, a conversation or a folder keeps the page, so it does not blank and redraw or reload the inbox;
  - in the portal only the path counts.
  Both layouts scroll a new path to the top in a layout effect, before it is drawn (a link with a `#hash` keeps its place).
- **Toasts, the connection notice and modals.** The layout renders `<ConnectionNotice />` right after the header, the toast stack (`aria-live="polite"`, bottom right) and `<CrmModals />`. `PortalLayout` renders the notice and the toast stack the same way.
  - **The alert to set up two-step sign-in** (`TwoStepAlert.jsx`) is a slim bar between the notice and `<main>`, in both layouts, while `user.twoStep` is false. It links to `#two-step` in Settings and is not shown there. Closing it writes the account's id and the day to `localStorage` `helot-two-step-alert`, so it is back the next day (`lib/twoStep.js`). It does not follow sign-ins, because the Mini App signs in every time it opens. CSS hides it on pages with `.chat-page`, whose height is worked out from the screen. Both places that turn two-step sign-in on (`TwoStepSettings`, `SetupOffer`) call `refresh()`, so it goes at once.
  - The notice's holder (`.connection-notice` in `index.css`) is a zero-height sticky element at `top: 70px`, the header's height, with `display: flow-root` so the card's margin cannot shift the page. While the connection is lost, its card hangs 12px under the header, centred over the page beside the sidebar (26rem wide, full width less 16px a side on phones), and stays there as the page scrolls.
  - Layers: the notice is z-70, above dialogs (z-50), which open below it (see the `Modal` primitive). The header is z-30, raised to z-80 by `.workspace-toolbar:has(.workspace-popover)` while one of its popovers is open, so search results, reminders and the account menu draw over the notice.

**`components/layout/PortalLayout.jsx` (customer)**

- Eight fixed links, most used first: Dashboard (`end`), Services, Documents, Messages, Calendar, Invoices, Reports, Files. It uses the same `<dialog>` drawer pattern.
- The header shows `clients[0].companyName`. A portal account is linked to exactly one company.
- The header also has the account menu (avatar and name): the email, **Settings** (`/portal/settings`) and **Sign out** (disabled while `saving`). A `pointerdown` outside it or Escape closes it.
- It scrolls to the top on a route change unless there is a hash. Hash targets are handled by `PortalPanel` with `scrollIntoView`.
- It renders toasts but **does not render `CrmModals`**. The portal has no CRM modals.

Both layouts share the CSS classes `workspace-shell`, `workspace-sidebar`, `workspace-toolbar`, `workspace-main` and `skip-link` from `src/index.css`.

**Telegram Mini App mode.** When `lib/telegramWebApp.js` has launch data for the tab, `<html>` gets the `tg-app` class and both layouts render `components/layout/TelegramTabBar.jsx`: bottom tabs (portal: Dashboard, Services, Documents, Messages; staff: Dashboard, Tasks, Messages, Clients, filtered by permission) and Telegram's Back button on other pages. `--tg-tabbar-height` reserves space under `workspace-main`, and the messenger fits exactly above the tabs. Signing out calls `/telegram/app/unlink`.

### Dashboards

The staff and client dashboards share `components/dashboard/DashboardParts.jsx` (components) and `lib/dashboard.js` (helpers). The old separate management and agent overviews and their charts are gone: charts are on Reports.

- **Parts.** `DashboardHeader` (greeting and one summary line), `StatTiles` (a few linked numbers, with a note coloured `alert`, `good` or muted), `TodoPanel` (filter chips per group, then rows with a tone icon, title, detail and chip; 8 rows, then **Show all {n}**), `AgendaPanel` (the next items grouped by day, with a coloured dot per kind), and `Panel` / `PanelLink`. Tones and dots use classes that `appearance.css` maps for dark mode.
- **Helpers.** `greeting(t, name)` (morning, afternoon or evening in Cambodia time), `sortTodos` (overdue, then due today, then reviews, bills and requests, then due later; then by date), `dueTone(key, {overdue})` and `useDueChip()` ("Overdue", "Due today", "Due tomorrow" or a short date).
- **Staff (`pages/OverviewPage.jsx`).** One page that adapts to `activeRole.permissions`; every list uses the role-scoped bootstrap data, so each role sees only its own records.
  - **To do**, grouped as Tasks, Documents, Billing and Requests: overdue tasks (everyone's with `tasksAssign`, otherwise the user's own), the user's tasks due within 7 days, the user's follow-ups with a reminder due within 3 days, client uploads waiting for review (`clientSubmitted`), clients with completed services to bill (one row per client, linking `/billing?bill=`), draft bills, overdue invoices (one row per client, in cents), new consultations (`reservationsManage`), service requests (`contractsManage`) and company detail change requests (`clientsEdit`).
  - **Coming up** (14 days, leaving out anything already in To do): government tax deadlines, scheduled consultations, other tasks, documents due from clients, invoice due dates (`billingManage`) and contract ends (`servicesManage`).
  - **Key numbers.** With `clientsAll`: Active clients, Open tasks, Documents to collect, Unpaid invoices (with `billingManage`). Otherwise: My clients, My open tasks, Services in progress, Ready to bill, Unpaid invoices, as permissions allow.
  - **Recent activity** (5 entries, link to History) with `historyView`. **New task** (`tasksAssign`) and **New client** (`clientsEdit`) in the header.
- **Client (`PortalOverviewPage` in `pages/portal/PortalRecords.jsx`).** The plum header (the `banner` gradient) with the company name, greeting, "We need N things from you." and a gold **Message your team** button; tiles for Services in progress, Documents to send (note: how many are being checked) and Amount due (`/portal/invoices`, note: how many are overdue); **What we need from you** (the first 5 `needsUpload` documents with their upload buttons, and every invoice with a balance); **Coming up** (`upcomingPortalEvents` plus government tax deadlines for 14 days); **Your services** (4 cards); and **Consultation requests** (`#consultations`) when there are any.
- **Reports (`pages/ReportsPage.jsx`).** All charts, each shown only to roles that can use it, in a two-column grid where an odd last chart spans both columns: Clients by service type (`servicesManage`), New clients and services (new clients, plus service starts with `servicesManage`, from `activitySeries`), Tasks by status (`tasksManage`, every visible task by status, with the overdue count), Employee task progress (`tasksManage`) and Payment collection (`billingManage`). **Export summary** downloads the CSV summary.

### Data loading

#### Server calls: `src/lib/workspaceApi.js`

- **`requestWorkspace(path, method = 'GET', data, { signal, keepalive })`**
  - Sends `fetch(API_BASE + path)` with `credentials: 'same-origin'`. The HttpOnly session cookie is the only credential, and the browser has no token.
  - Non-GET requests send a JSON body.
  - On a non-2xx status or a body that is not JSON, it throws `Error(result.error || 'The workspace is unavailable…')` with `error.status` set.
  - A network failure surfaces as the native `TypeError`. Callers use that type to tell "server unreachable" apart from "server said no".
- **`backendIsAvailable(signal)`**
  - Calls `GET /health` with `no-store` and a 3 s timeout.
  - It counts as healthy only if `service === 'helot-crm'` and `status === 'ok'`. A proxy page that answers 200 still counts as down.

#### Polling and refresh sources

| Source | Endpoint | When |
| --- | --- | --- |
| `context/useBackendStatus.js` | `/health` | At mount (deferred with `setTimeout 0`), 5 s after each check ends (skipped while the tab is hidden), and on `focus`, `online`, `offline` and the tab becoming visible. Each new check aborts the previous one. It also exposes `checking`, `nextCheckAt`, `connectionLog`, `logConnection` and `checkCount`. |
| `CrmContext.refresh` | `/bootstrap` (8 s timeout) | At mount, every 30 s while a user is signed in and the tab is visible, on window `focus`, and when backend status goes from `offline` to `online` |
| `useChatResource` (messenger) | `/chat`, `/internal-chat`, `.../{id}` | Every 8 s while visible, and on `focus`. Each inbox and each open conversation polls on its own. |
| `lib/useWorkspaceData.js` | any GET path | Once per `path` change and on `reload()`. **It does not poll.** |

#### `context/CrmContext.jsx`

- **State.**
  - `workspace` holds the whole `/bootstrap` payload: `user`, `clients`, `services`, `engagements`, `documents`, `tasks`, `communications`, `invoices`, `users`, `rolePermissions`, `activities`, `reservations`.
  - It also holds `connection` (`loading` / `ready` / `unavailable`), `saving`, `toasts` and `modalState`.
- **Exposed values.** The context spreads every workspace array and adds:
  - `activeUser`, `activeRole`;
  - `staffUsers` (users whose role is not `User`);
  - status: `connection`, `backendStatus`, `checkBackend`, `checking`, `nextCheckAt`, `connectionLog`, `refresh`, `saving`;
  - toasts: `notify`, `dismissToast`;
  - modals: `openModal`, `closeModal`;
  - one named action per mutation.
- **Stale-response guard.** `revision` is a ref counter. `refresh` drops any response whose revision is no longer current. Mutations and `authenticate` bump the counter, so a bootstrap request started before a write cannot overwrite the result of that write.
- **One write at a time.** `change(path, method, dataFn, message)` sets `mutation.current`.
  - While it is set, other `change` calls return `null` at once, and `refresh` is skipped.
  - `dataFn` is an async thunk, so file encoding runs inside the guarded section and its errors become error toasts.
  - On success:
    - if the response looks like a full workspace (`result.user && Array.isArray(result.clients)`), it **replaces** the state;
    - an optional success toast is shown;
    - the result is returned.
  - On failure:
    - a 401 clears the session;
    - a `TypeError` sets `connection = 'unavailable'`;
    - an error toast is shown;
    - `null` is returned.

  Callers such as modals treat a truthy return value as success.
- **Actions.** Most are thin wrappers:
  - `add(module, data, msg)` sends `POST /{module}`.
  - `update(module, id, data, msg)` sends `PATCH /{module}/{id}`.
  - Examples: `addClient`, `updateEngagementProgress` (sends `PATCH /engagements/{id}/progress`), `recordPayment` (sends `POST /invoices/{id}/payments`), `sendTaskReminder`, `setFollowUpReminder`, `completeFollowUp`, `renewInvitation`.
- **Special actions.**
  - `addDocument`, `updateDocument`: run `filePayload(file)` and send `{ fileName, fileData }` along with the form.
  - `uploadPortalDocument(id, file)`: sends `POST /portal/documents/{id}`.
  - `downloadDocument(id)`: calls `GET /documents/{id}/attachment`, then `downloadFile`.
  - `updateOwnSettings`, `updateOwnPhoto`: send `PATCH /me/settings`. The photo is limited to 5 MB on the client.
  - `inviteUser`: refreshes after success.
  - `loginWithCredentials`, `acceptInvitation`: run `authenticate`, which posts to `/auth/login` or `/auth/accept` and stores the returned workspace.
  - `signOut`: posts to `/auth/logout`, then clears the session.
  - `submitReservation`: calls `request` directly, outside `change`, because the public form has no session. It returns the reservation with `telegramLink` added.
  - `updateReservation(id, changes, message = 'Consultation saved.')`: pass `message` null to save without a toast, when an update to the client follows.
- **Toast text.** Toast messages are English source strings. Layouts translate them at render time with `t(toast.message)`.
- **Fast Refresh.** `useCrm()` is exported from the same file as the provider, behind the repo's only `// eslint-disable-next-line react-refresh/only-export-components`.

#### `lib/useWorkspaceData.js`

Pages that need data outside bootstrap use this hook:

| Page | Path |
| --- | --- |
| Consultations (`ReservationsPage`), Dashboard and Calendar (with `reservationsManage`), History | `/reservations` |
| Dashboard and Calendar (staff and portal) | `/calendar/tax-deadlines` |
| Portal Dashboard and Invoices | `/portal/invoices` |
| Contacts | `/contacts` |
| Campaigns | `/campaigns...` |
| History (`ArchivePage`) | `/history`, paged with `?before=` |

Passing `null` as the path disables the fetch. This is how pages skip endpoints the role cannot call. The hook keys its result by `{ path, version }` and **computes** `loading` from that key instead of setting it in an effect, which keeps it within the react-hooks lint rules. On error it keeps the previous data for the same path. Writes on these pages call `requestWorkspace` directly and then `reload()`.

#### Other `lib/` helpers

- **`crmFiles.js`.**
  - `uploadFile(file, onProgress)`: streams 1 byte to 1 GB to `POST /api/uploads` with `XMLHttpRequest` (for progress) and resolves `{ uploadId, … }`. `filePayload(file, onProgress)` returns `{ uploadId }` for the attaching request. `inlineFilePayload(file)` is the base64 form, kept for profile photos.
  - Progress (`lib/uploadProgress.js`): the upload in progress is a small store outside React state, so a progress tick re-renders only the bars that show it (as `CrmContext` state, every tick re-rendered the whole workspace and the bars stuttered).
    - `startUpload(target, files)` returns `{ step(file), end() }`. `step` is called just before each file is sent and returns its progress callback. The percent counts bytes across all the files, so the bar fills once and stays up between files; only a new whole percent publishes. `end()` marks the upload `ended`, and it goes 240 ms later so its bar can close smoothly.
    - `target` is where the progress shows: `drive` (Files), `document-form` (the Add a document window), a document's ID (its details window, or the portal checklist row), the conversation's path (the messenger) or `report:<task id>`. `CrmContext.changeWithFile` streams the file inside the change and keeps the bar up until the record is saved; Files, the messenger and the task report call `startUpload` themselves.
    - `useUploadSpot(target)` marks a spot as on screen and returns its upload. While one is mounted, the corner card (`UploadProgress`, with the toasts) leaves that upload to it; `useUnspottedUpload` feeds the card, and an upload that ended in its spot never moves to the card (a window closing).
  - Progress UI (`components/ui/UploadProgress.jsx`):
    - `FileName` keeps a name on one line and drops its middle, not its end ("Quarterly_VAT_Reconcil…D_v12.pdf"), never splitting a letter from its marks or a Khmer subscript. The full name is in the tooltip and read whole by screen readers.
    - `UploadStatus` reads "2 of 3 · 45% uploaded"; hidden copies of the longest labels hold its width so nothing beside it shifts. `UploadTrack` is the `progressbar`: its fill slides with a transform, and a sheen runs across it at 100% ("Finishing upload…") while the server saves the file.
    - `UploadSpot` (Files, the portal checklist row on a line of its own, the task report) opens and closes its height smoothly; give it spacing as padding (`innerClassName`). `UploadField` is the dashed file box of the Add a document and document details windows; it shows the progress inside without changing size. The messenger shows it in the attachment row, and reuses an already uploaded file if sending needs a retry. The portal's upload button keeps one size and reads "Uploading…".
    - At 100% every bar shows "Finishing upload…" while the server saves the file.
  - `downloadFile(path)`: clicks an `<a>` pointing at the API path, so the browser's download manager streams the file. Nothing is held in memory.
  - `looksLikeImage(fileName)` and `imageBlob(path)`: the messenger previews PNG, JPEG, GIF, WebP, BMP and AVIF attachments up to 25 MB (`MAX_PREVIEW_BYTES`, using the message's `fileBytes`). The blob type comes from the file's magic bytes, so a renamed non-image is never rendered, and SVG is never shown inline.
- **`spreadsheet.js`** (loaded on first use). Writes and reads files without a library.
  - `xlsxBlob(sheets)`: an Excel workbook (zip written here, compressed with `CompressionStream`) with a bold frozen header row, filters, column widths, and real date (`yyyy-mm-dd`) and money (`#,##0.00`) cells. `csvBlob(sheet)`: UTF-8 with BOM and CRLF; text starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'` so spreadsheet programs do not run it as a formula. `downloadBlob`.
  - `readSpreadsheet(file)`: up to 10 MB. An .xlsx is unzipped with `DecompressionStream` and its first sheet read (shared strings, date-formatted cells as `YYYY-MM-DD`, at most 200 columns, any DOCTYPE refused); older .xls or password-protected files get a message to save as .xlsx or CSV. A CSV may be UTF-8, UTF-16 or Windows-1252, separated by commas, semicolons or tabs, and a leading `'` added by the export is removed. Returns `{headers, rows: [{line, cells}]}` without empty rows, or throws `SpreadsheetError`.
- **`dataTransfer.js`.** `EXPORTS` (columns per page; Billing has Invoices and Payments sheets), `exportFile`, `IMPORTS` (fields with headers, aliases, hints and options), `mapColumns`, `importMessage`, `listText` ("A, B, and C" in the reader's language where the browser knows it) and `templateFile`. Headers stay English so an exported file can be imported again; import also accepts aliases and translated headers.
- **`telegramWebApp.js`.** Reads `tgWebAppData` from the URL hash on `/tg`, keeps it in `sessionStorage` for the tab, and talks to the Telegram app through its documented web events (ready, expand, header and background colours, Back button, vertical swipes off) without loading Telegram's script.
- **`dates.js`.** All business dates use `Asia/Phnom_Penh`.
  - `dateKey` turns ISO `YYYY-MM-DD` or `DD Mon YYYY` labels into ISO.
  - `todayKey(offset)`, `dateLabel`, `dueWithin`.
  - `reportingRange` and `activitySeries` (monthly buckets, yearly once more than 24 months) feed the charts.
- **`portalRecords.js`.**
  - `portalEvents` combines service contract dates, milestone due and completion dates, outstanding document deadlines, and scheduled consultations. It uses only records from the signed-in company’s portal workspace.
  - `upcomingPortalEvents` keeps dates from today onward and skips completed items and submitted documents.

### Modals

- **Opening.** Any staff page calls `openModal(type, payload)`, which sets `modalState`. `<CrmModals />` in `components/modals/CrmModals.jsx` is mounted once in `WorkspaceLayout`.
- **Rendering.**
  1. Look up `MODAL_PERMISSIONS[type]`. If the role lacks that permission, render nothing. Examples: `newClient`/`editClient` need `clientsEdit`, `addService` needs `contractsManage`, `uploadDocument` needs `confidentialDocs`, `createTask` needs `tasksAssign`, `logInteraction` needs `communicationsManage`, invoices need `billingManage`, members need `userAdmin`.
  2. Otherwise `switch` on the type and render the modal component. Each modal has a `key` taken from the payload ID, so opening it for a different record starts with fresh form state.
- **Saving.** Each modal keeps its own form state, calls one context action, and runs `closeModal()` only when the action returns a truthy value. On failure the modal stays open with an error toast.
- **The `Modal` primitive** (`components/ui/Primitives.jsx`).
  - `role="dialog"`, `aria-modal`, and `aria-labelledby` pointing at the title.
  - Locks body scroll and focuses the first field on the next animation frame.
  - Traps Tab and Shift+Tab, and closes on Escape and on a backdrop click.
  - Returns focus to the element that was focused before it opened.
  - Keeps clear of the connection notice. While the notice shows, it sets `--connection-notice-bottom` on `<html>`. The backdrop (`.modal-overlay`) pads its top to that + 12px, and the dialog's height is capped to the space left (`max-h-[min(90vh,100%)]`), so the dialog opens below the notice with its close button in view. Otherwise dialogs sit where they always did.
- **Other modals.** Some pages use `Modal` directly. `ServiceProgressModal` in `components/ui/ServiceProgress.jsx` and the interaction detail in `CommunicationsPage` are examples.

### Shared UI primitives

`components/ui/Primitives.jsx` provides:

- `StatusBadge`, with colours from `STATUS_STYLES` keyed by the English status label;
- `StatusSelect`, `StatusChoice`;
- `KpiCard`, with the icon chosen from a short code in `KPI_ICONS`;
- `KpiRow` (four cards a row on wide screens, two on phones, where `KpiCard` hides its icon);
- `Card`, `CardHeader` (heading, description and controls; an `id` for `aria-labelledby`), `Toolbar` (search and filters with a result count on the right) and `Pagination`;
- `SegmentedTabs` (`role="tablist"`, `aria-selected`): views inside one card, such as Billing's **Clients to collect** / **All invoices** / **Receipts**, User accounts' **Staff** / **Portal logins** and the portal's **Invoices** / **Receipts**;
- `AvatarMonogram`, `SearchInput`, `FilterSelect`, `PageHeader`, `Modal`, `PrimaryButton`, `SecondaryButton`.

**List filters.** Three parts, used by every staff list except Campaigns (its own, same look) and by the client portal's lists:

- `lib/listFilters.js` defines each list's filters: `key` (the query parameter), `label`, `any`, and `options` of `{ value, label, test(row) }`. `main` ones sit beside the search, the others under **More filters**; `toggle` is a button. Filters read from the rows need two different values; a filter without options is not drawn, which is also how a role loses the ones whose records it never receives. `happened()` and `due()` give every past and future date filter the same choices.
- `lib/useListFilters.js` keeps the search (`q`), filters and `page` in the page address, with its #section and router state, and returns `matches(row, texts)`. Changing one drops `page`. `withoutParams(...keys)` tidies the address when a record closes without losing the filters, so do not call `setParams({})` on these pages. Lists sharing a page pass a `prefix` for their names (`activity-` in History; `doc-` and `request-` on the portal's Services). `local: true` keeps everything in component state, for windows and Settings (colleagues, shared links, Telegram subscribers, drafts), which show filters only when `worthFiltering(rows)`: more than five. Apply `matches` only to the rows its definitions were made for.
- `components/ui/FilterBar.jsx` draws them; `MainFilters` is the same without a toolbar, for the calendar. The panel's columns follow its container's width.

A filter key must not match a parameter that opens a record (`record`, `progress`, `bill`, `draft`, `serviceRequest`): Services uses `steps` for its Progress filter. An unknown value in the address is ignored. Files keeps its type and search in component state, per folder.

**Page layout.** Staff pages are built the same way, top to bottom: `PageHeader` (the `text-2xl font-semibold` title, one line saying what the page is for, and its actions on the right), an optional `KpiRow`, then cards. A list's card has a `CardHeader` and/or a `Toolbar`, then a `data-table` and `Pagination`. Section headings are `text-base font-semibold`. Cards are `rounded-2xl` (12 px) with `shadow-card`, fields and tiles 10 px, buttons `rounded-lg` (8 px); a page's sections are `space-y-6` apart. Labels, headings, table headers and options are in sentence case. Lists are sorted for reading: activity, invoices, consultations and history newest first, people and companies by name (contacts by company, the primary contact first). A page shows its "Loading…" line only while it has nothing to show (`loading && !data`): `useWorkspaceData` keeps the last answer on screen while it refreshes, so a refresh never blanks the page. The staff calendar's **Dates this month** shows the first 12 dates, with **Show all** for the rest.

`components/ui/RowMenu.jsx` is a row's "more actions" menu (Clients, Documents). It is fixed to the window, so a table's `overflow-x-auto` box cannot clip it. It opens upward near the bottom of the screen and closes on a choice, an outside click, Escape, scroll, or resize.

**Tables.** Record tables share one look from `.data-table` in `index.css` (in `@layer components`, so a utility class on a cell still wins): header and cell padding, 12 px muted sentence-case headers, row lines and hover, and the column classes `cell-check` (selection, with `SelectAllCheck` in its header), `cell-num` (right-aligned, tabular digits) and `cell-actions`. A total row starts with `<th scope="row">`. The table is `position: relative`, so its screen-reader-only header labels cannot widen the page.

**Tables on small screens.** Data tables keep the first column and actions at every width and hide secondary columns with `hidden sm:table-cell` (or `md`/`lg`/`xl`). The hidden values appear as small lines in the first cell (`sm:hidden`, `md:hidden`, …), so phones show a readable row without sideways scrolling; on Clients and User accounts the status badge moves there too. Under 640 px the cells pad 10 px (16 px at the table's edges), leaving the first column room for a name. Tables that follow this: Clients, Contacts, Services, Documents, Billing (both views), Consultations, Campaigns, History, User accounts, the Tasks list, and client detail Services, Documents and Billing. In Billing's **Clients to collect**, the action buttons also move into the client cell on phones.

`components/ui/DataCharts.jsx` (`TimeCountChart`, `CountRows`, `CollectionChart`, `ChartLegend`) draws zero-based bar charts with plain DOM elements. The visual chart is `aria-hidden`. A `<details>` "View chart data" table gives the same numbers as text.

### Messenger architecture

One component tree, `pages/portal/PortalMessagesPage.jsx`, serves four modes:

| `mode` | Mounted by | API base | Recipient | Archive |
| --- | --- | --- | --- | --- |
| `portal` | `/portal/messages` | `/chat` | the user's company (`clients[0]`) | Open / Ended filter; **Start conversation** when no conversation is open, and **Start a new conversation** under an ended one |
| `client` | `CommunicationsPage`, Client messages tab | `/chat` | **New chat** window (`NewChatDialog`): searchable client list (name, code, ID) and optional topic | Open / Ended filter, End conversation / Reopen conversation |
| `internal` | `CommunicationsPage`, Internal messages tab | `/internal-chat` | **New chat** window with staff from `inbox.data.members` (name, department) | Open / Ended filter, End conversation / Reopen conversation |
| `colleagues` | `PortalChatPage`, Colleagues tab | `/internal-chat` | colleague picker from `inbox.data.members` (same company) | none |

- **End and New chat** (staff modes). The header button ends or reopens the conversation and applies the server's thread at once. An ended conversation shows "{name} ended this conversation · time" at the end of the transcript and a footer with **Reopen conversation** and **Start a new conversation** (New chat with the same client or colleague preselected) instead of the composer. The inbox shows each thread's topic, or "Started {date}" when there are several threads with the same person. A `?client=ID` link opens that client's open conversation, or the New chat window for that client when none is open; cancelling removes the parameter.

**`pages/CommunicationsPage.jsx`**

- `canMessageClients = activeRole.permissions.communicationsManage`.
- Three `<Link>` tabs inside a `<nav>`, marked with `aria-current="page"`:

  | Tab | URL |
  | --- | --- |
  | Client messages | `/communications` |
  | Team messages | `?view=internal` |
  | Call & meeting notes | `?view=log` or any `?record=` |

- Roles without `communicationsManage` see only Team messages, with no tabs. Finance Employee has `internalChat` but not `communicationsManage`.
- The tabs element is passed into the messenger as the `tabs` prop so it shares the messenger's toolbar row.
- The messenger is lazy-loaded and keyed by mode, so switching tabs remounts it.
- The page sets `data-channel="client|internal"`. `CommunicationsPage.css` uses it to switch the `--chat-*` colour variables between palette tokens: brand plum for client, teal for internal.

**Layout**

- `useViewportHeight` sizes `.chat-shell` to fill the window below its top offset, with a minimum of 480 px. `.workspace-main:has(.chat-page)` removes the page padding so the messenger runs edge to edge.
- The inbox is on the left (`lg:w-80`, `xl:w-96`) and the conversation on the right.
- Below 1024 px only one pane shows. The URL decides which one: a `thread` parameter means the conversation is open.

**URL state** (`useSearchParams`)

- `tab=open|archive` (not used for internal), `thread=<id>`, and `client=<id>`. The `client` parameter lets a client link preselect a company in client mode, and it opens or creates that company's thread.
- Opening a thread from the list **pushes** a history entry with `state.openedConversation`. Every other change replaces the current entry.
- The Back button calls `navigate(-1)` when the user arrived by opening a thread, so the system back gesture and the Back button behave the same way. Otherwise Back strips `thread` and `client` from the URL.
- On small screens focus moves with the view: to `#chat-conversation-heading`, or back to the thread button that was last open (`[data-thread-id]`).

**Data**

- `useChatResource(path, conversation)` loads the inbox or one conversation, polls it, and aborts on unmount.
- When a poll result overlaps the messages already loaded, the two lists are merged by `id`, sorted by `createdAt`, and the older pagination cursor `nextBefore` is kept. If there is no overlap, the result replaces the list.
- A 401 triggers a context `refresh`, which sends the user to login. A 401, 403 or 404 clears the data.
- "Load earlier messages" calls `GET {path}?before=<nextBefore>`.
- A newly created thread (`freshThread`) is placed at the top of the inbox until the next poll includes it.
- `Conversation` is keyed by `selected.id`, so each thread gets fresh composer state.
- A message is the user's own if `message.own` says so. Without that field, the page falls back to comparing `senderType` (`customer` in the portal, otherwise `staff`).
- Times are formatted with `Intl.DateTimeFormat(language, { timeZone: 'Asia/Phnom_Penh' })`.

**Sending**

- `send()` posts to `{path}/messages` with `{ body, requestId, replyToId, fileName?, fileData? }`.
- `requestId` is a `crypto.randomUUID()` kept in `draftId`. It survives a failed send, so a retry is deduplicated on the server. Any edit to the body, the attachment or the reply target resets it.
- The posted message is merged into the list right away, then the conversation reloads.
- The 5000-character limit (`MAX_MESSAGE`) applies to the stored markup, the same limit the server enforces. Over the limit, the Send button is disabled and a status line says so.

**Replies**

- Each message has a "Reply to {sender}" button, shown only while composing is allowed.
- `replyTo` stores `{ id, senderName, body: plainText(body).slice(0,160), fileName }`.
- The composer shows the quote above the editor. Escape in the editor, or the X button, cancels the reply.
- A sent message shows its `replyTo` quote. When the original message is loaded, clicking the quote calls `jumpTo`, which:
  - runs `scrollIntoView`, smooth unless `prefers-reduced-motion`;
  - focuses the `<article tabIndex=-1>`;
  - sets `data-highlighted` for 1.6 s.
- The server requires `replyToId` to name a message in the same thread.

**Autosaved drafts**

- **Restore.** The saved draft is loaded once, when the first conversation response arrives. This happens through a guarded `setState` during render (`draftLoaded`), not in an effect. Later polls must never overwrite text the user is typing.
- **Autosave.**
  - Runs when the body or reply target differs from `savedDraft`, composing is allowed, and the body is within the limit.
  - It saves 900 ms after typing stops, or 5 s after a failed save.
  - It calls `PUT {path}/draft` with `{ body, replyToId }`.
- **Flush on leave.** Pending changes are saved with `keepalive: true` on `visibilitychange` to hidden, on `pagehide`, and when the conversation unmounts.
- **Ordering.** Draft saves run one after another on a promise queue (`saveQueue`). `send()` and `toggleArchive()` wait for the queue to drain before they make their request, and `sending.current` blocks new saves. Together these make sure a late draft save cannot recreate a draft the server deleted when the message was sent.
- **Clearing.** An empty body with no reply target deletes the draft on the server (`{ draft: null }`). Clearing the editor therefore discards the draft.
- **Draft labels.** The inbox shows "Draft: …" from `thread.draft`. After every save the inbox reloads through `onDraftChanged`.
- **Non-composable threads.** When the thread is archived or the recipient is gone, the saved draft is shown with a "Discard draft" button.
- **Attachments are never part of a draft.** The UI says so whenever a file is attached.

```mermaid
sequenceDiagram
  participant E as MessageEditor
  participant C as Conversation
  participant API as /api/chat/{id}
  E->>C: onChange(markup)
  C->>C: debounce 900 ms → saveQueue.then(PUT /draft)
  Note over C: user presses Send
  C->>C: sending=true, drop pending draft
  C->>C: await saveQueue
  C->>API: POST /messages {body, requestId, replyToId}
  API-->>C: message (server deletes sender's draft)
```

**Inline images.** `components/chat/ChatImage.jsx` renders image attachments inside the message bubble. It loads the attachment when it scrolls into view, keeps the newest message in view when it finishes loading, opens full size in a `Modal` with Download, and revokes its blob URL on unmount. The download link stays under every attachment. The composer previews a picked image.

### MessageEditor, the stored format, and RichText

**Stored format** (`src/lib/richText.js`). The API stores plain text only. Formatting is a small markup language inside the message body.

- **Marker.** A formatted body starts with `RICH_MARKER = '\u2063'`, an invisible separator. Bodies without it, including every message sent before this feature existed, are shown verbatim with `whitespace-pre-wrap`.
- **Blocks.** Each line is one block:

  | Line prefix | Block |
  | --- | --- |
  | `# ` | title |
  | `## ` | subtitle |
  | `> ` | quoted line. Its content is parsed as blocks again, and nesting deeper than 3 levels is treated as text. |
  | `- ` | bullet |
  | `N. ` (1–9 digits) | numbered item. The first number becomes `start`. |
  | empty line | gap |
  | anything else | paragraph line |

  Consecutive lines of the same kind group together.
- **Inline styles.** Each style uses one toggle character: `*bold*`, `_italic_`, `+underline+`, `~strike~`, `` `code` ``, and `[label](href)`. Label scanning stops after 1000 characters.
- **Escapes.** `\n` is a line break inside a block. A backslash before any ASCII punctuation keeps the character literal.
- **Serializer.**
  - Escapes every literal `\ * _ + ~ ` [ ]` and escapes line starts that look like block prefixes.
  - Percent-encodes `(`, `)` and spaces in link addresses.
  - Closes and reopens marks around line breaks.

  Because of this, adjacent styles round-trip, including in Khmer and Chinese text that has no spaces.
- **Parser.** A single linear pass with a stack of marks. Closing a mark reopens the marks that were opened inside it.

**Exports from `richText.js`**

| Function | Purpose |
| --- | --- |
| `isRich` | test for the marker |
| `parseRich(body)` | block tree, or `null` for legacy bodies |
| `parseInline` | inline nodes |
| `plainText(body)` | text for previews, quotes and the inbox. It also repairs a link that the server's 160-character `lastMessage` snippet cut in half. |
| `toEditorHtml(body)` | HTML for the editor, built only from escaped text and a fixed tag set |
| `serializeEditor(root)` | editor DOM to markup. Returns `''` when there is nothing to send. |
| `safeHref` | link check (see Safety rules) |

**`components/chat/MessageEditor.jsx`**

- **Editing surface.** A `contentEditable` `div` with `role="textbox"` and `aria-multiline`, driven by `document.execCommand`.
  - Every `input` serializes the DOM and calls `onChange(markup)`.
  - `initialValue` goes into a ref and is applied once in `useLayoutEffect`.
  - The parent controls the editor through the ref handle `{ focus(), setContent(markup) }`. `send()` calls `setContent('')`.
- **Toolbar.** `role="toolbar"`, one tab stop, roving tabindex. Arrow keys, Home and End move between buttons. Each button has `aria-pressed`, which tracks the selection through `selectionchange` and `queryCommandState`.

  | Group | Buttons |
  | --- | --- |
  | Inline | Bold (Ctrl/⌘+B), Italic, Underline, Strikethrough |
  | Block | Title (`h3`), Subtitle (`h4`), Bulleted list, Numbered list, Quote |
  | Other | Inline code, Link (Ctrl/⌘+K), Clear formatting |

- **Keys.**
  - Ctrl/⌘+Enter sends.
  - Enter on an empty quoted line leaves the quote (`leaveEmptyQuote` / `liftLine`).
  - Escape calls `onEscape`, which cancels the reply.
  - Key handling is skipped during IME composition.
- **Link panel.**
  - It is a `role="group"`, deliberately not a `<form>`, because a nested form would submit the message form.
  - It saves the selection range before opening and restores it after.
  - Input is normalised to `https://…` or `mailto:` and checked with `safeHref`.
  - It can edit or remove an existing link.

**`components/chat/RichText.jsx`**

- A `memo` component that parses with `useMemo(parseRich)` and maps nodes to React elements.
- Titles render as `p.rich-title` / `p.rich-subtitle`, not as headings, so messages do not break the page outline.
- Links render with `target="_blank" rel="noopener noreferrer nofollow"`.

**Safety rules (invariants)**

1. No HTML is ever stored, and the renderer never uses `dangerouslySetInnerHTML`. The only `innerHTML` writes in the app are the two in `MessageEditor`. Both use `toEditorHtml`, which escapes all text and emits only `div`, `br`, `h3`, `h4`, `ul`, `ol`, `li`, `blockquote`, `b`, `i`, `u`, `s`, `code` and `a`.
2. `safeHref` accepts only `https?://<no whitespace>` or `mailto:<addr>`. Links that fail the check are dropped by the parser, the serializer and the editor.
3. Paste inserts `text/plain` only, and drop is blocked, so markup from other sources cannot get into a message.
4. The serializer understands a fixed set of tags and inline styles. Any other element contributes only its text.
5. Every preview, quote and inbox snippet goes through `plainText`. Raw markup is never shown.

### Service requests

1. A portal customer selects **Request a service**, picks a catalog service (the documents it usually needs are shown) and may add a note. `requestService` sends `POST /portal/service-requests`.
2. Staff with `contractsManage` see waiting requests in the **Service requests** panel at the top of `/services` and in the reminders bell.
3. **Assign service** opens the engagement form with the client fixed and the requested service selected, plus an optional reply. Saving creates the engagement and marks the request Approved in the same transaction. **Decline** asks for an optional reply.
4. The customer sees the status (Waiting for reply, Approved, Declined, Cancelled) and the reply on their Services page. An approved service appears under Open services.

### Files (My files, team folders, client folders and sharing)

- **Spaces.** Each staff member has **My files** (`user:<id>`); each staff role has a team folder (`role:Administrator`, `role:Manager`, `role:Agent`, `role:Finance Employee`, shown as Administrators, Managers, Agents, Finance); **All staff** (`team`) is everyone's; each client company has a folder (`client:<id>`), listed under **Clients**. Administrators see every role folder, and under **Former members** the My files of deleted accounts. Portal accounts have no space of their own.
- **Access** (`drive._rights`, from the item and every folder above it):
  - My files: the owner does everything; nobody else sees them unless shared (Administrators included, until the account is deleted).
  - Team folders: members view, upload and create folders; people rename, delete and share what they added; Administrators manage everything there.
  - Shares: `view` opens and downloads; `edit` also adds files and folders inside, and people rename or delete what they added. Only the owner shares further. Sharing a folder shares everything in it, including files added later.
  - Client companies (`client` shares) only ever view, from the portal; they never see who else has an item.
  - Client folders: staff who work with the client (`Viewer.client_ids`, the same `_visible_clients` scope as everywhere else: every client for Administrators and Managers, assigned clients for Agents and Finance) use it like a team folder. The company's portal accounts see all of it, view only, at the top of **Shared with you**. Items in it are never shared with client companies (the folder already reaches its own company, and another company must never see it). Everything in the folder of a deleted client is hidden from everyone, shares included (`drive._gone`).
  - **Sent by the client** (`sent:<id>`): `repository.customer_files`, the same list as the portal's own Files page, filtered by role: checklist uploads with `confidentialDocs`, message attachments with `communicationsManage`. Finance sees neither, so its client folders have no Sent by the client. Read only; files download through `/api/drive/sent/…`.
  - **Invoices and receipts** (`billing`, and `billing:<id>` inside a client folder when it has any): `billing_files.listing`, for roles with `billingManage` and only their clients; the portal never lists them. A row is added by a staff download (`GET …/document`, `GET …/receipts/{id}`), a PDF from `POST /api/invoices/documents/pdf`, or a share link made by staff or the company; a company downloading its own PDF adds nothing. Nothing is copied: every download prints the live record, so the file and the link cannot go out of date. The signer's approval covers what the document said at signing, so when its fingerprint (`_digest`: amounts, payments, client details; not being overdue) differs, the PDF, the shared page and the list say "Updated after signing". Signing again replaces the signature. The Files list and the shared page ask again when the browser tab becomes visible (`useWorkspaceData` `live`, `SharedDocumentPage`).
- **Shared by link** (`links`, staff): `_linked` lists files with a working link that the viewer may share, plus `billing_files.listing` entries with a link for `billingManage`, newest link first. `link` is on an item only for people who may stop it. Bulk **Stop sharing** (`file-links` in `listActions.js`) stops links and never deletes files.
- **Order.** Newest first by `updated_at`, folders before files (`drive.NEWEST`); **Shared with me** by when it was shared; **Clients** by company name.
- **Shared with me** lists the highest shared item in each chain that the viewer does not already reach through their own spaces, with who shared it and when.
- **Nothing is removed.** Deleting marks `drive_items`; removing a share marks `drive_shares`. Client share changes write "shared a file/folder with" / "stopped sharing … with" to that client's activity, and so do changes in a client folder: "added a file/folder for" and "removed a file/folder for", with `<company> · <name>`.

### Import and export

- **Where.** One button, `components/transfer/TransferMenu.jsx`, on Clients, Contacts, Services, Tasks, Billing and Consultations. Its menu lists the exports for roles with `reportsExport` (Administrator, Manager, Finance Employee), each seeing only the records it can see: Excel, a CSV per sheet, and PDF. Below them it lists the import for roles that may add the page's records: Clients (`clientsEdit`), Contacts (`contactsManage`), Services (`contractsManage`) and Tasks (`tasksAssign`), so Administrators and Managers. The button reads **Import / Export**, **Export** or **Import** to match. With import alone it opens the import window at once, and with neither (Agents) it is not shown. `ExportDialog.jsx` and `ImportDialog.jsx` load on first use. The menu is a `role="menu"` with arrow, Home, End, Escape and Tab keys, and it opens upwards when there is no room below.
- **Export window** (`ExportDialog.jsx`). Choosing a format opens it with a copy of the rows the page shows after its search and filters; Billing offers every issued invoice and payment the viewer can see. The window has three parts:
  - **Format**: Excel, CSV or PDF. For Billing CSV, **Table** chooses Invoices or Payments.
  - **Rows**: every row is ticked at first. Search, **Select all** and **Clear** act on the rows that match, and the list shows the first 300. On Billing the rows are invoices, and their payments follow them.
  - **Columns**: one group per sheet, so Billing's PDF and workbook have Invoices and Payments groups.
  Download is disabled, with the reason shown, when no row or column is chosen or a PDF would pass 1,000 rows. Files are named `helot-<kind>-<YYYY-MM-DD>.xlsx`, `.csv` or `.pdf`. Excel and CSV are made in the browser (`exportFile` in `lib/dataTransfer.js`, `lib/spreadsheet.js`) with English headers, so they import again.
- **PDF.** The browser sends the chosen table as the page shows it, in the reader's language, to `POST /api/exports/pdf`. `pdfRequest` in `lib/dataTransfer.js` formats dates with `formatDate`, amounts with `formatMoney`, and translates statuses, Yes/No and headers. `crm/export_documents.py` checks the request and prints `crm/document_assets/export.html` through `crm/printing.py`. The letterhead carries the logo, the title, and who exported how many rows when. The footer shows the title and "page / pages". The header row repeats on every page, and rows never split.
  - **Measuring.** Column widths come from the text, using character widths read from the bundled Noto fonts with fontTools (`_advances`, `_span`). `_measure` gives each column its longest word, its longest text and its longest unbroken word. IDs, phone and invoice numbers (`keep` columns, sent as `wrap: false`), dates and amounts count as one word.
  - **Balancing.** `_balance` spreads long text over a few lines in every column rather than many in one, and it keeps every word whole when all of them fit; words over 13 em, such as long email addresses, otherwise wrap.
  - **Page and size.** `layout` chooses A4 portrait at 9 pt when every cell fits on one line. Otherwise it chooses landscape at the largest size from 9 down to 6 pt at which rows need at most two lines and no word breaks, then at which rows need at most two lines, then at the size needing the fewest lines.
  - **Khmer and Chinese.** Khmer has no spaces between words, so `_breakable` puts a zero-width space before each Khmer letter cluster that carries a vowel. Lines then wrap between syllables, never between a letter and the one written under it. Chinese wraps between characters.
  - **Cost.** Printing takes about 1 ms a cell: 1,000 rows by 12 columns take 12–21 seconds, which is why a PDF holds 1,000 rows.
- **Import.**
  1. Choose or drop a file, or download the Excel or CSV template. The window lists the columns, which are required, and what an empty cell means.
  2. The browser reads the first sheet, matches the first row to fields (other columns are named as not imported), and sends the rows with `commit: false`. A missing required column, an empty file, more than 2,000 rows, or a request over 13 MB (below the server's 14 MB cap) is explained before anything is sent.
  3. The review shows Ready to import, Already in the CRM and Need fixing, with a message per row, problems first, and the import's options.
  4. **Import N rows** sends `commit: true`. The server checks every row again and adds only the ready ones in one transaction. The toast says how many were added and how many were not, and the page reloads its data.
- **Round trip.** Importing an exported file adds nothing: the ID columns and the duplicate rules match every row.
- **Renamed column.** The Clients file calls the client's agent (`assignedManager`) **Agent**. The import still accepts **Account owner** (older exports), **Owner** and **Manager** for it.

### Pictures and logos

- **Where they show.** `AvatarMonogram` takes `src`: a `data:` URL (the signed-in user's own picture from `settings.profilePhoto`) or an API path (`/photos/...`). `lib/avatars.js` fetches each versioned path once per page load with `imageBlob` (bytes sniffed as an image), shares one blob URL across every avatar, and falls back to initials. The avatar renders as a `<span>`, so it is valid inside paragraphs and chips. `PersonChip` is a name with an `xs` avatar.
- **Account pictures** appear in User accounts, the client Users tab, task cards and the Team List, service agents (Services and the client page), the Dashboard's Recent activity and History, and next to the sender in every messenger (`messages[].senderPhoto`, joined in `chat._message_select`).
- **Company logos** appear in the Clients list, the client page header, Call & meeting notes, and the portal header. `LogoPicker` (Upload / Change / Remove, saved at once) sits in staff **Edit details** and portal **Settings → Company details**.

### Company details from the portal

1. Portal **Settings → Company details** (`PortalCompanyDetails.jsx`, field definitions in `lib/companyDetails.js`) shows the company's details. Legal fields show the waiting value when a request exists, marked "Waiting for review".
2. Saving sends only the changed fields with `updateCompanyProfile` (`PATCH /portal/company`). The button reads **Save and send for review** when a legal field differs from the record.
3. Staff with `clientsEdit` see a **Company detail change requested** card above the client page tabs (`ClientProfileRequest.jsx`, Field / Current / Requested), an **Update requested** badge in the Clients list and a **Company update** entry in the reminders bell. **Approve changes** applies the request; **Decline** takes an optional reply.
4. The customer sees the waiting request (with **Withdraw request**), or the last answer: approved, or declined with the reply.

### Portal document upload

`PortalRecords.jsx` derives two predicates from bootstrap `documents`:

- `needsUpload`: status is not `Received` and `submitted` is false.
- `isSubmitted`: status is not `Received` and `submitted` is true.

The server sets `submitted` while a customer upload is waiting for staff review. A staff rejection (Missing) clears it, so the item goes back to "To upload".

| Surface | Contents |
| --- | --- |
| `/portal/documents` | KPI cards plus three panels: To upload, Awaiting review, Received documents |
| `/portal` Dashboard | "Documents to send" tile, counting only `needsUpload`, with a note for the number being checked. **What we need from you** lists the first 5 with their upload buttons. |
| `/portal/services` `#documents`, `/portal/services/:id` | Checklists. The detail page filters by `engagementId`. |

**Upload flow (`DocumentUpload`)**

1. A visible button triggers a hidden `<input type=file>` that is `aria-hidden` with `tabIndex=-1`. The button label is "Upload file", or "Replace file" when `submitted` is true. Its `aria-label` also includes the document name.
2. The input is reset right away so the same file can be chosen again.
3. The component calls `uploadPortalDocument(document.id, file)`. That runs `change('POST', '/portal/documents/{id}', filePayload(file))`, so the file goes through the 10 MB check and is sent as base64 JSON.
4. The server returns the customer's full access snapshot, and `change` replaces the workspace with it. The item moves to Awaiting review with its file name and a "Submitted" badge. The success toast reads "Document uploaded. Our team will review it shortly."

All upload buttons are disabled while `saving` is true, because `change` allows one write at a time. Customers cannot download stored checklist files. "Send a file securely" links go to Messages instead.

On the staff side, `DocumentsPage` shows a "Client upload" badge when `doc.clientSubmitted` is set and the status is not `Received`.

### Localization

- **Files.**
  - `src/locales/language.js`: `languages`, `translator`, `localizedDate`, `useLanguage`, and on-demand loading: `loadLanguage` (one shared download per language, retried after a failure), `languageReady`, `useLanguageReady` (renders again when the words arrive) and `preferredLanguage`. These are kept apart from the provider component so the file stays compatible with react-refresh.
  - The language store, also in `language.js`: `rememberLanguage` and `useBrowserLanguage` (this browser's language, `helot-language`), `chooseLanguage` and `useLanguageChoice` (a choice shown while it saves).
  - `LanguageProvider.jsx`, `LanguageSelect.jsx`, and for the sign-in pages `components/layout/AuthPreferences.jsx` with `lib/signinPicks.js`.
  - `km.json` and `zh-CN.json`.
- **English is the source language.** No `en.json` exists. The English string in the code is the key.
- **`t('string')`.** Looks the string up with `Object.hasOwn` and falls back to the English source.
- **Tagged templates.** `` t`Reply to ${name}` `` builds the key `"Reply to {0}"`. Numbered placeholders let translators reorder values, for example `"{0} of {1} tasks"`.
- **Server error messages.** Error text from the server goes through `t(error)` at render time. An English API error is translated if its exact text exists as a key.
- **Dates and numbers.**
  - `formatDate` builds Khmer and Chinese dates from the dictionaries' month keys (`"Jan"`, …).
  - `formatDateTime` (`localizedDateTime`) writes a moment as "20 Dec 2026, 9:30 AM" in Phnom Penh time, or only the time when it is today: message times, consultation updates, campaign history and Telegram chats.
  - Numbers, percentages and times use `Intl` with the active language code.
- **Choosing the language.** The first match wins:
  1. a choice that is still saving (`chooseLanguage`, below);
  2. `activeUser.settings.language` from the server;
  3. `localStorage['helot-language']`. `readProjectStorage` migrates a former `shalom-language` value on first read, preserving the existing preference.
  4. `navigator.language` (`zh*` → `zh-CN`, `km*` → `km`);
  5. `en`.

  The language is changed from the top-bar globe (`QuickPreferences`), **Settings → Preferences** (`LanguageSelect`) or the sign-in pages (`AuthPreferences`, see "Sign-in pages"). Signed in, each calls `chooseLanguage(language, () => updateOwnSettings({ language }))`: the page and the menu switch without waiting for the server (`useLanguageChoice`; `LanguageProvider` gives menus `selected`), and the account's language comes back if the save fails. Signed out, `rememberLanguage` writes `helot-language` and tells `useBrowserLanguage`. A signed-in session also saves its language there, so the next visit on that browser opens in it.
- **Loading a language.** `main.jsx` fetches `preferredLanguage()` before the first render, so a translated page never opens in English. When the wanted language changes (sign-in, a language menu), `LanguageProvider` keeps showing the previous one until the new dictionary arrives. The consultation update window writes in the booking's language, which may differ from the workspace's: `useConsultationUpdate` keeps **Send update** off until that dictionary is loaded.
- **Document language.** `LanguageProvider` sets `<html lang>`. `index.css` then picks the font:
  - `:lang(km)` uses Noto Sans Khmer, with taller line height for nav links, headings, `th` and `label`.
  - `:lang(zh-CN)` uses Noto Sans SC.
  - Both fonts are self-hosted and limited by `unicode-range`. The Khmer file holds the whole Khmer and Khmer Symbols blocks.
  - The Chinese file, `noto-sans-sc-ui.woff2` (about 190 kB), holds only the characters the interface uses: every `zh-CN.json` value, Chinese in the code, and the CJK punctuation and full-width forms. A character it lacks is drawn in a system font, in a different typeface from its neighbours, so rebuild it with `ui/scripts/subset-chinese-font.py` whenever Chinese translations add characters (`ui/README.md`, "Fonts"). Until 0.1.6 it lacked 257 of the 665 characters in use.

**Sync rule.** Every user-visible English string, including `aria-label` text, toast messages and statuses shown through `t(status)`, must have the same key in both `km.json` and `zh-CN.json`. Right now both files hold the same 2,258 keys. Backend error messages are shown through `t(error.message)`, so they need keys too. No script enforces this. Compare the key sets whenever strings are added, and remove keys that nothing references. A missing key does not break anything. It just shows English on a Khmer or Chinese screen. A Chinese translation that brings a new character also needs the font rebuilt (above).

### Theming and dark mode

- **Selection.** `activeUser.settings.theme` is `light`, `dark` or `system`. `LanguageProvider` sets `document.documentElement.dataset.theme` to `light` or `dark` through `paintTheme` (`lib/theme.js`). For `system` it follows `matchMedia('(prefers-color-scheme: dark)')` and listens for changes.
  - **Instant.** The top-bar toggle, the Settings choice and, when signed in, the sign-in pages' button call `chooseTheme(theme, save)`: the new theme shows at once (`useThemeChoice`) and saves in the background; if the save fails, the account's theme comes back.
  - **Remembered.** The account's theme is kept in this browser (`localStorage` `helot-theme`, written by `rememberTheme` and followed by `useStoredTheme`). An inline script in `index.html` applies it before anything is drawn, and `LanguageProvider` uses it until the account loads (a choice that is saving wins, then the account, then this browser, then `system`), so a reload never flashes the other theme. Signed out, the sign-in pages' button sets it directly (see "Sign-in pages").
  - **Cross-fade.** A change while the page is open runs `document.startViewTransition` (where supported, not with reduced motion), and `.theme-switching` holds back elements' own colour transitions meanwhile, so the page changes as one.
- **Palette tokens.** `index.css` defines the whole palette in `@theme static`, with values chosen in OKLCH:
  - neutrals with a warm porcelain tint: `canvas`, `surface`, `inset`, `tint`, `tint-strong`, `field`, `line-soft`, `line`, `line-strong`, and the text steps `ink`, `body`, `muted`, `faint`, `placeholder`;
  - brand plum: `brand` is `#401457`, with `brand-hover`, `brand-strong`, `brand-text`, `brand-border`, `brand-soft`, `brand-softer`, `brand-line`, `brand-bright` (chart bars, marks), `focus` and `on-brand-muted`;
  - a gold accent: `gold` with `on-gold` text, for sidebar badges, the current-page marker and the portal greeting's button;
  - statuses: `success`, `teal`, `warning`, `danger`, `info` and `orange`, each with `-soft`, `-line` and `-solid`, plus `teal-strong`, `warning-strong`, `warning-softer` and `danger-solid-hover`;
  - surfaces: `inverse` and `inverse-*` for dark toasts, `scrim` for backdrops, `sidebar`…`sidebar-muted` for the sidebar gradient, and `banner`/`banner-end` for large plum panels.
- **Use the token classes.** Tailwind's default colours are switched off (`--color-*: initial`; only `white` and `black` are kept), so a class such as `text-gray-500` or `bg-[#F3ECF8]` changes nothing in dark mode or produces nothing at all. Write `bg-surface`, `text-muted`, `border-line`, `bg-brand`, `bg-danger-soft text-danger` and so on. Every text token meets WCAG AA on the backgrounds it is used on.
- **Dark mode.** `appearance.css` gives the same tokens dark values under `:root[data-theme="dark"]`. Components need no dark rules of their own: a screen built from tokens is right in both modes.
- **Hand-written CSS.** The component rules in `index.css`, `DataCharts.css` and the two messenger stylesheets use `var(--color-…)`. The staff messenger's `--chat-*` variables take brand tokens for client chats and teal tokens for internal ones.
- **Colours from the API.** Avatars and badges take their class names from the server: `clients.avatar_bg/avatar_text`, `activities.avatar_bg/avatar_text`, `communications.badge_bg/badge_text` and the service catalogue's `badgeBg/badgeText`. `crm/repository.py` writes token classes (`PLUM_BG`, `PLUM_TEXT`, `TEAL_BG`, `TEAL_TEXT`). Tailwind only sees classes in the UI source, so `index.css` keeps these generated with `@source inline`. Rows from before 0.1.1 held hex classes, and the one-time `palette-tokens` data step renamed them.
- **Outside the UI.** The PDF templates (`crm/document_assets/billing.html` and `export.html`) use the light palette's hex values. `lib/telegramWebApp.js` reads `--color-surface` and `--color-canvas` to colour Telegram's header and background.

### Accessibility conventions

- **Skip link and main.** A skip link (`.skip-link`) targets `#workspace-main`, which has `tabIndex=-1`. Messenger pages have a visually hidden `<h1>`.
- **Navigation.** Uses `NavLink` (`aria-current="page"`) and a labelled `<nav>`. The mobile drawer is a native modal `<dialog>`, and focus returns to its trigger.
- **Icons.** Decorative icons are `aria-hidden`. Icon-only buttons always have a translated `aria-label`, and keyboard shortcuts appear in `title`.
- **ARIA state attributes.**
  - `aria-pressed` on toggles: inbox filters, thread rows, toolbar buttons.
  - `aria-expanded` on popover triggers.
  - `role="log"` on the transcript.
  - `role="status"` for loading messages and the draft status line.
  - `role="alert"` for errors.
  - `aria-live="polite"` on the toast stack, and on the connection notice's holder, which is always rendered so the notice is announced once when it appears. Its countdown is `aria-live="off"`.
- **Composite widgets.**
  - The recipient picker is an ARIA 1.2 combobox: `role="combobox"`, a `listbox` of `option` elements, and `aria-activedescendant`, with arrow keys, Enter and Escape. Mouse-down is prevented so the input does not blur before a click registers.
  - The formatting toolbar uses a roving tabindex.
- **Focus management.**
  - Modals trap focus and restore it on close.
  - The messenger moves focus between panes on small screens and focuses the target of a quote jump.
- **Motion.** Everything that moves respects `prefers-reduced-motion`: smooth scrolling, and every animation in the Motion section of `index.css`. A new page fades in (`.page-enter`) and the one it replaces goes at once; tabs, folders and filters within a page do not animate. Dialogs (`.modal-overlay`, `.modal-panel`), popovers and menus (`.workspace-popover`, `.menu-pop`), toasts (`.toast`, sliding out as `.toast-leave`) and the phone drawer animate as they open. Upload bars glide, shimmer while the server saves the file, and open and close their space (`.upload-fill`, `.upload-finishing`, `.upload-spot`). With reduced motion none of them run and page changes are instant. Colour fades on hover stay.
- **Charts.** They have a `<details>` data table as the text alternative.
- **Forms.** Labels use `htmlFor`/`id`, often generated with `useId`. Invalid input sets `aria-invalid` and `aria-describedby`, as in the link panel.

### Lint rules that shape the code

`npm run lint` passes cleanly on the current tree. The react-hooks v7 recommended set includes the newer compiler-derived rules alongside `rules-of-hooks` and `exhaustive-deps`. That set explains several patterns that can look odd at first:

| Pattern | Rule it satisfies |
| --- | --- |
| Effects that start work with `setTimeout(fn, 0)` instead of calling a setter directly (initial `refresh`, initial health check) | no synchronous `setState` in an effect |
| `useWorkspaceData` computing `loading` from `{path, version}` instead of storing it | same |
| Restoring a draft through a guarded `setState` during render (`if (!draftLoaded && data) { … }`) | same; also avoids the overwrite bug that an effect would cause |
| `persistRef.current = persistDraft` assigned inside `useEffect`, not during render | refs must not be written during render |
| `MessageEditor` copying `initialValue` into a ref and loading it once | the effect needs no dependency it must ignore |
| Callbacks wrapped in `useCallback` with complete dependency lists (`refresh`, `notify`, `persistDraft`, `onEditorChange`) | `exhaustive-deps`; also keeps polling intervals from restarting |
| `language.js` (hooks and helpers) split from `LanguageProvider.jsx` (component); `lib/dashboard.js` (helpers) split from `components/dashboard/DashboardParts.jsx`; `useCrm` kept next to `CrmProvider` with one disable comment | `react-refresh/only-export-components` |

Keep these patterns when adding code, and do not add more `eslint-disable` comments.

## Running, deploying and testing

This section covers how the CRM is packaged, configured, started, rebuilt and tested. The files involved are `compose.yml`, `compose.run.yml`, the three Dockerfiles, `ui/docker/nginx.conf.template`, `.env.example` (with the ignored `.env`), `core-system/crm/config.py`, `core-system/crm/database.py`, `core-system/crm/cache.py`, `core-system/api/server.py`, the admin and seed scripts, and `core-system/tests/test_workspace_flows.py`.

### Container topology

The core stack has four services (`ui`, `core-system`, `db`, `redis`), plus background workers built from the API image: `telegram-bot`, which always runs, `tax-calendar-sync` under the `tax-calendar` profile, and the optional `stalwart` mail server under the `mail` profile. Only the API uses the cache. The API and the workers connect to the database.

```mermaid
flowchart LR
  B[Browser] -->|/ and /api| V[Vite dev server<br/>ui/ npm run dev]
  B -->|profile docker-ui<br/>HELOT_UI_BIND:HELOT_UI_PORT -> 80| U[ui<br/>nginx]
  V -->|proxy /api to VITE_API_TARGET<br/>default 127.0.0.1:5001| A
  U -->|proxy_pass CRM_API_UPSTREAM<br/>default core-system:5000| A[core-system<br/>gunicorn :5000]
  A -->|network: database internal| D[(db<br/>postgres:18)]
  A -->|network: cache internal| R[(redis<br/>8.4-alpine)]
  T[telegram-bot<br/>scripts.telegram_bot] -->|network: database| D
  T -->|HTTPS long polling| TG[api.telegram.org]
```

| Service | Image (default tag / override var) | Built from | Container port → host | Networks | Volumes | Health check |
| --- | --- | --- | --- | --- | --- | --- |
| `ui` | `helot-crm-ui:latest` / `HELOT_UI_IMAGE` | `ui/Dockerfile`, context `./ui` | `80` → `${HELOT_UI_BIND:-127.0.0.1}:${HELOT_UI_PORT:-8080}` | `default` | none | From the Dockerfile: `wget http://127.0.0.1/`, every 20s, timeout 4s, start period 5s, 3 retries |
| `core-system` | `helot-crm-api:latest` / `HELOT_API_IMAGE` | `core-system/Dockerfile`, context `.` (the repo root) | `5000` → `127.0.0.1:${HELOT_API_PORT:-5001}` (always loopback) | `default`, `database`, `cache` | none | From the Dockerfile: Python `urllib` GET `/api/health`, every 20s, timeout 4s, start period 20s, 3 retries |
| `db` | `helot-crm-postgres:latest` / `HELOT_DB_IMAGE` | `database/Dockerfile`, context `./database` | `5432`, not published | `database` | `pgdata:/var/lib/postgresql` | From the Dockerfile: `pg_isready`, every 10s, timeout 4s, start period 20s, 5 retries |
| `telegram-bot` | `helot-crm-api:latest` / `HELOT_API_IMAGE` | Same image as `core-system`, command `python -m scripts.telegram_bot` | none | `default` (outbound HTTPS to Telegram), `database` | `crm_secrets:/app/secrets:ro` (reads the saved bot token) | Disabled. It waits for a healthy `core-system`, so the schema exists, and restarts `unless-stopped` |
| `redis` | `redis:8.4-alpine`, pulled | none | `6379`, not published | `cache` | `tmpfs:/data` | From `compose.run.yml`: `redis-cli ping` with `REDISCLI_AUTH`, every 5s, timeout 2s, 4 retries |

Rules that are easy to miss:

- **Networks.** `database` and `cache` are declared `internal: true`. They have no outbound route and cannot be reached from the host. `db` is attached only to `database` and `redis` only to `cache`. `core-system` is the only service on both. The workers join `database` and `default`, and `ui` cannot reach PostgreSQL or Redis.
- **Start order.** `ui` waits for `core-system` to be `service_healthy`. `core-system` waits for a healthy `db` and a healthy `redis`. The Redis dependency is `required: false`, so the API can still start when Redis is not part of the active project. Both dependencies use `restart: true`, so Compose restarts the dependent service when a dependency is restarted or recreated.
- **What "healthy" means for the API.** `/api/health` returns `503` when `crm.database.healthy()` fails, which marks the container unhealthy. `healthy(wait=2.0)` probes the database in a background thread and only one probe runs at a time. A probe still running after `wait` counts as not ready, because a lookup for a missing database host can take about 4 s, longer than the browser's 3 s health timeout. Cache status is reported but never fails the check. A Redis outage only degrades caching. The test `test_health_reflects_database_readiness_even_when_cache_is_unavailable` locks this in.
- **Profiles.** `ui` is in the `docker-ui` profile, so a plain `docker compose up` starts only the API, PostgreSQL and Redis. The normal development setup serves the UI from Vite.
- **Redis is a cache only.** It starts with `--requirepass`, `--save ''`, `--appendonly no`, `--maxmemory 128mb` and `--maxmemory-policy allkeys-lru`, and its data lives on tmpfs. Restarting it loses nothing important. Its entrypoint exits with "Set REDIS_PASSWORD to start the CRM cache." when `REDIS_PASSWORD` is empty.
- **Restart policy.** Every service uses `restart: unless-stopped`.

#### How the Compose files fit together

| File | Role |
| --- | --- |
| `compose.run.yml` | Runtime definition that uses images only. It sets ports, environment, networks, volumes, the Redis command and health check, and profiles. Start it with `--no-build`. |
| `compose.yml` | Build overlay. Each service `extends` the matching service in `compose.run.yml` and adds a `build:` section. `docker compose build` uses this file by default. Avoid broad `docker compose up --build` during one-service updates: dependency recreation can restart PostgreSQL and the API. Build the requested service and start it with `compose.run.yml`; for UI-only updates use `--no-deps`. |

`compose.yml` and `compose.run.yml` resolve to the same project name (the directory name). Build with the former and start services with the latter. Project builds use `HELOT_VERSION` (default `0.1.0`) as the primary tag and add both version and `latest` aliases via `build.tags`. Dockerfiles accept that build argument and store `org.opencontainers.image.version` labels. Labels follow dependency installation so a version-only change can reuse build layers. The runtime uses `HELOT_IMAGE_TAG` (default `latest`); both workers share the selected API image. Build destinations deliberately ignore the runtime selector to avoid overwriting a pinned release when building another version. Full `HELOT_API_IMAGE`, `HELOT_UI_IMAGE` and `HELOT_DB_IMAGE` overrides retain precedence; use consistent values for build/run. Project services use `pull_policy: never`, so images must be built or explicitly pulled before starting. Redis and Stalwart retain upstream versions, with `HELOT_REDIS_IMAGE` / `HELOT_STALWART_IMAGE` overrides. Image versions do not roll back database schemas. See [image build workflow](build.md#image-versions).

#### Images

- **`core-system/Dockerfile`** uses `python:3.12-slim` and installs `core-system/requirements.txt`: Flask 3.1, gunicorn, `psycopg[binary]`, `redis`, Pillow, and WeasyPrint 70 with its pinned dependencies (fontTools among them) for invoice, receipt and exported-table PDFs. It installs Pango and HarfBuzz-Subset with apt, and a `pdf-fonts` build stage copies only five font files into `/usr/local/share/fonts/helot/`: Noto Sans and Noto Sans Khmer (regular and bold) and Droid Sans Fallback for Chinese. The image is about 350 MB. The build context is the repo root because the image copies `database/schema/` to `/app/database/`. The preview seed stays outside the image. `crm.database` reads SQL from `CORE_DIR.parent / "database"`, and in the container `CORE_DIR` is `/app/core-system`. The process runs as the non-root `appuser`. The command is `gunicorn --bind 0.0.0.0:5000 --workers 2 --threads 8 --timeout 300 api.server:app`: threads keep the API responsive while large files stream. The image creates `/app/data` for the file mount (UID 1000, matching the usual first host user).
- **`ui/Dockerfile`** has two stages. The first uses `node:22-alpine` to run `npm ci` and `npm run build`. The second uses `nginx:stable-alpine` with `dist/` in `/usr/share/nginx/html` and `docker/nginx.conf.template` copied to `/etc/nginx/templates/default.conf.template`. The nginx image runs `envsubst` on that template at startup. It only substitutes variables that are defined in the environment, so `CRM_API_UPSTREAM` is filled in and nginx's own `$host`, `$scheme` and `$uri` are left alone.
- **`ui/docker/nginx.conf.template`** proxies `location /api/` to `http://${CRM_API_UPSTREAM}` with `client_max_body_size 14m`, `proxy_max_temp_file_size 1100m`, `Host` and `X-Forwarded-Proto`, and `location = /api/uploads` with `client_max_body_size 1025m` and 300 s body, send and read timeouts. Every other path is served with the SPA fallback `try_files $uri $uri/ /index.html`. Requests are not logged (`access_log off`), because a share link's address carries its token; errors are.
- **`database/Dockerfile`** uses `postgres:18` and copies `schema/postgresql.sql` to `/docker-entrypoint-initdb.d/01-schema.sql`. That script only runs when PostgreSQL initializes an empty `pgdata` volume. On later schema changes, the API applies the schema itself (see below).
- **Ignore files.** The root `.dockerignore` excludes `**/.env*`, `**/*.db`, `**/*.sqlite*`, `**/node_modules`, `**/__pycache__`, and `ui/dist`, so secrets and local database files stay outside the image. `ui/.dockerignore` does the same job for the `./ui` context: `node_modules`, `dist`, `build`, `.env*` and `.ovis`.

#### Upload size limits line up across three layers

| Layer | Limit | Where |
| --- | --- | --- |
| Streamed file (`POST /api/uploads`) | 1 GiB | `MAX_UPLOAD_BYTES` in `core-system/crm/files.py`, enforced by `api/server.py` (per-request Flask limit) and `routes.upload` |
| Reverse proxy, uploads | 1025 MiB | `location = /api/uploads` in `ui/docker/nginx.conf.template` |
| Small base64 file (`fileData`) | 10 MiB | `MAX_FILE_BYTES` in `core-system/crm/repository.py` |
| JSON request body | 14 MiB | `MAX_REQUEST` in `core-system/api/server.py` (Flask `MAX_CONTENT_LENGTH`, stdlib handler) and `client_max_body_size 14m` for `location /api/` |

To raise the file limit, change `MAX_UPLOAD_BYTES`, the nginx upload location, and the UI's `MAX_UPLOAD_BYTES` in `ui/src/lib/crmFiles.js`. The Vite dev proxy sets no limit, so a mismatch only shows up behind nginx.

### Configuration and precedence

#### Where settings live

Every setting lives in the project-root `.env`. The committed `.env.example` lists all 32 with their defaults and what each does: copy it to `.env` and set the two passwords. Docker Compose reads `.env` for every service (the Compose files keep inline defaults only as fallbacks), and `ui/vite.config.js` reads its `VITE_` settings from it. Moving the settings there in 0.1.7 changed no running value: every service's resolved Compose configuration was identical before and after.

Deliberately not in `.env`:
- **Wiring between the containers**, which must match the Compose file: `PGHOST=db`, `HELOT_FILE_DIR=/app/data`, `HELOT_TELEGRAM_TOKEN_FILE=/app/secrets/telegram-token` and `HELOT_TWO_STEP_KEY_FILE=/app/secrets/two-step-key` (the mount targets), and the ports inside containers.
- **Tuning that ships with the images**: Gunicorn's 2 workers, 8 threads and 300 s timeout (`core-system/Dockerfile`), nginx's request size limits (`ui/docker/nginx.conf.template`) and Redis's 128 MB memory cap (`compose.run.yml`).
- **Settings admins change in the CRM**: the Telegram bot token saved in Settings (in the `crm_secrets` volume; `HELOT_TELEGRAM_BOT_TOKEN` is only the fallback) and the email username and sender (database). Stalwart keeps its own configuration in its volume.
- **Test and direct-run values**: `HELOT_TEST_DATABASE_URL`, and `HOST`/`PORT` for `python -m api`.

Until 0.1.7 `core-system/config.toml` named the variable holding the DSN; it is gone, and `HELOT_DB_CONFIG` with it.

#### Database and cache settings

The PostgreSQL connection and optional Redis URL are read at import. Change them by restarting the API. `HELOT_REDIS_URL` enables the cache, and `HELOT_REDIS_PASSWORD` supplies the password separately when needed.

#### Compose interpolation and container environment

Compose interpolates settings from the shell first, then the project-root `.env` or the file passed with `--env-file`, followed by inline defaults. The resulting container environment overrides Dockerfile defaults.

Notable Compose wiring:

- **`HELOT_REDIS_URL`** uses `${HELOT_REDIS_URL-redis://redis:6379/0}`, which has no colon. If the variable is unset, the default applies. If it is set to an empty string, caching is disabled. This differs from `:-` on purpose.
- **PostgreSQL.** `PGHOST` is fixed to `db`. `PGDATABASE`, `PGUSER` and `PGPASSWORD` come from `POSTGRES_DB` (default `helot_crm`), `POSTGRES_USER` (default `helot`) and `POSTGRES_PASSWORD`. The same `POSTGRES_*` values initialize the `db` container. `HELOT_DATABASE_URL` defaults to empty, so the `PG*` path is used.
- **Redis password.** `REDIS_PASSWORD` is passed to `redis` as `REDIS_PASSWORD` and to the API as `HELOT_REDIS_PASSWORD`.
- **`POSTGRES_PASSWORD` and `REDIS_PASSWORD` default to empty but are effectively required.** Redis refuses to start, the postgres image refuses to initialize, and `crm.config` raises without `PGPASSWORD`. If you reuse an existing `pgdata` volume, use the password it was initialized with.

#### Variable reference

| Variable | Read by | Purpose |
| --- | --- | --- |
| `HELOT_DATABASE_URL` | `crm/config.py` | PostgreSQL DSN. Empty uses the `PG*` variables. |
| `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | `crm/config.py`, libpq | Used when there is no DSN |
| `HELOT_REDIS_URL`, `HELOT_REDIS_PASSWORD` | `crm/cache.py` | Cache connection. Use `rediss://` for TLS. |
| `HELOT_SECURE_COOKIE` | `api/routes.py` `_cookie` | `1` adds `Secure` to the `helot_session` cookie, and makes Telegram Mini App cookies `SameSite=None; Secure; Partitioned`. Set it when the CRM is served over HTTPS. |
| `HELOT_TELEGRAM_BOT_TOKEN`, `HELOT_TELEGRAM_TOKEN_FILE` | `crm/telegram.py` | Environment fallback for the bot token, and where a token saved in Settings is stored (`/app/secrets/telegram-token` in Compose). |
| `HELOT_TWO_STEP_KEY_FILE` | `crm/two_step.py` (`core-system` only) | Where the key for two-step sign-in codes is kept (`/app/secrets/two-step-key` in Compose, in the `crm_secrets` volume). Created on first use; back it up with the database. |
| `HELOT_STALWART_SMTP_HOST`, `_PORT`, `_SECURITY`, `_PASSWORD`, `_CA_PEM` | `crm/stalwart_settings.py` (`core-system` only) | SMTP endpoint (default `stalwart:465`, `tls`), the mailbox password, and an optional CA certificate for Email campaigns. |
| `HOST`, `PORT` | `api/server.py` `run()` | Direct-run bind address. Defaults are `127.0.0.1` and `5000`. Gunicorn in Docker ignores them. |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD` | Compose | Credentials for the bundled services |
| `HELOT_API_BIND`, `HELOT_API_PORT`, `HELOT_UI_BIND`, `HELOT_UI_PORT` | Compose | Published host ports and their bind addresses (default `127.0.0.1`, ports `5001` and `8080`) |
| `HELOT_STALWART_BIND`, `HELOT_STALWART_SETUP_PORT`, `HELOT_STALWART_HTTPS_PORT` | Compose (`mail` profile) | Stalwart's published setup and HTTPS ports (default `127.0.0.1`, `8082` and `8443`) |
| `HELOT_FILE_DIR_HOST` | Compose | Host folder for uploaded files, mounted at `/app/data` (default `~/helot-data`) |
| `HELOT_PREVIEW_PAYMENTS` | `api/routes.py` | `1` lets portal customers record simulated payments (preview only; default `0`) |
| `HELOT_VERSION`, `HELOT_IMAGE_TAG` | Compose | Release number given to built images (default `0.1.0`; usually set on the command line) and the version to run (default `latest`) |
| `HELOT_API_IMAGE`, `HELOT_DB_IMAGE`, `HELOT_UI_IMAGE`, `HELOT_REDIS_IMAGE`, `HELOT_STALWART_IMAGE` | Compose | Full image overrides. Empty project ones use the images built here. |
| `CRM_API_UPSTREAM` | nginx template | API `host:port` for the UI container. Default `core-system:5000`. |
| `VITE_API_TARGET` | `ui/vite.config.js` (from the root `.env`) | Proxy target for `/api` in `dev` and `preview`. Default `http://127.0.0.1:5001`. |
| `VITE_API_BASE` | `ui/src/lib/workspaceApi.js` | Path prefix the browser uses. Default `/api`. |


**The project-root `.env`** is gitignored, excluded from Docker builds (`**/.env*` in `.dockerignore`) and mode 600. On this host it sets every setting in `.env.example`, in the same layout. It also keeps `HELOT_LOCAL_ADMIN_EMAIL` and `HELOT_LOCAL_ADMIN_PASSWORD` at the end, but no code reads those two. They are notes for whoever runs the stack, and the administrator still has to be created with `scripts.create_admin`.

#### Cookies and same-origin

The session is an `HttpOnly; SameSite=Lax` cookie named `helot_session` (Telegram Mini App sign-ins differ over HTTPS; see "Session tokens"). The UI and API must share an origin. Vite and nginx both do this by proxying `/api`. `Secure` is added when Flask reports `request.is_secure`, or when `HELOT_SECURE_COOKIE == "1"`. The API has no `ProxyFix` and ignores `X-Forwarded-Proto`, so behind any TLS-terminating proxy you must set `HELOT_SECURE_COOKIE=1`. Do not set it on plain-HTTP localhost: the browser drops the cookie and every login appears to fail.

### API startup behaviour

Importing `api.server` calls `crm.database.init_db()`. This happens on every process start, including in each of gunicorn's 2 workers.

- **PostgreSQL.** `init_db` takes `pg_advisory_xact_lock(410921507322)` so the workers do not race on first startup. It then runs all of `database/schema/postgresql.sql`, which uses `CREATE … IF NOT EXISTS`, and calls `access.migrate_roles`. `migrate_roles` renames the legacy role labels Service Employee → Agent and Customer → User. A new database starts with an empty workspace.
- **Server choice.** `api/server.py` uses Flask when it is importable. Otherwise `python -m api` falls back to a stdlib `ThreadingHTTPServer`, which still uses PostgreSQL through psycopg. In that mode profile photo upload (Pillow) and `request.is_secure` are not available. Gunicorn always needs Flask, because `app` is `None` without it.
- **Schema rule.** Schema changes need to work for fresh installations and existing databases. Use idempotent table and index statements, and explicit upgrades for new columns.

### Running locally

**Option A: Docker backend with the Vite UI (default, from `README.md`).** Run these from the repo root, with `POSTGRES_PASSWORD` and `REDIS_PASSWORD` set in `.env`:

```sh
docker compose build core-system db
docker compose -f compose.run.yml up -d --no-build --wait core-system db redis
curl -fsS http://127.0.0.1:5001/api/health   # expect databaseMode "production", cacheStatus "ready"
cd ui && npm ci && npm run dev -- --host 127.0.0.1 --port 8081
```

Vite proxies `/api` to `VITE_API_TARGET`, which defaults to `http://127.0.0.1:5001` (the Docker API). The proxy uses `changeOrigin: true`. `npm run preview` serves the built `dist/` through the same proxy.

The UI calls `checkHealth()`, which fetches `/api/health` with a 3s timeout and expects `service === "helot-crm"` and `status === "ok"`. If the check fails before anyone is signed in, the UI shows a 503 page with the reconnect status, a connection log and Retry now. A signed-in session keeps its page, with the Connection lost notice at the top centre and changes locked until the connection is back. While a session is active, `CrmContext` refreshes the workspace every 30s and on window focus.

If the Docker UI already uses port 8081, choose a free Vite port.

**Option B: Direct Python API.** Install the API requirements, set `HELOT_DATABASE_URL`, and run `python -m api` from `core-system/`. Run Vite with `VITE_API_TARGET=http://127.0.0.1:5000` if using the default API bind address and port.

**Production notes** (`docs/deployment.md`):

- Serve the UI and API on one origin. Either enable `--profile docker-ui`, or put your own reverse proxy in front of `ui/dist` plus the API.
- Terminate TLS in front of the stack and set `HELOT_SECURE_COOKIE=1`.
- The API is always published on loopback only. The Docker UI binds to `HELOT_UI_BIND`, which defaults to `127.0.0.1`.
- CRM data and uploaded files live in PostgreSQL (`pgdata`). Files are stored as `BLOB`/`bytea` rows such as `document_files`, not on disk.

### Rebuilding after code changes

The API image copies the code in at build time (`COPY core-system/ ./`) and there is no bind mount. **A running `core-system` container keeps serving the code it was built with until you rebuild it and recreate the container.** Restarting it is not enough.

This has already caused a real failure, recorded in Agent/CHANGELOG.md on 2026-12-19 at 11:25. Vite served the new reply and draft UI, but it proxied to a Docker API built earlier that day. The old API ignored `replyToId` and rejected `PUT …/draft`, so the feature looked broken.

| What changed | Command (repo root) |
| --- | --- |
| Backend code (`core-system/`) or SQL in `database/` | `docker compose build core-system db`, then `docker compose -f compose.run.yml up -d --no-build --wait core-system db redis` |
| UI only, Docker image | `docker compose --profile docker-ui build ui`, then `docker compose --profile docker-ui -f compose.run.yml up -d --no-build --no-deps ui` |
| UI only, served by Vite | No rebuild. Vite hot-reloads `ui/src`. |
| UI only, `docker-ui` container | Rebuild `ui`, which bakes in `dist/` |

After a rebuild:

- Check `curl -fsS http://127.0.0.1:5001/api/health` and the container creation time in `docker compose ps`.
- The schema is reapplied on start, so new tables appear in the existing `pgdata`.
- A change to `database/schema/postgresql.sql` also changes the `db` image, because the schema is copied into it. Compose may then recreate the `db` container. The data is kept because it lives in the `pgdata` volume.

### Government tax deadlines

The optional `tax-calendar-sync` service imports the public GDT schedule into `government_tax_deadlines`. It checks the table structure and pagination, then replaces the complete snapshot in a single PostgreSQL transaction. The staff calendar and the client portal calendar read the snapshot through `GET /api/calendar/tax-deadlines` (any signed-in staff member or portal customer; it is checked before the `clientsView` gate) and display the GDT entries on their published dates. In the portal they are orange "Government tax deadline" events with a **Tax deadlines** show/hide toggle, a "GDT last checked" date, and rows that open the official GDT page. See the [deployment guide](deployment.md#government-tax-calendar) for the scheduled worker and a one-time import.

### Integration tests

Run the [PostgreSQL flow tests](developer-guide.md#postgresql-flow-tests) against a database available to `HELOT_TEST_DATABASE_URL`. The suite creates a unique PostgreSQL schema, applies the schema and seed, and drops that test schema during cleanup. It calls the route dispatcher directly. Each test class shares its seeded schema, so test mutations should use distinct records and identifiers. The UI can be checked with `npm run lint` and `npm run build` in `ui/`.

**Coverage.** There are 68 API flow tests in `core-system/tests/test_workspace_flows.py`, 5 billing allocation tests in `test_billing_allocations.py`, 3 project name tests in `test_project_names.py` and 2 tax-deadline import tests in `test_tax_deadlines.py`. No test sends a real email or Telegram message: SMTP and the Bot API are replaced with stand-ins. See the test run from the current revision for the latest result.

| Test | What it covers |
| --- | --- |
| `test_health_reflects_database_readiness_even_when_cache_is_unavailable` | `/health` returns `200` with cache `unavailable`, and `503` when the database is down. A stalled database probe returns not ready within `wait`, and repeated checks share one probe thread |
| `test_customer_workspace_progress_and_files_stay_company_scoped` | Customer invitation and acceptance. The portal sees one company with no staff notes, users, tasks or invoices. Milestone progress: customers get `403`, an invalid date gets `400`, the customer sees 25% and the stage note. Customers cannot download staff document files. One client chat thread per company. Idempotent message retry by `requestId`. Cross-company `404`s. Archive blocks customer replies. A deactivated user gets `401`. |
| `test_customer_uploads_required_documents_for_staff_review` | `POST /portal/documents/{id}`: other company `404`, staff and Agent `403`, bad payload or base64 `400`. The upload sets the item to Pending, strips Windows path prefixes, allows replacement and records the uploader and an activity. Staff Missing reopens the item for the customer. After Received, further uploads get `400` and the verified file is kept. |
| `test_customer_upload_cannot_overwrite_concurrent_staff_verification` | Simulates a race with `lock_writes` disabled and staff verification committed between the read and the write. The conditional update alone must refuse the upload ("already been received"). |
| `test_chat_replies_and_saved_drafts_stay_with_their_conversation` | `replyToId` must be in the same thread. Drafts belong to one account and one thread. The inbox shows a draft label. A draft is capped at 5,000 characters. Sending or blank-saving clears the draft. Drafts on archived threads can be read and discarded. NUL or malformed IDs get `400`. The same rules apply to internal chat, where customers get `403`. |
| `test_agent_can_update_assigned_progress_and_tasks_within_scope` | Agent permissions. No documents, invoices or fees. Progress allowed only on assigned clients, `404` elsewhere. Can set a task to Review. Cannot complete tasks, send reminders or list users. |
| `test_conversations_end_and_new_chats_start_fresh` | Plain open returns the open conversation; New chat reuses an empty one, otherwise starts another with an optional trimmed topic (bad topics 400, other company 404). Ending records `endedBy`, refuses customer and staff sends with the ended message and keeps history; portal users cannot end. With all ended, opening starts a new thread. Reopen clears `endedBy`; a customer file in an older thread can be removed from My files. Staff threads end and restart the same way, either participant may end, outsiders get 404, and portal colleague chats cannot be ended |
| `test_internal_chat_keeps_messages_and_files_between_staff_participants` | The staff directory excludes self and customers. One thread per pair. Idempotent sends and the `own` flag. Outsiders get `404` and customers get `403`. Cannot send to an inactive colleague. |
| `test_service_type_edits_apply_to_future_assignments` | Editing a service type with `PATCH /services/{id}` updates new assignments only. Existing engagements keep their name, fee and checklist. Rejects duplicate names and non-managers. |
| `test_finance_bills_completed_services_once_with_vat_and_payment_types` | Completing a task bills nothing. A service completed by status or by its last milestone becomes ready to bill with its fee, for Finance (scoped) and not for agents or managers, who also get 403 on create. Bad bills give 400 (no lines, another client's or unfinished service, duplicates, empty description, zero or negative amounts, past due date). A bill with two services, an extra line and VAT has the right subtotal, VAT, total and lines, and the services cannot be billed again until they are completed again (`billedBefore`). Partial equal to the balance, an unknown type and a future date give 400; Partial then Full pays the invoice, and a further payment gives 400. The legacy payload makes one line without VAT; an older draft refuses payments until issued |
| `test_management_and_finance_see_distinct_workspace_areas` | Manager and Finance Employee permission matrices and data scope |
| `test_large_files_stream_to_disk_and_attach_once` | `routes.upload`: 401 without a session, 415 wrong type, 413 empty or over 1 GiB, bad name 400, an interrupted body leaves no file. A 3 MB upload lands on disk with its uploader recorded. Another account cannot attach it, an attached upload cannot be reused, and a fake ID is refused. The download streams the same bytes from the same storage key; My files shows its size. Staff attach their own upload to a document. A legacy BYTEA document file still downloads |
| `test_deleted_records_stay_in_the_database_but_leave_every_view` | Agents get 403; invoices refuse deletion. A manager deletes a task, interaction, document and service, and each disappears but keeps `deleted_at`/`deleted_by`. Contacts and campaigns, author-only chat deletion (preview, quotes, attachment, My files, resend), colleague chat, withdrawing an unreviewed portal upload (archived bytes), hiding a service request (re-requestable). Users: admin only, never self, no sign-in afterwards, email reserved. Deleting a client hides its records, chat and portal |
| `test_portal_colleagues_chat_only_within_their_company` | A portal user's directory lists only active colleagues of the same company. Opening a chat with another company's user, staff, or (as staff) a customer is refused. Messages and attachments reach the colleague; outsiders and staff get 404. Deactivating the colleague blocks sending |
| `test_passwords_need_at_least_eight_characters` | Invitation acceptance and password change refuse 7 characters and accept 8; the new password signs in |
| `test_portal_files_list_only_the_companys_own_uploads` | Checklist uploads and customer chat attachments are listed and downloadable; staff attachments are not. Another company and staff get nothing. Marking Received keeps a file; a staff replacement removes it from the list. Portal customers can also read the government tax deadlines |
| `test_files_keep_my_files_private_and_share_with_people_roles_and_clients` | Places per role; My files private (Administrators included); names, uploads and nine bad shares refused; view and edit shares; team folders; client shares view only in the portal, recorded on the client; folder shares inherited; stopping and deleting marked; 20 levels; a deleted account's files for Administrators only |
| `test_administrators_edit_account_details_and_a_new_name_keeps_the_work` | Name, email and contact details save together; the renamed agent keeps their clients, services, tasks and notes; history keeps the old name; signing in with the new address; refused values save nothing; other roles; a picture; a new password; two accounts with one name; a corrected invitation; the Administrator's own account. |
| `test_telegram_conversation_shows_everything_with_its_start_and_end` | What a bot chat records and shows: attachments, automatic replies, messages from other pages, notifications without bills or names for an Agent; start and end marks; paging; the one-time step for older chats. |
| `test_telegram_list_says_who_each_person_is` | Clients, staff and unknown people are labelled in the Telegram list and the bell, with their company, role and agent; an Agent still sees only their clients. |
| `test_new_telegram_messages_reach_the_clients_agent_and_administrators` | Who sees a new Telegram message in the bell and on Telegram, what clears it, and the switch that turns news of messages off. |
| `test_files_open_from_a_share_link` | One link per file, opened without signing in under the file's current name; only people who may share the file reach it; folders have none; no internal details on the page. Shared by link per role; client activity; the sharing policy and lifetime; expiry, stopping, deleting the file or its folder, and an inactive owner end it. |
| `test_client_folders_reach_staff_who_work_with_the_client_and_the_company` | Clients lists each role's own clients; staff who work with the client add files, manage their own (Administrators all), others get 404; activity for adds and removals; the company views it under Shared with you (another company 404, writes 403); no client-company shares; Sent by the client per role (documents for Administrators, attachments for Agents, none for Finance) with downloads; a deleted client's folder is hidden, rows kept |
| `test_portal_customers_request_services_and_staff_answer` | Fee-free catalog in the portal. Invalid service, long note and duplicate waiting request are refused. Staff can't use the portal route. Cancel is scoped to the company and works only while waiting. Requests reach admins but not Agents; decline with reply is admin-only. Assigning with `requestId` creates one engagement and approves the request with the reply; a repeat or another client's ID is refused without creating an engagement. |
| `test_service_engagements_keep_several_owners` | Older rows report their single owner. Owners are trimmed and de-duplicated. Agents get `403`. Empty, non-list, client, unknown and over-10 lists are refused. Other edits keep the owners, and existing names may stay. Assigning with several owners works. |
| `test_completed_service_can_reopen_one_milestone` | Reopening a milestone gives 75% and Active. Completing it again gives 100% and Completed. |
| `test_email_campaigns_send_each_recipient_through_stalwart_smtp` | Draft refusal, Agent `403`, missing Stalwart settings, one SMTP session per send that reconnects after a drop, one recipient per message, refused recipients left Pending, no re-send to delivered recipients, a rejected login stopping the send, SMS refusal, and `404` for the removed Cloudflare and default-mailer routes |
| `test_stalwart_configuration_checks_tls_login_without_sending_mail` | Stalwart settings are admin-only. The check verifies TLS and the SMTP login without sending mail. |
| `test_telegram_mini_app_verifies_launch_data_links_accounts_and_signs_in` | Tampered, wrongly signed, expired and repeated-field `initData` are refused. Link with password, password-free sign-in, Mini App cookie attributes, moving and replacing links, and unlink ending the session |
| `test_authenticator_codes_follow_the_standard` | Codes match the RFC 6238 test values |
| `test_staff_sign_in_takes_a_code_from_their_authenticator_app` | No cookie or session before the code. Set-up at an invitation and at the next sign-in, the QR code and key, each code once, a phone 30 s off, expired challenges, a changed password or deactivated account, and a missing key |
| `test_wrong_codes_have_to_wait_and_recovery_codes_work_once` | The growing wait, which is kept, and recovery codes |
| `test_clients_choose_two_step_sign_in_in_settings` | Clients sign in without it, turn it on with their password, replace the app, make new recovery codes and turn it off, each with a code; staff cannot turn it off |
| `test_two_step_sign_in_is_reset_by_an_administrator_or_on_the_server` | Who may reset it, what ends, the activity entry and the server command |
| `test_administrators_choose_how_long_sign_ins_last` | Administrators only, and only the listed times. The cookie and the session last equally long, per group; a shorter time cuts open sessions, a longer one waits for the next sign-in; staff out and clients in after the staff time; the activity entry |
| `test_telegram_mini_app_asks_linked_accounts_for_their_code` | Codes when opening and linking, a valid session reused with the time it has left, staff without an app, an unlinked account |
| `test_telegram_mini_app_settings_publish_the_menu_button` | Admin-only. Rejects non-HTTPS, localhost, IP, credential and bare-host addresses. Saves the address and calls `setChatMenuButton`, keeps the old value when Telegram refuses, and restores the default menu |
| `test_telegram_settings_and_campaign_recipients`, `test_telegram_phone_recipients_normalize_and_stay_scoped`, `test_telegram_campaign_auto_send_requires_chat_id_and_marks_success`, `test_telegram_start_links_subscribers_and_campaign_delivers` | Bot token settings, Telegram recipients and normalized phone numbers within scope, /start linking (invites, usernames, shared phone numbers, no takeover of a connected contact), and Send to Telegram |
| `test_receipts_print_as_pdf_and_open_from_a_link_for_30_days` | A new company with a Khmer name, logo, VAT TIN and address, a two-line VAT invoice and two partial payments. Receipt and invoice PDFs for the portal and billing staff; Finance gets 404 outside its clients, Manager and Agent 403, another company 404. The printed receipt has both logos and the right paid-before, balance-after and balance-today figures. A link is made once (two simultaneous requests make one), works for 30 days, is the same for the company and staff, and records an activity Managers do not see. Without a session the link returns the receipt JSON and PDF with `noindex`; malformed tokens and POST return 404. Stopping, expiry and deleting the client all close the link; stopped rows are kept and stopping twice records nothing. |
| `test_exported_tables_print_as_pdf_for_roles_that_export` | `POST /api/exports/pdf`: 401 without a session, 403 for Agents and portal users, 404 for GET; Administrator, Manager and Finance get `helot-<kind>-<date>.pdf`. Thirteen malformed requests get 400, and 1,001 rows (also across two Billing sections) get the 1,000-row message. Script, image and markup in the title, headers and cells print as text; long cells are cut; unknown languages print as English. A narrow table prints portrait at 9 pt; a 16-column table prints landscape in smaller text, with the address column widest and amounts right-aligned. Two sections get headings. Khmer wraps only between syllables, and a long email address keeps its whole width |
| `test_exported_and_shared_billing_documents_stay_current_in_files` | Only exported or shared documents are listed, once, and a client's own download is not. Roles and clients. The file and the link print the same signed PDF; a later payment or address change reaches the list, file and link and marks the signature; signing again clears the mark. Sharing policy, stopping a link, taking a file out, links from before the feature, deleted clients. |
| `test_billing_documents_print_together_and_can_be_signed` | Paying one of two open invoices leaves the other open. `POST /api/invoices/documents/pdf`: one PDF for several invoices and receipts across companies, roles, missing and malformed lists. Signing: blank or unreadable signatures refused, activity for billing staff only, a kept signature private to its account, reused, and removed; signed table exports. |
| `test_consultation_updates_reach_the_person_who_booked` | Booking returns a Telegram link only when a bot name is known (without calling Telegram) and stores the form language. Only consultation managers see or send updates. Channel options explain what is missing without secrets. Email and Telegram sends (mocked) go to the booking's address or linked chat. A repeated request returns the first result; different content with a used request ID is refused. A chat that blocked the bot fails with a reason and stops. History, the list's last update and the activity entry are checked. |
| `test_consultation_converts_existing_lead_and_records_history` | Public `POST /reservations`. Scheduled requires a date. Converting activates the linked lead client and records history. |
| `test_consultation_takes_an_optional_telegram_username` | The username is optional, saved without `@`, and refused when malformed (nothing is saved). The company type becomes the client's business type. The username never links a Telegram chat to the client. |

Validate Compose changes with `docker compose config --quiet` and use `--profile docker-ui` to include the packaged UI.

### Agent workflow (`Agent/`)

AI coding agents working on this repo keep all their operational records in `Agent/`. `Agent/RULES.md` makes this mandatory and forbids storing agent metadata anywhere else.

| File | Purpose |
| --- | --- |
| `Agent/RULES.md` | The rules. Before any work, read CHANGELOG, DOCUMENTATION, PROMPT_HISTORY and the notebooks. Log every task in CHANGELOG. Keep DOCUMENTATION in step with the code. Record every prompt and its handoff in PROMPT_HISTORY. Keep a personal notebook. Keep everything inside `Agent/`. |
| `Agent/CHANGELOG.md` | Newest-first log of each session: timestamp (ICT), request, diagnosis, files, changes, verification (tests, PostgreSQL, Chromium, review rounds), status and next steps. It is the best record of how PostgreSQL and the UI were actually checked, and of operational incidents such as the stale-container rebuild. |
| `Agent/DOCUMENTATION.md` | The agents' running architecture notes: data flow, workspace behaviour rules (portal uploads, messenger, rich-text format), how to run, environment variables and active constraints. |
| `Agent/PROMPT_HISTORY.md` | A table of user intent, outcome and handoff notes. It lets a different model or session pick up the work without losing context. |
| `Agent/notebooks/<agent>.md` | Each agent's own notebook, such as `claude.md`: where the work stands, open questions for the user, their standing instructions, commands that work, and lessons. Read at the start of a session and kept current during it. |

Entries before December 18, 2026 were reconstructed after the fact and have no exact times. Agent/DOCUMENTATION.md also says to review `git status` before starting, because work is often left uncommitted in the working tree. Credentials and private records must stay out of these files.
