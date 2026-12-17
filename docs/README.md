# Shalom Solution CRM — Documentation

Welcome to the documentation hub for **Shalom Solution CRM** (Helot).

## Guides

| Document | Audience | Contents |
| --- | --- | --- |
| [**User Guide (`user-guide.md`)**](user-guide.md) | Management, Service & Finance Staff | Walkthrough of all 10 CRM screens, client onboarding, document checklists, tasks, follow-ups, invoicing, reports, and role-based permissions. |
| [**Developer Guide (`developer-guide.md`)**](developer-guide.md) | Frontend & Backend Engineers | Project architecture, SQLite and PostgreSQL database profiles, REST API reference, Vite proxy configuration, and frontend state synchronization. |
| [**Build Guide (`build.md`)**](build.md) | Developers & DevOps | Local Python/Node setup and Docker Compose build instructions. |
| [**Deployment Guide (`deployment.md`)**](deployment.md) | DevOps | PostgreSQL setup, administrator provisioning, and deployment. |

## Repository layout

| Path | Contents |
| --- | --- |
| [ui/](../ui/) | React routes, shared UI components, translations, and the frontend image |
| [core-system/](../core-system/) | Python API, CRM persistence package, database settings, and admin commands |
| [database/schema/](../database/schema/) | PostgreSQL and SQLite schema templates |
| [database/seeds/](../database/seeds/) | SQLite test fixtures |
| [compose.yml](../compose.yml) and [compose.run.yml](../compose.run.yml) | Image builds and the image-only runtime |
| [archive/](../archive/) | Earlier UI prototypes and the unused SQL placeholder |
