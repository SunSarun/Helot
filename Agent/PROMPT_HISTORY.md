# Agent prompt history and handoff

This is a project-level summary of the user requests, their outcomes, and the context needed for the next session. Earlier entries were reconstructed on December 18, 2026. Exact completion times were unavailable.

| Date and time | Source | User intent | Outcome and handoff |
| --- | --- | --- | --- |
| 2026-12-18 21:34 ICT | Current model | Refresh sign-in with a stock photo or a contemporary layout and preserve the existing theme. | Added the plum desktop photo panel, mobile form layout, and password visibility control. Carried the design through invitation and consultation screens. npm and Chromium checks passed with the existing API. |
| 2026-12-18 21:26 ICT | Current model | Replace backend status badges with a simple server error page. | Removed the badges and added a 503 page with a short message and Retry. Verified recovery on the same route in Chromium. |
| 2026-12-18 21:23 ICT | Current model | Run the UI through npm, keep Docker focused on the backend, test development, and show backend availability. | Removed the Docker UI container and started Vite on port 8081. Docker serves the production API on port 5001. Verified the status indicator and its recovery in Chromium without stopping production. |
| 2026-12-18 21:12 ICT | Current model | Align the entire CRM with the account roles in the attached initial design. | Adopted Administrator, Manager, Agent, and User, and retained the narrower Finance Employee role. Migrated existing role names and used server permissions for the staff UI. Tests and browser checks passed against the rebuilt local stack. |
| 2026-12-18 20:57 ICT | Current model | Ask about the administrator account. | Confirmed the existing production administrator is active and located the initial password entry in the local environment. |
| 2026-12-18 20:55 ICT | Current model | Add the review test account that should have been included. | Provisioned the existing SQLite-style review employee in PostgreSQL through an optional SQL file. Verified sign-in and sample-client scope. |
| 2026-12-18 20:47 ICT | Current model | Create a PostgreSQL sample SQL file and run it against the active database without adding test accounts. | Created and applied `database/seeds/postgresql.sql`. Reapplication inserted zero rows, and the existing administrator remained the only user. |
| 2026-12-18 20:41 ICT | Current model | Clean up the previous containers and run the UI on port 8081. | Removed the SQLite review containers and moved the production UI to port 8081. Both data volumes were retained and production health was verified. |
| 2026-12-18 20:38 ICT | Current model | Build and run the Docker stack after restarting the host session. | Docker access worked. Built and verified the production stack at port 8082 with PostgreSQL and Redis. Port 8080 was already occupied. The separate SQLite review stack remains on port 8081. |
| 2026-12-18 20:28 ICT | Current model | Explain how to enable Docker daemon access. | The account already belonged to the Docker group. The active session had older group credentials. Verified read access with `docker info` from a `newgrp docker` shell. |
| 2026-12-18 20:20 ICT | Current model | Switch the backend deployment to production and wire a Docker Redis cache to the API and database. | Docker defaults to PostgreSQL with authenticated Redis. Cache keys follow PostgreSQL transaction visibility, and reads fall back to PostgreSQL. Compose configuration and local service integration passed. Docker startup remains unverified because the daemon socket denied access. |
| 2026-12-18 20:07 ICT | Current model | Read the new Agent folder and start documenting and logging work. | Read `Agent/RULES.md`. Initialized the required files and reconstructed the prior CRM work. Continue the startup and maintenance workflow on the next task. |
| 2026-12-18 | Current chat | Add more editable personal information fields to Settings. | Added full name, job title, organization, contact email, and mailing address for staff and customers. Settings remain scoped to the signed-in account. The contact email is separate from the sign-in address. |
| 2026-12-18 | Current chat | Add a Settings tab to update personal details, support dark mode, and move the language selector. The user asked to continue while work was underway. | Shipped shared Settings in both workspaces, account preferences, and password change. Preferences are stored per account. Credential changes require the current password and revoke other sessions. |
| 2026-12-18 | Current chat | Implement the attached tax CRM scope and fill gaps in the customer workspace. | Added the staff workflows and customer portal. Customers join by invitation linked to one company. Campaign delivery uses existing outreach tools. See the changelog for verification. |
| 2026-12-18 | Current chat | Invoked the Pages organization and OpenAI Docs skills before providing a task. | Asked for the intended task. The user then supplied the local CRM scope PDF and asked for implementation in Helot. |

## Next session

- Start by reading [RULES.md](RULES.md), [CHANGELOG.md](CHANGELOG.md), and [DOCUMENTATION.md](DOCUMENTATION.md).
- Inspect Git status before editing. The CRM, Settings, and profile changes were in the shared working tree at initialization.
- Maintain account and company access checks, support both database profiles, and keep the three UI languages in sync.
- Record new requests, decisions, and outcomes here. Update the changelog and architecture documentation as the project changes.
