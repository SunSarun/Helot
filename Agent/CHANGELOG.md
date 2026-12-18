# Agent changelog

Entries are newest first. Earlier work was reconstructed on December 18, 2026 from the conversation and working tree. Exact completion times for those entries were unavailable.

## 2026-12-18 21:34 ICT — Redesign sign-in

**Status** Completed in the running npm UI on port 8081.

**Request** Refresh the sign-in page with stock photography while keeping the Shalom theme.

**Files** Updated `ui/src/pages/AccessPage.jsx`, `ui/src/index.css`, `ui/src/appearance.css`, and both locale files. Added `ui/src/assets/signin-consultation.webp`.

**Changes** Added a desktop photo panel and a single-column mobile layout. Kept the plum palette and Shalom logo, added visible field labels and a password visibility control, and applied the layout to the consultation and invitation forms.

**Verification** npm lint and build passed. Chromium confirmed desktop and mobile layouts, system dark mode, the password toggle, consultation and invitation navigation, and sign-in and sign-out against the production API.

## 2026-12-18 21:26 ICT — Replace backend badges with an error page

**Status** Completed in the running npm UI.

**Request** Remove the online/unavailable badges and show a simple error page with a short message when the server is unavailable.

**Files** Replaced the badge component with `ui/src/pages/ServiceUnavailablePage.jsx`. Updated app routing, both layouts, sign-in, locale files, and development documentation.

**Changes** The UI now shows a 503 page with a retry button during an outage. Background health checks restore the same route on recovery.

**Verification** npm lint and build passed. Chromium confirmed sign-in and workspace outage states, retry, automatic recovery, and removal of the online badge.

## 2026-12-18 21:23 ICT — Run the UI with npm and show backend status

**Status** Completed. The npm UI is running on port 8081, and the Docker API is healthy on port 5001.

**Request** Stop building the UI in Docker, use npm for the UI, test the development code, and show whether the backend is available.

**Files** Updated Compose, Vite configuration, the shared API client and workspace context, sign-in and workspace layouts, translations, backend integration tests, and setup documentation. Added a shared status component and health polling hook. Removed the automatic Vite Python startup helper.

**Changes** Made the Docker UI an opt-in profile and removed the running UI container. Published the backend on loopback and started Vite on port 8081. The UI checks backend readiness before and after sign-in and shows online or unavailable status.

**Verification** Six backend tests passed. npm lint and build passed. Chromium confirmed live production status, invalid credentials without an offline indicator, and automatic status changes when an isolated SQLite development backend started and stopped.

**Next session** Use npm for UI work and Compose for the API and data services. Keep API readiness distinct from session or credential errors.

## 2026-12-18 21:12 ICT — Align the CRM with the original account roles

**Status** Completed and running in the local production stack on port 8081.

**Request** Update the CRM to use the roles from the initial design diagram, with additions that fit the existing workflows.

**Files** Added `core-system/crm/access.py`. Updated API authorization, role migration, chat, cache keys, account fixtures, integration tests, workspace navigation and dashboards, role administration, translations, and project documentation.

**Changes** Adopted Administrator, Manager, Agent, and User. Retained Finance Employee for assigned billing. The API supplies permissions to the UI, and separates contract changes and task assignment from progress and task updates. Existing Service Employee and Customer roles migrate to Agent and User. User portal accounts remain linked to one company. Added separate agent and finance overviews.

**Verification** Five integration tests passed along with UI lint and production builds. Rebuilt the API and UI containers, confirmed the existing employee migrated to Agent, and verified in Chromium that the Agent sees assigned work and the Administrator sees the permission matrix. PostgreSQL records and the Redis connection were verified after restart.

**Next session** Update the policy in `access.py` when adding an area or operation, then wire the same permission into route, navigation, and action controls.

## 2026-12-18 20:57 ICT — Confirm administrator access details

**Status** Completed.

**Request** Clarify the administrator account after adding the employee review login.

**Files** Updated the Agent changelog and prompt history.

**Verification** The original local production administrator is active. The local environment still contains the initial password entry.

## 2026-12-18 20:55 ICT — Add the review employee account

**Status** Completed in the running PostgreSQL database.

**Request** Corrected the prior request to include the test account.

**Files** Added `database/seeds/postgresql-test-account.sql` and updated the database guide and Agent records.

**Changes** Reused the SQLite review employee login with the Service Employee role. Assigned Lotus Trade and Mekong Retail and two of their sample tasks. The account script is applied explicitly and preserves an existing login on repeat runs.

**Verification** Signed in at port 8081 and confirmed the employee can load the two assigned clients and tasks. The production administrator is still present.

## 2026-12-18 20:47 ICT — Seed PostgreSQL with sample CRM records

**Status** Completed and applied to the running `shalom_crm` database.

**Request** Create a PostgreSQL sample SQL file and load it into the current database without adding test accounts.

**Files** Added `database/seeds/postgresql.sql` and updated the database guide and Agent records.

**Changes** Added six fictional clients and their services, milestones, checklist items, tasks, reservations, communications, invoices, payments, contacts, activity entries, and a campaign draft. The seed uses stable IDs, runs in one transaction, and is applied explicitly.

**Verification** The first import succeeded. A second run inserted zero rows. The backend returned the sample data, and the existing administrator was still the only user. No invitations were created.

**Next session** The production UI on port 8081 is already populated. Existing sample records keep their edits on repeat imports.

## 2026-12-18 20:41 ICT — Move production UI to port 8081

**Status** Completed. All four production containers are healthy.

**Request** Remove the old containers and run the UI on port 8081.

**Files** Updated the local `.env` and the Agent changelog and prompt history.

**Changes** Removed the `shalom-test` review containers and network. Recreated the production UI with `SHALOM_UI_PORT=8081`. Retained the SQLite review and production PostgreSQL volumes.

**Verification** The production login page returned HTTP 200 on port 8081. API health reported production mode with Redis ready. Port 8082 was released.

**Next session** The local production UI uses port 8081. If restarting the optional SQLite review stack, use a different UI port.

## 2026-12-18 20:38 ICT — Build and start the production stack

**Status** Completed. All four production containers are healthy.

**Request** Build and run Docker after the host session restart.

**Files** Created the local, Git-ignored `.env` with owner-only permissions. Updated the Agent changelog and prompt history.

**Changes** Built the UI, API, and PostgreSQL images, pulled Redis, and started the `helot` Compose project. Port 8080 was occupied, so the production UI uses `127.0.0.1:8082`. PostgreSQL started with a fresh `helot_pgdata` volume and an initial administrator. The separate SQLite review stack is running on port 8081.

**Verification** Loaded the production sign-in page and signed in through the proxied API. The API reported production mode and a ready cache, and repeated authenticated bootstrap reads incremented Redis's cache hit count. Verified the SQLite review health endpoint separately.

**Next session** Use the existing local environment and PostgreSQL volume for subsequent starts. Any SQLite data migration is a separate task.

## 2026-12-18 20:28 ICT — Diagnose Docker daemon access

**Status** Resolved in a shell started with the Docker group.

**Request** Explain how to enable Docker daemon access in this workspace.

**Files** Updated the Agent changelog and prompt history.

**Findings** The host account was already listed in the `docker` group, but the running session lacked that group. Running `docker info` in a `newgrp docker` shell reached Docker Engine 29.10.2. A new login session refreshes group membership for applications started from it.

**Next session** Use a shell with the `docker` group if asked to run the Compose stack.

## 2026-12-18 20:20 ICT — Configure the production database and Redis

**Status** Implementation and local integration checks completed. The Docker daemon socket rejected access from this workspace.

**Request** Update the backend to production mode and configure a Docker Redis cache with the database and API.

**Files** Updated `compose.yml`, `compose.run.yml`, the API Dockerfile, Python requirements, backend config and repository, health route, deployment guides, and the Agent records. Added `compose.test.yml` and `core-system/crm/cache.py`.

**Changes** Made PostgreSQL the default Docker database and added authenticated Redis on an internal Docker network. The API caches staff workspace data for up to 30 seconds per PostgreSQL snapshot. It continues using PostgreSQL during Redis outages. Kept a separate Compose override for the SQLite review stack.

**Verification** Validated both Compose configurations. Ran the workspace tests and checked cache hits, committed updates, expiry, customer access, session revocation, authenticated Redis, and fallback using isolated PostgreSQL 18 and Redis 8.4 processes.

**Next session** Use the deployment guide when starting the stack on a Docker-enabled host. Supply service passwords, provision the first administrator for a new database, and plan a separate migration if existing SQLite data is needed in PostgreSQL.

## 2026-12-18 20:07 ICT — Initialize the agent handoff

**Status** Completed.

**Request** Read the new `Agent/` folder and start documenting and logging agent work.

**Files** Created `Agent/CHANGELOG.md`, `Agent/DOCUMENTATION.md`, and `Agent/PROMPT_HISTORY.md`. Read the existing `Agent/RULES.md`.

**Changes** Captured the current architecture, startup commands, configuration names, workspace behavior, and earlier implementation decisions. Recorded the handoff workflow and the original scope of each task.

**Next session** Read the three handoff files at startup and update this record after the next task.

## 2026-12-18 — Expand the personal profile

**Status** Completed locally.

**Request** Add more personal details that staff and customers can edit in Settings.

**Files** Updated `ui/src/pages/SettingsPage.jsx`, the Khmer and Simplified Chinese locale files, `core-system/crm/repository.py`, both database schema files, and `docs/user-guide.md`.

**Changes** Added full name, job title, organization, contact email, and structured mailing address. The account settings endpoint validates and saves the fields for the signed-in account. Startup creates `user_profile_details` for existing databases.

**Verification** Lint and the production build passed. SQLite checks covered save, reload, clearing an optional field, account isolation, and upgrading a database with existing settings.

**Next session** For profile extensions, update validation, persistence, translations, and the user guide together.

## 2026-12-18 — Add account settings

**Status** Completed locally.

**Request** Add a Settings tab for personal updates and dark mode, and move the language selector there.

**Files** Added `ui/src/pages/SettingsPage.jsx` and `ui/src/appearance.css`. Updated app routes and providers, both workspace layouts, the sign-in screen, the CRM context, locale files, API routes, repository, schema files, README, and user guide.

**Changes** Added staff and customer Settings routes, profile editing, Light/Dark/System modes, account-specific language preferences, and password changes. Sign-in email and password changes require the current password and revoke other sessions.

**Verification** Chromium covered staff and mobile customer flows. SQLite and PostgreSQL checks, lint, and production build passed.

**Next session** Preserve the separation between editable display data and staff assignment references.

## 2026-12-18 — Implement the CRM scope and customer portal

**Status** Completed locally.

**Request** Implement the attached project scope for a tax consultant CRM and add customer workspace features that support service tracking.

**Files** Changed the staff navigation and workflow pages, CRM context and routes, Python API and repository, SQL schemas, localization, and CRM documentation. Added the customer portal, calendar, archive, reservations, contacts and campaigns pages, service progress components, chat and campaign persistence, and workspace integration coverage.

**Changes** Connected reservation intake and conversion, engagement milestones and customer checklists, calendar and activity history, staff contact and campaign tracking, and a company-scoped portal with file chat and service CSV reports.

**Verification** Chromium covered staff and customer workflows. SQLite and PostgreSQL API checks, SQLite schema upgrade, lint, and production build passed.

**Next session** Preserve company access checks when adding customer features. Campaigns record outreach outcomes and use existing delivery tools.
