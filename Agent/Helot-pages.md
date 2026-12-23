# Helot CRM page guide

Reviewed on 23 December 2026. Open [the searchable guide](Helot-guide.html) in a browser or browse the [function index in Markdown](Helot-functions.md). The page links below point to the relevant source code.

[Staff](#staff) · [Client portal](#client-portal) · [Entry and sharing](#entry-and-sharing) · [How it works](#how-it-works)

## Start here

### A company’s journey

[`OverviewPage`](../ui/src/pages/OverviewPage.jsx#L25)

A prospect books a consultation. Staff follow up, convert the request, and assign services to a client company. Each engagement has its own stages and document checklist. Tasks track who does the work. Finance bills completed services, records payments and issues receipts. The client can follow progress and submit documents in a separate portal.

### Who sees what

[`allows`](../core-system/crm/access.py#L35)

Administrators have every staff permission. Managers oversee clients, teams, documents, campaigns, history and reports across companies. Billing and account administration are outside their role. Agents work with assigned companies and their own tasks. Finance employees handle billing and exports for companies they can access and have team chat. Users enter their linked company’s portal. A company admin is a portal member with additional colleague controls.

### People, access and ownership

[`switch`](../core-system/crm/primary_contacts.py#L141)

A client is a company. Contacts are people you can reach. A login grants access, and an agent is a staff member responsible for work. A contact can exist without a login. The primary contact’s linked portal account determines company administration. Staff can switch the primary person from the company’s Users tab. The portal admin can hand over responsibility to an eligible colleague.

### Searching and selecting

[`SelectableList`](../ui/src/components/ui/SelectableList.jsx#L45)

Search within a list and use More filters to narrow it. Some filters appear only when available values differ. On supported lists, check individual rows or select all matching results across pages. Review eligible names and counts before applying changes. Changes run one at a time. Successful edits remain saved if another row fails. Read-only lists may have no checkboxes.

### Files, checklists and sharing

[`FileBrowser`](../ui/src/components/files/FileBrowser.jsx#L179)

Documents tracks what the client owes for a service. Files stores and shares material, including company folders. Chat attachments belong to conversations. Sending a file in chat alone does not mark a checklist item received. A shared billing link gives its holder access to one document until expiry or revocation.

### Moving data

[`TransferMenu`](../ui/src/components/transfer/TransferMenu.jsx#L15)

Staff with permission can import clients, contacts, services and tasks from spreadsheets. Check the preview for invalid or duplicate rows before saving. Supported exports offer Excel, CSV and PDF with selectable rows and columns. Check whether you are exporting the full filtered list or the checked rows. Report summaries have their own export.

## Staff

### Dashboard

`/overview` · [`OverviewPage`](../ui/src/pages/OverviewPage.jsx#L25)

See work needing attention, upcoming dates and totals for your role. Follow a task, missing document, request or collection item to its source. The same dashboard shows different information for an agent and a finance employee.

### Clients

`/clients` · [`ClientsPage`](../ui/src/pages/ClientsPage.jsx#L22)

Find companies by name, code or contact. Filter by attributes such as status, service or agent. Authorized staff can create a company, enter its first contact and set up its initial service. Open a row for the full company record.

### Client record

`/clients/:id` · [`ClientDetailPage`](../ui/src/pages/ClientDetailPage.jsx#L64)

Overview shows company details, service portfolio and activity. Services, Documents, Tasks, Notes and Billing narrow their respective lists to this company. Users brings together contacts and portal accounts. Authorized staff can review proposed company changes, change the agent or primary person, and manage document links in Billing.

### Services

`/services` · [`ServicesPage`](../ui/src/pages/ServicesPage.jsx#L124)

Track the services each company has contracted. Inspect progress, milestones, dates and agents. Managers and administrators can maintain service types, create or edit engagements and handle requests from the portal. A service type is a reusable definition. An engagement belongs to one company.

### Documents

`/documents` · [`DocumentsPage`](../ui/src/pages/DocumentsPage.jsx#L30)

Review the checklist across clients, identify missing files, inspect attachments or add a document request. Mark a file received after review, leave it pending or flag it as missing. The decision affects the checklist the client sees. Requires confidential document access.

### Tasks

`/tasks` · [`TasksPage`](../ui/src/pages/TasksPage.jsx#L80)

Use the board or team list to see priorities, assignees, deadlines and reminders. Move tasks through Not Started, In Progress, Review and Completed. Managers assign work. Agents update their own work. A completed client task can have a report explicitly published to the client.

### Messages

`/communications` · [`CommunicationsPage`](../ui/src/pages/CommunicationsPage.jsx#L26)

Use client conversations for company communication and Team messages for staff chat. Conversations support drafts, replies and attachments. Telegram lets authorized staff reply from the connected bot to people who started it. Call & meeting notes records discussions and follow-up reminders. Finance sees team chat only.

### Calendar

`/calendar` · [`CalendarPage`](../ui/src/pages/CalendarPage.jsx#L49)

Browse a month or select a day for its agenda. Combine task deadlines, contract ends, service stages, documents, follow-ups, invoice dates and consultations according to access. Government deadlines can appear with links to the source.

### Files

`/files` · [`FilesPage`](../ui/src/pages/FilesPage.jsx#L8)

Browse personal storage, team and role folders, items shared with you, and client folders. Upload, preview, download, rename or share according to folder rights. Files in a client folder can be visible to that company. Removing a saved billing document from Files removes its signature and stops its link. The invoice and payments remain in Billing.

### Contacts

`/contacts` · [`ContactsPage`](../ui/src/pages/ContactsPage.jsx#L150)

Find individual people across visible companies. Authorized staff can create and edit additional contacts, archive or restore them, and contact them by configured channels. Primary contacts are protected from the ordinary archive and delete actions. Sending a message does not invite someone to the portal.

### Consultations

`/reservations` · [`ReservationsPage`](../ui/src/pages/ReservationsPage.jsx#L176)

Review public bookings, record notes, schedule a date or convert a prospect into a client. A scheduled booking needs a date. Review the optional update before sending it by email or Telegram. Check uncertain delivery before sending again. Converted bookings retain their conversion status.

### Campaigns

`/campaigns` · [`CampaignsPage`](../ui/src/pages/CampaignsPage.jsx#L287)

Prepare a draft, choose a channel, planned date and eligible contacts, then start tracking or sending. Review each recipient’s outcome and the campaign history. Telegram delivery depends on bot enrollment. Complete, archive or restore the campaign separately from its contacts.

### Billing

`/billing` · [`BillingPage`](../ui/src/pages/BillingPage.jsx#L344)

Clients to collect combines unpaid balances and completed services ready to bill. Create a bill from selected services, optional extras and VAT. All invoices shows due dates, balances and payments. Receipts lists individual payments. Review older drafts separately. Select up to 30 invoices or receipts for combined PDF tools or individual share links.

### Reports

`/reports` · [`ReportsPage`](../ui/src/pages/ReportsPage.jsx#L17)

Filter by period, service and employee to inspect client counts, new business, service starts, task progress and collections. Export the summary for analysis. Some cards show current status regardless of reporting period. Chart access follows permissions. Clients receive separately published task reports.

### History

`/archive` · [`ArchivePage`](../ui/src/pages/ArchivePage.jsx#L173)

Browse finished work, inactive clients, paid invoices where permitted, closed consultations and completed follow-ups. Open the underlying record or review the activity feed. Certain records can return to active work through status changes. This page is not a general recycle bin.

### User accounts

`/users` · [`UsersAccessPage`](../ui/src/pages/UsersAccessPage.jsx#L51)

Administrators review staff and portal logins, invite people, renew invitations, set roles and client assignments, and manage sign-in status. Review the permission breakdown to see what each role can do. An invited member must accept the invitation to activate the account.

### Settings

`/settings` · [`SettingsPage`](../ui/src/pages/SettingsPage.jsx#L197)

Edit your profile, picture, language, theme, password and Telegram notifications. Billing staff manage invoice and receipt links and sharing policy. Administrators configure the Telegram bot, Mini App and email server. Language and appearance shortcuts also appear outside Settings.

## Client portal

### Dashboard

`/portal` · [`PortalOverviewPage`](../ui/src/pages/portal/PortalRecords.jsx#L202)

See what your company needs to do, including outstanding uploads, open services, invoices, upcoming dates and consultations. Follow a card to the relevant record.

### Services

`/portal/services` · [`PortalServicesPage`](../ui/src/pages/portal/PortalRecords.jsx#L331)

Review current engagements and previous service requests. Request another service from the catalog, inspect its requirements and track the response. Cancel a pending request or remove it from the list. Removing a pending request also cancels it.

### Service details

`/portal/services/:id` · [`PortalServicePage`](../ui/src/pages/portal/PortalRecords.jsx#L395)

Open one engagement to review its stage progress, contract details and document checklist. Upload requested material against the correct engagement.

### Documents

`/portal/documents` · [`PortalDocumentsPage`](../ui/src/pages/portal/PortalRecords.jsx#L361)

Filter the company checklist across services. To upload identifies missing items. Awaiting review shows submissions still with staff. Received confirms acceptance. Upload or replace eligible files directly on the request.

### Calendar

`/portal/calendar` · [`PortalCalendarPage`](../ui/src/pages/portal/PortalCalendarPage.jsx#L45)

View your company’s dates by month or day, including document deadlines, service milestones and consultations. Include government deadlines when relevant. Select an agenda entry to reach the record or published source.

### Messages

`/portal/messages` · [`PortalChatPage`](../ui/src/pages/portal/PortalChatPage.jsx#L9)

Talk to the Shalom Solution team in the company conversation or start a one-to-one chat with a colleague from the same company. Review earlier messages, reply, share attachments and return to saved drafts.

### Files

`/portal/files` · [`PortalFilesPage`](../ui/src/pages/portal/PortalFilesPage.jsx#L25)

Browse folders shared with the company and locate documents or attachments sent earlier. Search and filter sent files, see review status, download a copy or remove an eligible upload.

### Reports

`/portal/reports` · [`PortalReportsPage`](../ui/src/pages/portal/PortalReportsPage.jsx#L12)

Read reports published to your company from completed tasks. Search by report details, read the work summary and next steps, and download an attached file when provided.

### Invoices and receipts

`/portal/invoices` · [`PortalInvoicesPage`](../ui/src/pages/portal/PortalInvoicesPage.jsx#L18)

Inspect issued invoices, VAT, line items, payment history and balances. Switch to Receipts to find a payment. Download or share an eligible document and use Manage shared links to review access. If preview payments are enabled, confirming one records a simulated payment without transferring money.

### History

`/portal/archive` · [`PortalArchivePage`](../ui/src/pages/portal/PortalRecords.jsx#L453)

Search completed services and received documents, then follow the link to ended conversations. This view is limited to your company.

### Settings

`/portal/settings` · [`SettingsPage`](../ui/src/pages/SettingsPage.jsx#L197)

Manage personal preferences, password and Telegram alerts. Contact details save immediately. Legal changes such as the registered name or tax ID go to staff for review. Colleagues lists portal members. The company admin can invite colleagues, control sign-in and pass on administration. Invoice and receipt links lets you inspect and stop company links.

## Entry and sharing

### Sign in and accept invitations

`/login` · [`AccessPage`](../ui/src/pages/AccessPage.jsx#L76)

Sign in with an account email and password. Opening an invitation link adds a token and switches this page to activation. Choose language and appearance before signing in. The app routes an authenticated account to the correct workspace.

### Request a consultation

`/registration` · [`AccessPage`](../ui/src/pages/AccessPage.jsx#L76)

Enter company and contact details, choose a service and submit a booking. The confirmation provides a reference and can offer Telegram updates. This creates a consultation request. Portal access requires an invitation.

### Telegram Mini App

`/tg` · [`TelegramMiniApp`](../ui/src/pages/TelegramMiniApp.jsx#L12)

Open Helot inside Telegram. The app checks the Telegram launch data and offers account linking when needed. A notification can point to an internal record. The page also offers a browser sign-in route.

### Shared invoice

`/invoice/:token` · [`SharedDocumentPage`](../ui/src/pages/SharedDocumentPage.jsx#L27)

View the linked invoice and download its PDF without a workspace login while the link works. The view reflects current invoice details. A stored signature can appear with an update notice if the record changed.

### Shared receipt

`/receipt/:token` · [`SharedDocumentPage`](../ui/src/pages/SharedDocumentPage.jsx#L27)

View one payment receipt with its company, invoice reference, amount, date and payment details. The recipient can download its PDF. Expired, stopped or unavailable links cannot provide the document.

### Connection and access states

[`ServiceUnavailablePage`](../ui/src/pages/ServiceUnavailablePage.jsx#L25)

If the server is unavailable before sign-in, review the connection checks, retry or copy the diagnostic log. A signed-in user can see a connection notice while changes are locked. Missing permissions show Access restricted. The root and old dashboard addresses redirect to the staff overview. Unknown portal addresses return to the portal.

## How it works

### Requests and data access

[`_access_snapshot`](../core-system/api/routes.py#L70)

React routes choose a screen. CrmProvider supplies the signed-in user and workspace data. The Python API validates the session and applies role and company scope to the returned records. Narrower resources such as conversations and files load separately. PostgreSQL stores business records. Redis can cache workspace data.

### Payments and receipts

[`_allocate`](../core-system/crm/billing_allocations.py#L26)

Money is allocated in whole cents. For a single invoice the smallest remaining charges are covered first. A combined client payment can span invoices. Each receipt represents a payment and preserves its allocation. Issued financial records are protected against ordinary deletion.

### Signed PDFs and public links

[`_shared_document`](../core-system/api/routes.py#L233)

A drawn or uploaded signature is a visible mark. PDFs are generated from current records each time they are opened. Saved billing files can carry a signature into the shared view. The public view checks for changes after signing. A person holding the link can open the document, so review the preview, audience and expiration before distributing it.

### Background services

[`dispatch`](../core-system/api/routes.py#L1158)

The UI serves the browser app and proxies API calls. The core service handles CRM requests. The Telegram worker processes bot events and queued alerts. The calendar synchronization job imports published deadlines. Configured email delivery uses SMTP. Docker Compose and the native installer provide separate ways to run the system.
