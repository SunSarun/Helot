<div align="center">
  <img src="ui/src/assets/logo.webp" alt="Shalom Solution Co., Ltd" width="110" />
  <h1>Welcome to Shalom Solution CRM</h1>
  <p>
    <strong>Centralized Client Relationship, Tax Compliance, Document, Task &amp; Billing Management</strong><br />
    Built for <strong>Shalom Solution Co., Ltd</strong> to unify client onboarding, service delivery, deadline tracking, client follow-ups, and invoicing.
  </p>
</div>

---

## Summary

**Shalom Solution CRM** (Project Helot) replaces scattered spreadsheets and manual checklists with a single workspace tailored for tax advisory, compliance, bookkeeping, and corporate registration teams:

- **Client Information Management** — Register client companies, tax/VAT TINs, registration numbers, contacts, and view a 6-tab consolidated client profile (`Overview`, `Services`, `Documents`, `Tasks`, `Communication`, `Billing`).
- **Service Management** — Manage all 8 core Shalom Solution services (`Monthly Tax Compliance`, `Annual Tax on Income Declaration`, `Bookkeeping`, `Tax Audit & Assessment`, `Tax Review & Advisory`, `Company Registration`, `Annual MOC Filing`, `Business License Registration`) and track contract expiration dates.
- **Document Center** — Auto-generate required document checklists per service, upload files, record received dates, and filter missing/pending items.
- **Tasks & Deadlines** — Assign work across employees on an interactive Kanban board (`Not Started`, `In Progress`, `Review`, `Completed`) or Team List, monitor overdue items, and send deadline reminders.
- **Client Communications & Follow-up** — Record calls, emails, and meeting notes alongside pending client requests and a chronological Follow-up Calendar.
- **Billing & Invoices** — Issue invoices, record full or partial payments with payment dates/methods, and monitor overdue balances.
- **Reports & Analytics** — Track active/new/inactive clients, service distribution, employee task progress, pending documents, and payment collection with CSV export.
- **Users & Access** — Manage Administrator, Manager, Agent, User, and Finance Employee roles with client assignments and invitation-based onboarding.

---

## Tech Stack

| Layer | Technology | Location |
| --- | --- | --- |
| **Frontend UI** | React 19, Vite 8, Tailwind CSS v4, React Router, Lucide Icons | [`ui/`](ui/) |
| **Backend API** | Python 3, Flask 3.1 (with built-in stdlib HTTP fallback), REST JSON | [`core-system/`](core-system/) |
| **Test database** | SQLite with local sample data | [`core-system/config.toml`](core-system/config.toml) |
| **Production database** | PostgreSQL | [`database/schema/postgresql.sql`](database/schema/postgresql.sql) |
| **Production cache** | Redis | [`compose.run.yml`](compose.run.yml) |

---

## Quick Start (Local Development)

Start the backend with Docker and run the UI with npm. Vite proxies API requests to the Docker backend on port 5001.

```bash
docker compose up -d --build --wait
cd ui
npm ci
npm run dev -- --host 127.0.0.1 --port 8081
```

Open the URL printed by Vite. If the API is unavailable, the CRM shows a service unavailable page with a retry button. Open **Settings** after signing in to choose English, Khmer, or Simplified Chinese and set your appearance preference.

The separate SQLite review backend has sample credentials. Use `admin@email.com` / `admin` for administrator access or `user@email.com` / `user` for an assigned-client Agent account. [SQLite review setup](docs/deployment.md#local-sqlite-review-stack)

Docker Compose defaults to PostgreSQL with Redis caching. The deployment guide covers production credentials, the first administrator account, and the separate SQLite review stack. [Deployment guide](docs/deployment.md)

---

## Documentation

- [**Documentation Hub**](docs/README.md)
- [**User Guide (End-User Manual)**](docs/user-guide.md) — Step-by-step instructions for every CRM screen and workflow.
- [**Developer Guide (Architecture, Database Profiles & API Reference)**](docs/developer-guide.md) — Data model, REST endpoints, frontend state sync, and customization.
- [**Build Guide**](docs/build.md) & [**Deployment Notes**](docs/deployment.md)

---

## Authors

- [@Sun Sarun](https://sarun.dev/)
- @Cheat Chanlyhour
- @So Meta
- @Math Ly
