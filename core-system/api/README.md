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

The login and bootstrap responses include the current user, their `permissions` map, and workspace collections visible to that account. Administrators also receive the `rolePermissions` matrix. The same policy applies to direct API requests, workspace navigation, and record actions. Send JSON for writes, including an empty object for actions that take no fields.

## Endpoints

All paths below are relative to `/api`.

| Area | Method and path | Use |
| --- | --- | --- |
| Health | `GET /health` | Check API availability and the active database profile |
| Session | `POST /auth/login`, `POST /auth/accept`, `POST /auth/logout` | Sign in, accept an invitation, or sign out |
| Workspace | `GET /bootstrap` | Load records available to the signed-in user |
| Clients | `GET /clients`, `POST /clients`, `GET /clients/{id}`, `PATCH /clients/{id}` | List, register, view, or edit client profiles |
| Services | `GET /services` | Get the service catalog |
| Service catalog | `GET /services`, `POST /services`, `PATCH /services/{id}` | View staff service types or add and edit defaults with contract management access |
| Engagements | `GET /engagements`, `POST /engagements`, `GET /engagements/{id}`, `PATCH /engagements/{id}` | Assign services and track their status and contract dates |
| Milestones | `PATCH /engagements/{id}/progress` | Update a milestone's status, date, and customer-facing note |
| Documents | `GET /documents`, `POST /documents`, `GET /documents/{id}`, `PATCH /documents/{id}`, `GET /documents/{id}/attachment` | Manage checklists, update status, and retrieve attachments |
| Tasks | `GET /tasks`, `POST /tasks`, `GET /tasks/{id}`, `PATCH /tasks/{id}`, `POST /tasks/{id}/remind` | Assign work, update deadlines and statuses, or remind assignees |
| Communications | `GET /communications`, `POST /communications`, `GET /communications/{id}`, `PATCH /communications/{id}` | Record interactions, track follow-ups, or toggle reminders |
| Chat | `GET /chat`, `POST /chat`, `GET /chat/{id}`, `PATCH /chat/{id}`, `POST /chat/{id}/messages`, `GET /chat/{id}/messages/{messageId}/attachment` | Open a company conversation, exchange files and messages, and manage archives |
| Internal chat | `GET /internal-chat`, `POST /internal-chat`, `GET /internal-chat/{id}`, `POST /internal-chat/{id}/messages`, `GET /internal-chat/{id}/messages/{messageId}/attachment` | List coworkers and open or use a private conversation between two staff accounts |
| Billing | `GET /invoices`, `POST /invoices`, `GET /invoices/{id}`, `POST /invoices/{id}/payments` | Create invoices and record payments |
| Users | `GET /users`, `POST /users`, `GET /users/{id}`, `PATCH /users/{id}`, `POST /users/{id}/invitation` | Manage members and invitations with administrator access |
| Reservations | `GET /reservations`, `POST /reservations`, `PATCH /reservations/{id}` | Receive consultation requests, schedule appointments, and convert leads |
| History | `GET /history` | Browse staff activity with management access |
| Contacts | `GET /contacts`, `POST /contacts`, `PATCH /contacts/{id}` | Maintain a client contact directory |
| Campaigns | `GET /campaigns`, `POST /campaigns`, `GET /campaigns/{id}`, `PATCH /campaigns/{id}`, `PATCH /campaigns/{id}/recipients/{contactId}` | Plan outreach and record recipient outcomes with management access |

### Common write fields

- **Client** — `companyName`, `registrationNumber`, `contactPerson`, `phone`, `email`, and optionally `primaryService`, `address`, and `status`.
- **Service engagement** — `clientId`, `serviceId`, `owner`, `contractStart`, `contractEnd`, and `status`.
- **Document** — `clientId`, `serviceName`, `documentName`, `status`, and optionally `receivedDate`, `dueDate`, `fileName`, and base64-encoded `fileData` for an attachment up to 10 MB.
- **Task** — `title`, `assignee`, `dueDate`, `priority`, `status`, and optionally `clientId` and `notes`.
- **Communication** — `clientId`, `channel`, `summary`, and optionally `meetingNotes`, `pendingRequest`, `followUpDate`, and `reminderEnabled`.
- **Invoice and payment** — create with `clientId`, `serviceName`, `total`, and `dueDate`. Record a payment with `amount`, `method`, and `date`.
- **Invitation and activation** — create with `name`, `email`, `department`, `role`, and `assignedClients`. For the `User` role, send `customerClientId` with the CRM client ID. Accept with `token` and `password`. The API accepts the former Customer and Service Employee role labels for existing integrations.
- **Service milestone** — send `stageId` from the engagement's `progress.stages`, plus any changed `status`, `dueDate`, or `customerNote` fields.
- **Chat** — start with `clientId`. Send a message with `body`, an optional attachment (`fileName` and `fileData`), and an optional `requestId` to reuse when retrying the same message. For chat transcripts and staff history, pass the response's `nextBefore` value as `?before=` to load earlier entries.
- **Internal chat** starts with `recipientId` from the staff directory returned by `GET /internal-chat`. It uses the same message, attachment, and history fields as client chat. Conversations and downloads are available only to the two participating staff accounts.

Submit dates as `YYYY-MM-DD`. Validation errors return a JSON `error` field. A `401` requires sign-in, a `403` indicates a role restriction, and a `404` indicates a missing or inaccessible record.
