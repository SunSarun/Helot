# Agent changelog

Entries are newest first. Earlier work was reconstructed on December 18, 2026 from the conversation and working tree. Exact completion times for those entries were unavailable.

## 2026-12-19 09:49 ICT — Correct the Overview and Reports charts

**Request** Improve how the charts represent the underlying data.

**Changes** Added zero-based scales, exact values, and expandable data tables for time charts. The Overview separates Review from In Progress and shows overdue tasks as a separate count. Reports counts unique clients per service, compares completed and remaining work on a common task-count scale, and shows amounts and proportions for invoices issued in the selected period. Filtering by service uses invoice service names, including historical names for the same service.

**Verification** npm lint and build passed. Date aggregation checks covered year boundaries, leap years, future dates, and longer histories. Chromium checked chart totals, filters, empty states, and mobile sizing with controlled data, and preview screenshots were reviewed.

## 2026-12-19 09:37 ICT — Refresh the Communications colors

**Request** Make the Communications colors more lively.

**Changes** Applied plum accents to Client messages and teal accents to Internal messages. The active tab, toolbar, selected conversation, message bubbles, and actions follow each palette in light and dark mode.

**Verification** npm lint and build passed. Chromium verified both palettes, theme colors, search placement, and mobile sizing using sample conversations.

## 2026-12-19 09:34 ICT — Move recipient search beside the message tabs

**Request** Place the Communications search close to Client messages and Internal messages.

**Changes** Moved the staff recipient search and Start conversation action into the same toolbar as the tabs. The search stacks below the tabs on smaller screens and opens its results below the field.

**Verification** npm lint and build passed. Chromium verified placement, keyboard and touch selection, and client links that preselect the recipient.

## 2026-12-19 09:31 ICT — Remove the staff sidebar footer

**Request** Remove the Shalom Solution and CRM Workspace label at the bottom left.

**Changes** Removed the footer from the shared staff navigation and deleted its unused CSS.

**Verification** npm lint and build passed. Chromium verified the footer was gone from the desktop sidebar and mobile drawer.

## 2026-12-19 09:29 ICT — Edit service types from the catalog

**Request** Add an edit action for service types in the Services tab.

**Changes** Administrators and managers can edit the name, cycle, default fee, and document checklist for a built-in or custom service type. Updates keep the service ID and apply to new assignments. Existing engagements retain their terms and checklist templates, and historical labels remain available in related filters.

**Verification** npm lint and build and all eight API tests passed. Chromium verified editing a built-in type and assigning it with the updated defaults. API coverage verifies permission checks, duplicate names, and preservation of earlier client checklists.

## 2026-12-19 09:19 ICT — Tint the task board columns

**Request** Apply the progress color to the container as well.

**Changes** The Tasks & Deadlines board now tints each column background and border with its status color. Task cards keep their own surface for readability.

**Verification** npm lint and build passed. Chromium confirmed four distinct column colors in light and dark mode and the stacked layout on mobile.

## 2026-12-19 09:16 ICT — Add color indicators to Tasks & Deadlines

**Request** Add color indicators to the Tasks & Deadlines tab.

**Changes** The Board and Team List use the same colors for task status, priority, and deadline urgency. Overdue and upcoming deadline labels appear separately from workflow status. The detail buttons identify the saved status, and the task editor previews status and priority colors.

**Verification** npm lint and build passed. Chromium verified both layouts, deadline labels, saved changes, and dark mode against a temporary SQLite API.

## 2026-12-19 09:11 ICT — Add an internal messenger tab

**Request** Provide separate tabs for client and internal communication.

**Changes** Communications now includes Client messages and Internal messages. Active staff can search for coworkers, exchange messages and files in private conversations, and read message history. Internal chat uses separate SQLite and PostgreSQL tables and participant-scoped API routes. Finance staff can use internal chat through the same workspace navigation. Existing client conversations and the interaction log remain accessible.

**Verification** npm lint and build and all seven API tests passed. Chromium verified the tabs, colleague search, messages, replies, attachment downloads, and Finance access. The rebuilt preview API is healthy. A rolled back PostgreSQL transaction verified the internal chat writes and participant checks.

## 2026-12-19 09:04 ICT — Add color indicators to Users & Access

**Request** Apply color indicators to the Users & Access tab.

**Changes** The member list and role cards use the same five role colors. The account status button opens the access editor, where the status selector previews the chosen color. The role permission dialog shows Allowed and Restricted as labeled badges.

**Verification** npm lint and build passed. Chromium verified the five role colors, saved account changes, permission badges, dark mode, and mobile layout against a temporary SQLite API.

## 2026-12-19 08:56 ICT — Color service status controls

**Request** Make status changes visible through button color.

**Changes** The Services table uses the status palette on the edit button. The engagement and milestone selectors preview the chosen status color, and saved rows continue to show the status label.

**Verification** npm lint and build passed. Chromium verified saved color changes, dark mode, and the Agent's read-only engagement status against a temporary SQLite API.

## 2026-12-19 08:47 ICT — Add custom service types

**Request** Let staff add types from the Services tab.

**Changes** Administrators and managers can save a name, cycle, default USD fee, and optional checklist. The SQLite and PostgreSQL schemas store custom types alongside the built-in catalog returned by the staff API. Staff screens and forms load that catalog. Assignments use the default fee and can generate the checklist, which the client can see in their assigned engagement. Public consultation choices continue to use the built-in list.

**Verification** npm lint and build and all six existing API tests passed. Chromium verified catalog creation, reload, and assignment through a temporary SQLite API. Verified client checklist visibility and role restrictions. The rebuilt preview API is healthy, and a rolled back PostgreSQL transaction verified catalog and assignment writes.

## 2026-12-19 08:40 ICT — Show all events beside the staff calendar

**Request** Put the calendar on the left and list all events on the right.

**Changes** Updated `CalendarPage.jsx` to show a chronological list of dated events beside the monthly grid and below it on narrow screens. The list includes completed events by default. Selecting a day narrows the list, and All dates restores it. Updated the empty state translations and fixed the link from a follow-up to its interaction record in `CommunicationsPage.jsx`.

**Verification** npm lint and build passed. Chromium confirmed the desktop and mobile layouts, chronological sorting, filters, date selection, and follow-up links.

## 2026-12-19 08:32 ICT — Add account profile pictures

**Request** Add profile pictures for signed-in users.

**Changes** Added upload, replacement, and removal to Personal profile in both workspaces. The account header uses the image when one is saved and initials otherwise. The settings API validates JPG, PNG, and WebP files up to 5 MB and stores a square WebP without the source metadata in `user_profile_photos`. Both database profiles create the table at startup. Updated the Khmer and Simplified Chinese strings and documented the optional Pillow dependency for direct runs.

**Verification** Rebuilt the preview API. Chromium verified upload, replacement, removal, persistence after reload, and account isolation against PostgreSQL. SQLite checks covered dimensions, metadata, upload size, rollback, and removal. The six existing API tests, npm lint, and npm build passed. The standard-library server also started without Pillow.

## 2026-12-19 08:26 ICT — Add client search to the messenger

**Status** Completed in the npm preview UI.

**Request** Make the messenger’s Client field searchable.

**Changes** Replaced the staff dropdown in `ui/src/pages/portal/PortalMessagesPage.jsx` with a searchable picker that matches client names, codes, and IDs from the signed-in workspace. Added keyboard and touch selection, retained client links that preselect a company, and translated the search and empty state in Khmer and Simplified Chinese.

**Verification** npm lint and build passed. Chromium verified name and code filtering, empty results, selection by keyboard, mouse, and touch, the client portal view, and preselection. The start action sent the selected client ID and opened the resulting thread with simulated chat responses.

## 2026-12-19 — Make the Communications workspace a client messenger

**Status** Completed in the running npm preview UI on port 8081.

**Request** Redesign Communications as an internal client messenger with file uploads.

**Files** Updated `ui/src/pages/CommunicationsPage.jsx` and Khmer and Chinese translations. The existing shared messenger component and chat API already supported file attachments, polling, message history, and client-scoped access.

**Changes** Made the messenger the default Communications view, labeled it Client messenger, and kept interaction tracking available as a secondary tab. The messenger includes a client conversation list, create conversation action, attachment picker, file download, and chat history.

**Verification** npm lint and production build passed. Chromium signed in as the preview Administrator and confirmed the messenger and new conversation action render at `/communications`.

## 2026-12-19 — Clear and reseed the preview database

**Status** Completed against the local preview PostgreSQL database `shalom_crm`.

**Request** Clear the database and install the new sample seed after confirming the system is a preview build.

**Files** Updated `database/seeds/postgresql.sql`, `database/seeds/postgresql-test-accounts.sql`, and the database guide. The portal navigation was narrowed to services, messages, and settings in `ui/src/components/layout/PortalLayout.jsx` and `ui/src/App.jsx`.

**Changes** Truncated all application tables and restarted PostgreSQL identities. Applied the test role accounts, sample CRM data, and role accounts again to create the company membership. The account seed is repeatable and the sample seed assigns tasks to Preview Agent.

**Verification** Confirmed five active accounts across Administrator, Manager, Agent, Finance Employee, and User; six sample clients and services; eight tasks assigned to Preview Agent; and the client portal link to Lotus Trade (Sample). Authenticated successfully with all five preview credentials. API health reports production database mode with cache ready, and the npm UI returns HTTP 200.

**Preview credentials** `admin.preview@shalom.example` / `admin-preview`; `manager.preview@shalom.example` / `manager-preview`; `agent.preview@shalom.example` / `agent-preview`; `finance.preview@shalom.example` / `finance-preview`; `client.preview@shalom.example` / `client-preview`.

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
