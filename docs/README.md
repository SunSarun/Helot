# Helot CRM — Documentation

Documentation for **Helot CRM**, the tax consulting workspace for Shalom Solution.

## Guides

| Document | Audience | Contents |
| --- | --- | --- |
| [**User Guide (`user-guide.md`)**](user-guide.md) | Management, Service & Finance Staff | Walkthrough of the CRM screens: client onboarding, document checklists, tasks, follow-ups, messages, campaigns, the Telegram Mini App, invoicing, reports, the client portal, and role-based permissions. |
| [**System Design (`system_design.md`)**](system_design.md) | Engineers | How the system works end to end: request flow, authentication, roles and client scoping, every API route, the data model and persistence rules, the frontend and messenger architecture, containers, configuration, tests, and where to change what. |
| [**Developer Guide (`developer-guide.md`)**](developer-guide.md) | Frontend & Backend Engineers | Project architecture, PostgreSQL setup, REST API reference, Vite proxy configuration, and frontend state synchronization. |
| [**Build Guide (`build.md`)**](build.md) | Developers & DevOps | Local Python/Node setup and Docker Compose build instructions. |
| [**Install without Docker (`install.md`)**](install.md) | DevOps | The `install.sh` script for Ubuntu, Arch Linux and Alpine Linux: settings, services, updates and limits. |
| [**Deployment Guide (`deployment.md`)**](deployment.md) | DevOps | PostgreSQL setup, administrator provisioning, the Telegram bot and Mini App, the Stalwart mail server, deployment, and the production-readiness checklist. |
| [**Project Naming (`project-naming.md`)**](project-naming.md) | Engineers & DevOps | Helot identifiers, environment keys, database migration, and compatibility with saved sessions and settings. |

## Repository layout

| Path | Contents |
| --- | --- |
| [ui/](../ui/) | React routes, shared UI components, translations, and the frontend image |
| [core-system/](../core-system/) | Python API, CRM persistence package, database settings, and admin commands |
| [database/schema/](../database/schema/) | PostgreSQL schema |
| [database/seeds/](../database/seeds/) | Optional PostgreSQL preview data |
| [compose.yml](../compose.yml) and [compose.run.yml](../compose.run.yml) | Image builds and the image-only runtime |

The repository contains no production customer records or production credentials. The optional PostgreSQL preview seed and its six sample logins are for local review only; do not apply them to a production database.
