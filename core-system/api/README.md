# Shalom Solution CRM API

Start the server from `core-system/` with `python3 -m api`. The default address is `http://127.0.0.1:5000`. The frontend proxies `/api` to this address during local development.

- [routes.py](routes.py) defines the JSON routes, access rules, and client scoping.
- [server.py](server.py) connects the routes to Flask or the standard-library HTTP server.
- [crm/database.py](../crm/database.py) manages connections and schema setup. [crm/repository.py](../crm/repository.py) handles persistence.
- [config.toml](../config.toml) selects SQLite for test mode and PostgreSQL for production mode. The default test file is `core-system/shalom_crm.db`.

## Sign in

Authentication uses the `shalom_session` session cookie. This example uses the local review administrator.

```sh
curl -sS -c /tmp/shalom-crm.cookies \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@email.com","password":"admin"}' \
  http://127.0.0.1:5000/api/auth/login

curl -sS -b /tmp/shalom-crm.cookies \
  http://127.0.0.1:5000/api/bootstrap
```

The login and bootstrap responses include the current user and workspace collections visible to that account. Send JSON for writes, including an empty object for actions that take no fields.

## Endpoints

All paths below are relative to `/api`.

| Area | Method and path | Use |
| --- | --- | --- |
| Health | `GET /health` | Check API availability and the active database profile |
| Session | `POST /auth/login`, `POST /auth/accept`, `POST /auth/logout` | Sign in, accept a staff invitation, or sign out |
| Workspace | `GET /bootstrap` | Load records available to the signed-in user |
| Clients | `GET /clients`, `POST /clients`, `GET /clients/{id}`, `PATCH /clients/{id}` | List, register, view, or edit client profiles |
| Services | `GET /services` | Get the service catalog |
| Engagements | `GET /engagements`, `POST /engagements`, `GET /engagements/{id}`, `PATCH /engagements/{id}` | Assign services and track their status and contract dates |
| Documents | `GET /documents`, `POST /documents`, `GET /documents/{id}`, `PATCH /documents/{id}`, `GET /documents/{id}/attachment` | Manage checklists, update status, and retrieve attachments |
| Tasks | `GET /tasks`, `POST /tasks`, `GET /tasks/{id}`, `PATCH /tasks/{id}`, `POST /tasks/{id}/remind` | Assign work, update deadlines and statuses, or remind assignees |
| Communications | `GET /communications`, `POST /communications`, `GET /communications/{id}`, `PATCH /communications/{id}` | Record interactions, track follow-ups, or toggle reminders |
| Billing | `GET /invoices`, `POST /invoices`, `GET /invoices/{id}`, `POST /invoices/{id}/payments` | Create invoices and record payments |
| Users | `GET /users`, `POST /users`, `GET /users/{id}`, `PATCH /users/{id}`, `POST /users/{id}/invitation` | Manage members and invitations with administrator access |
| Reservations | `GET /reservations`, `POST /reservations` | View requests with management access or submit a public consultation request |

### Common write fields

- **Client** — `companyName`, `registrationNumber`, `contactPerson`, `phone`, `email`, and optionally `primaryService`, `address`, and `status`.
- **Service engagement** — `clientId`, `serviceId`, `owner`, `contractStart`, `contractEnd`, and `status`.
- **Document** — `clientId`, `serviceName`, `documentName`, `status`, and optionally `receivedDate`, `dueDate`, `fileName`, and base64-encoded `fileData` for an attachment up to 10 MB.
- **Task** — `title`, `assignee`, `dueDate`, `priority`, `status`, and optionally `clientId` and `notes`.
- **Communication** — `clientId`, `channel`, `summary`, and optionally `meetingNotes`, `pendingRequest`, `followUpDate`, and `reminderEnabled`.
- **Invoice and payment** — create with `clientId`, `serviceName`, `total`, and `dueDate`. Record a payment with `amount`, `method`, and `date`.
- **Invitation and activation** — create with `name`, `email`, `department`, `role`, and `assignedClients`. Accept with `token` and `password`.

Submit dates as `YYYY-MM-DD`. Validation errors return a JSON `error` field. A `401` requires sign-in, a `403` indicates a role restriction, and a `404` indicates a missing or inaccessible record.
