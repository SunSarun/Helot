-- PostgreSQL schema for the CRM production database.
CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    initials TEXT NOT NULL,
    profile_initials TEXT NOT NULL,
    avatar_bg TEXT NOT NULL,
    avatar_text TEXT NOT NULL,
    company_name TEXT NOT NULL,
    registration_number TEXT NOT NULL,
    business_type TEXT NOT NULL,
    industry TEXT NOT NULL,
    tax_vat_tin TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    company_email TEXT NOT NULL,
    address TEXT NOT NULL,
    primary_service TEXT NOT NULL,
    status TEXT NOT NULL,
    is_new_this_month INTEGER NOT NULL DEFAULT 0,
    created_on TEXT NOT NULL,
    last_activity TEXT NOT NULL,
    assigned_manager TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE TABLE IF NOT EXISTS service_types (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    cycle TEXT NOT NULL,
    default_fee_cents INTEGER NOT NULL CHECK (default_fee_cents >= 0),
    required_docs TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS engagements (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    service_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    service_short TEXT NOT NULL,
    cycle_label TEXT NOT NULL,
    owner TEXT NOT NULL,
    contract_start TEXT NOT NULL,
    contract_end TEXT NOT NULL,
    expiring_soon INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    fee TEXT NOT NULL,
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    document_name TEXT NOT NULL,
    file_name TEXT NOT NULL DEFAULT '',
    file_size TEXT NOT NULL DEFAULT '',
    received_date TEXT NOT NULL DEFAULT '—',
    due_date TEXT NOT NULL,
    status TEXT NOT NULL,
    uploaded_by TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    client_id TEXT NOT NULL DEFAULT '',
    client_name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    assignee TEXT NOT NULL,
    assignee_initials TEXT NOT NULL,
    due_date TEXT NOT NULL,
    due_full_date TEXT NOT NULL,
    priority TEXT NOT NULL,
    status TEXT NOT NULL,
    is_overdue INTEGER NOT NULL DEFAULT 0,
    reminder_sent_at TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE TABLE IF NOT EXISTS communications (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    badge_letter TEXT NOT NULL,
    badge_bg TEXT NOT NULL,
    badge_text TEXT NOT NULL,
    channel TEXT NOT NULL,
    summary TEXT NOT NULL,
    meeting_notes TEXT NOT NULL DEFAULT '',
    pending_request TEXT NOT NULL DEFAULT '',
    employee TEXT NOT NULL,
    date TEXT NOT NULL,
    follow_up_date TEXT NOT NULL DEFAULT '',
    follow_up_full_date TEXT NOT NULL DEFAULT '',
    is_today INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    status_type TEXT NOT NULL,
    calendar_task TEXT NOT NULL DEFAULT '',
    reminder_enabled INTEGER NOT NULL DEFAULT 0,
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    issued_date TEXT NOT NULL,
    issued_full_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    due_full_date TEXT NOT NULL,
    total NUMERIC(12, 2) NOT NULL,
    paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    balance NUMERIC(12, 2) NOT NULL,
    status TEXT NOT NULL,
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL,
    date TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    method TEXT NOT NULL,
    reference TEXT NOT NULL,
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    initials TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL,
    role TEXT NOT NULL,
    status TEXT NOT NULL,
    assigned_clients TEXT NOT NULL,
    last_login TEXT NOT NULL,
    password_hash TEXT NOT NULL DEFAULT '',
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT '' CHECK (language IN ('', 'en', 'km', 'zh-CN')),
    theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('system', 'light', 'dark'))
);

-- Whether the person wants to hear about new messages, in the CRM and on Telegram. Other notifications are separate.
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS message_alerts BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS user_profile_details (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT '',
    job_title TEXT NOT NULL DEFAULT '',
    organization TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '',
    street_address TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    province TEXT NOT NULL DEFAULT '',
    postal_code TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS user_profile_photos (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    image_data TEXT NOT NULL
);

-- A signature someone kept to sign exported PDFs (crm/signatures.py): a PNG (base64) and their title.
CREATE TABLE IF NOT EXISTS user_signatures (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    image_data TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT ''
);

-- A client company's logo: a 256 x 256 WebP (base64) on a white square.
CREATE TABLE IF NOT EXISTS client_logos (
    client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
    image_data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    company_name TEXT NOT NULL,
    profession TEXT NOT NULL,
    service_interest TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    client_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL
);

-- How many hours a sign-in lasts before someone signs in again. Administrators choose it in Settings.
CREATE TABLE IF NOT EXISTS session_settings (
    singleton BOOLEAN PRIMARY KEY CHECK (singleton),
    staff_hours INTEGER NOT NULL DEFAULT 12 CHECK (staff_hours BETWEEN 1 AND 720),
    client_hours INTEGER NOT NULL DEFAULT 12 CHECK (client_hours BETWEEN 1 AND 720)
);
INSERT INTO session_settings (singleton) VALUES (TRUE) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS invitations (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at BIGINT NOT NULL
);

-- Two-step sign-in (crm/two_step.py). An authenticator app's secret is made from `seed` and a key kept outside
-- the database; `key_id` names that key. `last_step` is the time step of the last code used, so each works once.
CREATE TABLE IF NOT EXISTS user_two_step (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    seed TEXT NOT NULL,
    key_id TEXT NOT NULL,
    enabled_at TEXT NOT NULL,
    last_step BIGINT NOT NULL,
    failures INTEGER NOT NULL DEFAULT 0,
    locked_until BIGINT NOT NULL DEFAULT 0
);

-- Codes for someone without their phone, hashed with the same key. Using one deletes it.
CREATE TABLE IF NOT EXISTS user_recovery_codes (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    PRIMARY KEY (user_id, code_hash)
);

-- What waits for a code: a sign-in after its password, or an app being set up (then `seed` is set).
-- 'telegram' is a linked Telegram account opening the Mini App, 'link' one that will be linked.
CREATE TABLE IF NOT EXISTS two_step_challenges (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL CHECK (purpose IN ('password', 'telegram', 'link', 'settings')),
    seed TEXT NOT NULL DEFAULT '',
    telegram_user_id BIGINT NOT NULL DEFAULT 0,
    telegram_name TEXT NOT NULL DEFAULT '',
    expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS document_files (
    document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    content BYTEA NOT NULL
);

-- A customer's portal upload awaiting staff review. Staff verification or rejection clears it.
CREATE TABLE IF NOT EXISTS document_submissions (
    document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_memberships (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS engagement_service_checklists (
    engagement_id TEXT PRIMARY KEY REFERENCES engagements(id) ON DELETE CASCADE,
    required_docs TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS engagement_stages (
    engagement_id TEXT NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
    stage_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Not Started', 'In Progress', 'Completed')),
    due_date TEXT NOT NULL DEFAULT '',
    customer_note TEXT NOT NULL DEFAULT '',
    completed_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (engagement_id, stage_id)
);

CREATE TABLE IF NOT EXISTS reservation_updates (
    reservation_id TEXT PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    appointment_date TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT ''
);
-- The language of the booking form, so messages to the person can start in it ('' if unknown).
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT '';
-- The Telegram username typed on the booking form, without @ ('' if none). Anyone can type any name there,
-- so it is shown to staff and never copied to client_contacts, where a username links a chat.
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS telegram_username TEXT NOT NULL DEFAULT '';
-- Updates sent to the person who booked a consultation, by email or Telegram. A send is claimed
-- here as Sending before anything leaves, so a repeated request never sends twice. `destination`
-- is the email address or Telegram chat ID and never goes to the browser; `recipient` is what
-- staff see (the email address, @username or the person's name).
CREATE TABLE IF NOT EXISTS reservation_messages (
    id TEXT PRIMARY KEY,
    reservation_id TEXT NOT NULL REFERENCES reservations(id),
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    request_id TEXT NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('Email', 'Telegram')),
    destination TEXT NOT NULL,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Sending', 'Sent', 'Failed', 'Unknown')),
    error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    UNIQUE (sender_id, request_id)
);
CREATE INDEX IF NOT EXISTS reservation_messages_reservation_idx ON reservation_messages (reservation_id, created_seq DESC);

CREATE TABLE IF NOT EXISTS chat_threads (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    archived_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS chat_messages (
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    thread_id TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
    sender_name TEXT NOT NULL,
    sender_type TEXT NOT NULL CHECK (sender_type IN ('staff', 'customer')),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    file_name TEXT NOT NULL DEFAULT '',
    file_content BYTEA
);
CREATE INDEX IF NOT EXISTS chat_messages_by_thread ON chat_messages (thread_id, created_seq);

CREATE TABLE IF NOT EXISTS staff_chat_threads (
    id TEXT PRIMARY KEY,
    first_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    second_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    CHECK (first_user_id <> second_user_id)
);
CREATE INDEX IF NOT EXISTS staff_chat_threads_by_second_user ON staff_chat_threads (second_user_id);

CREATE TABLE IF NOT EXISTS staff_chat_messages (
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    thread_id TEXT NOT NULL REFERENCES staff_chat_threads(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    file_name TEXT NOT NULL DEFAULT '',
    file_content BYTEA
);
CREATE INDEX IF NOT EXISTS staff_chat_messages_by_thread ON staff_chat_messages (thread_id, created_seq);

-- Quoted replies, kept apart from the message tables so existing databases need no column changes.
CREATE TABLE IF NOT EXISTS chat_message_replies (
    message_id TEXT PRIMARY KEY REFERENCES chat_messages(id) ON DELETE CASCADE,
    reply_to_id TEXT NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS staff_chat_message_replies (
    message_id TEXT PRIMARY KEY REFERENCES staff_chat_messages(id) ON DELETE CASCADE,
    reply_to_id TEXT NOT NULL REFERENCES staff_chat_messages(id) ON DELETE CASCADE
);

-- One saved, unsent draft per account and conversation.
CREATE TABLE IF NOT EXISTS chat_drafts (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    thread_id TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    reply_to_id TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, thread_id)
);

CREATE TABLE IF NOT EXISTS staff_chat_drafts (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    thread_id TEXT NOT NULL REFERENCES staff_chat_threads(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    reply_to_id TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, thread_id)
);

CREATE INDEX IF NOT EXISTS chat_message_replies_by_target ON chat_message_replies (reply_to_id);
CREATE INDEX IF NOT EXISTS staff_chat_message_replies_by_target ON staff_chat_message_replies (reply_to_id);
CREATE INDEX IF NOT EXISTS chat_drafts_by_thread ON chat_drafts (thread_id);
CREATE INDEX IF NOT EXISTS staff_chat_drafts_by_thread ON staff_chat_drafts (thread_id);

CREATE TABLE IF NOT EXISTS activities (
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    initials TEXT NOT NULL,
    avatar_bg TEXT NOT NULL,
    avatar_text TEXT NOT NULL,
    text TEXT NOT NULL,
    target TEXT NOT NULL,
    time TEXT NOT NULL,
    client_id TEXT NOT NULL DEFAULT ''
);
-- The account name behind an entry, so the feed can show that person's picture.
ALTER TABLE activities ADD COLUMN IF NOT EXISTS actor TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS client_contacts (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    job_title TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
);

ALTER TABLE client_contacts
    ADD COLUMN IF NOT EXISTS telegram_username TEXT NOT NULL DEFAULT '';

-- When a portal customer uploaded the stored file (ISO time), so the client's Files
-- tab lists only their own uploads. Staff uploads set ''. NULL marks files stored
-- before this column existed; those are matched by the uploader's name.
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS customer_uploaded_at TEXT;

-- JSON list of the staff names who own an engagement. Empty means the single
-- name in engagements.owner (rows saved before multiple owners existed).
ALTER TABLE engagements
    ADD COLUMN IF NOT EXISTS owners TEXT NOT NULL DEFAULT '';

ALTER TABLE client_contacts
    ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS client_contacts_client_idx ON client_contacts (client_id);

CREATE TABLE IF NOT EXISTS campaigns (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    channel TEXT NOT NULL,
    planned_on TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'In Progress', 'Completed')),
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaign_recipients (
    campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    contact_id TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    client_name TEXT NOT NULL,
    destination TEXT NOT NULL,
    telegram_chat_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Sent', 'Skipped')),
    PRIMARY KEY (campaign_id, contact_id)
);

ALTER TABLE campaign_recipients
    ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS campaign_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    actor TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS campaign_events_campaign_idx ON campaign_events (campaign_id, id);

-- People who started the Telegram bot. contact_id names a client_contacts row or a
-- client's primary contact ("primary-<client id>"), so it is not a foreign key.
CREATE TABLE IF NOT EXISTS telegram_subscribers (
    chat_id TEXT PRIMARY KEY,
    telegram_user_id TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    contact_id TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Stopped')),
    started_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS telegram_subscribers_contact_idx
    ON telegram_subscribers (contact_id) WHERE contact_id IS NOT NULL;

-- One invite token per contact for t.me/<bot>?start=<token> links.
CREATE TABLE IF NOT EXISTS telegram_invites (
    token TEXT PRIMARY KEY,
    contact_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
);

-- Polling position and bot identity, so restarts neither repeat nor skip updates.
CREATE TABLE IF NOT EXISTS telegram_bot_state (
    singleton BOOLEAN PRIMARY KEY CHECK (singleton),
    bot_id TEXT NOT NULL DEFAULT '',
    bot_username TEXT NOT NULL DEFAULT '',
    update_offset BIGINT NOT NULL DEFAULT 0,
    last_poll_at TEXT NOT NULL DEFAULT '',
    last_error TEXT NOT NULL DEFAULT ''
);

INSERT INTO telegram_bot_state (singleton) VALUES (TRUE) ON CONFLICT DO NOTHING;

-- Telegram Mini App: one CRM account per Telegram account, linked once with the account's password.
CREATE TABLE IF NOT EXISTS telegram_app_links (
    telegram_user_id BIGINT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    linked_at TEXT NOT NULL
);

-- Telegram notifications (crm/telegram_alerts.py): the chat that hears about an account's updates,
-- and whether the person wants them. chat_id is '' while no chat is connected.
CREATE TABLE IF NOT EXISTS telegram_alerts (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    chat_id TEXT NOT NULL DEFAULT '',
    telegram_name TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX IF NOT EXISTS telegram_alerts_chat_idx ON telegram_alerts (chat_id) WHERE chat_id <> '';

-- The one-time t.me/<bot>?start=<token> link from Settings that connects a chat. Only its hash is kept.
CREATE TABLE IF NOT EXISTS telegram_alert_links (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at BIGINT NOT NULL
);

-- Notifications waiting for the bot worker. A row is deleted once it is sent or given up.
CREATE TABLE IF NOT EXISTS telegram_alert_queue (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    details TEXT NOT NULL,
    path TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    send_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS telegram_alert_queue_due_idx ON telegram_alert_queue (send_at);
-- Updates to one conversation or service that have not been sent yet become one notification.
CREATE UNIQUE INDEX IF NOT EXISTS telegram_alert_queue_topic_idx
    ON telegram_alert_queue (user_id, topic) WHERE topic <> '' AND attempts = 0;

-- The CRM's public HTTPS address. The bot's menu button opens <url>/tg.
CREATE TABLE IF NOT EXISTS telegram_app_settings (
    singleton BOOLEAN PRIMARY KEY CHECK (singleton),
    url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS government_tax_deadlines (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    due_date DATE NOT NULL,
    synced_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS stalwart_email_settings (
    singleton BOOLEAN PRIMARY KEY CHECK (singleton),
    username TEXT NOT NULL CHECK (char_length(username) BETWEEN 1 AND 254),
    sender_email TEXT NOT NULL CHECK (char_length(sender_email) BETWEEN 3 AND 254)
);

-- Services a portal customer asked for. Staff assign the service (which creates
-- an engagement and marks the request Approved) or decline it with a reply.
CREATE TABLE IF NOT EXISTS service_requests (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 2000),
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Declined', 'Cancelled')),
    requested_by TEXT NOT NULL DEFAULT '',
    requested_by_name TEXT NOT NULL DEFAULT '',
    requested_at TEXT NOT NULL,
    decided_by TEXT NOT NULL DEFAULT '',
    decided_at TEXT NOT NULL DEFAULT '',
    response TEXT NOT NULL DEFAULT '' CHECK (char_length(response) <= 2000),
    engagement_id TEXT NOT NULL DEFAULT '',
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE INDEX IF NOT EXISTS service_requests_client_idx ON service_requests (client_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS service_requests_one_pending_idx
    ON service_requests (client_id, service_id) WHERE status = 'Pending';

-- Legal company details a portal customer asked to change (company name, registration
-- number, VAT/TIN, business type). changes and previous are JSON objects keyed by the
-- API field name; staff with client edit access approve or decline the request.
CREATE TABLE IF NOT EXISTS client_profile_requests (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    changes TEXT NOT NULL,
    previous TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Declined', 'Cancelled')),
    requested_by TEXT NOT NULL DEFAULT '',
    requested_by_name TEXT NOT NULL DEFAULT '',
    requested_at TEXT NOT NULL,
    decided_by TEXT NOT NULL DEFAULT '',
    decided_at TEXT NOT NULL DEFAULT '',
    response TEXT NOT NULL DEFAULT '' CHECK (char_length(response) <= 2000),
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE UNIQUE INDEX IF NOT EXISTS client_profile_requests_one_pending_idx
    ON client_profile_requests (client_id) WHERE status = 'Pending';

-- Soft deletion: a deleted record keeps all its data. deleted_at (UTC ISO time) is
-- NULL while the record is live; the API hides any record where it is set.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE communications ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE communications ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE client_contacts ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE client_contacts ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
ALTER TABLE staff_chat_messages ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE staff_chat_messages ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
-- The account that sent a client-chat message, so only its author can delete it.
-- Messages sent before this column existed keep '' and cannot be deleted.
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sender_user_id TEXT NOT NULL DEFAULT '';

-- A portal upload the customer deleted before staff reviewed it. The file is kept
-- here and the checklist item goes back to waiting for a file.
CREATE TABLE IF NOT EXISTS deleted_document_files (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id),
    file_name TEXT NOT NULL,
    file_size TEXT NOT NULL DEFAULT '',
    content BYTEA NOT NULL,
    uploaded_by TEXT NOT NULL DEFAULT '',
    uploaded_at TEXT NOT NULL DEFAULT '',
    deleted_at TEXT NOT NULL,
    deleted_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS deleted_document_files_document_idx ON deleted_document_files (document_id);

-- Files on disk (crm/files.py). New files are written under HELOT_FILE_DIR and the
-- rows keep only the storage key and size; older files stay in their BYTEA columns.
-- A disk-backed document_files row stores an empty content value.
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS storage_key TEXT NOT NULL DEFAULT '';
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS byte_size BIGINT;
ALTER TABLE deleted_document_files ADD COLUMN IF NOT EXISTS storage_key TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS file_key TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS file_bytes BIGINT;
ALTER TABLE staff_chat_messages ADD COLUMN IF NOT EXISTS file_key TEXT NOT NULL DEFAULT '';
ALTER TABLE staff_chat_messages ADD COLUMN IF NOT EXISTS file_bytes BIGINT;

-- A file streamed to POST /api/uploads, waiting to be attached to a document or message.
CREATE TABLE IF NOT EXISTS file_uploads (
    id TEXT PRIMARY KEY,
    storage_key TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    byte_size BIGINT NOT NULL CHECK (byte_size > 0),
    sha256 TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    attached_at TEXT
);
CREATE INDEX IF NOT EXISTS file_uploads_pending_idx ON file_uploads (uploaded_by, created_at) WHERE attached_at IS NULL;

-- Completing a task with a client drafts an invoice for Finance to review (status 'Draft').
-- Drafts use a DRF- id until they are issued, which gives them the next INV- number.
-- Discarded drafts are kept and marked deleted.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS task_id TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS deleted_at TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS deleted_by TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS invoices_task_idx ON invoices (task_id) WHERE task_id <> '';

-- Billing completed services. A service's completion is stamped in completed_on; each
-- completion can sit on one invoice line, so it is billed once.
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS completed_on TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12, 2);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS vat_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_type TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS invoice_lines (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE ON UPDATE CASCADE,
    position INTEGER NOT NULL,
    description TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    engagement_id TEXT NOT NULL DEFAULT '',
    completion_key TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS invoice_lines_invoice_idx ON invoice_lines (invoice_id);
CREATE UNIQUE INDEX IF NOT EXISTS invoice_lines_completion_idx
    ON invoice_lines (engagement_id, completion_key) WHERE engagement_id <> '';

-- Client-visible results are published explicitly after a task is completed.
CREATE TABLE IF NOT EXISTS task_reports (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id),
    client_id TEXT NOT NULL REFERENCES clients(id),
    task_title TEXT NOT NULL,
    service_name TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    next_steps TEXT NOT NULL DEFAULT '',
    published_by TEXT NOT NULL,
    author_name TEXT NOT NULL,
    published_at TEXT NOT NULL,
    file_name TEXT NOT NULL DEFAULT '',
    file_key TEXT NOT NULL DEFAULT '',
    byte_size BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS task_reports_client_idx ON task_reports (client_id, published_at DESC);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_preview INTEGER NOT NULL DEFAULT 0 CHECK (is_preview IN (0, 1));

-- A durable claim before provider delivery prevents a browser retry sending twice.
CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT NOT NULL,
    request_id TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    client_id TEXT NOT NULL REFERENCES clients(id),
    contact_name TEXT NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('Email', 'Telegram')),
    destination TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Sending', 'Sent', 'Failed', 'Unknown')),
    error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (sender_id, request_id)
);
CREATE INDEX IF NOT EXISTS contact_messages_contact_idx ON contact_messages (contact_id, created_at DESC);

-- A portal partial-payment retry must not apply the amount again.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS portal_request_id TEXT NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS recorded_by TEXT NOT NULL DEFAULT '';
-- One payment across several open invoices of a company: each invoice keeps its own row, and
-- the rows share a batch ID (empty for a payment on one invoice).
ALTER TABLE payments ADD COLUMN IF NOT EXISTS batch_id TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS payments_portal_request_idx
    ON payments (recorded_by, portal_request_id) WHERE portal_request_id <> '';

-- Conversations can be ended, and a new conversation can start with the same client or
-- colleague, so a client or a pair of colleagues may have several conversations. Ending
-- only closes a conversation to new messages (archived_at, ended_by); nothing is removed.
ALTER TABLE chat_threads DROP CONSTRAINT IF EXISTS chat_threads_client_id_key;
ALTER TABLE chat_threads ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_threads ADD COLUMN IF NOT EXISTS ended_by TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS chat_threads_by_client ON chat_threads (client_id, created_at);
ALTER TABLE staff_chat_threads DROP CONSTRAINT IF EXISTS staff_chat_threads_first_user_id_second_user_id_key;
ALTER TABLE staff_chat_threads ADD COLUMN IF NOT EXISTS archived_at TEXT NOT NULL DEFAULT '';
ALTER TABLE staff_chat_threads ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT '';
ALTER TABLE staff_chat_threads ADD COLUMN IF NOT EXISTS ended_by TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS staff_chat_threads_by_pair ON staff_chat_threads (first_user_id, second_user_id, created_at);

-- Files (crm/drive.py): every staff member's My files (space 'user:<id>'), a team folder per
-- staff role ('role:<Role>'), All staff ('team') and a folder per client company ('client:<id>',
-- for staff who work with the client; the company sees it view only). Folders never move. Deleting marks an item;
-- its file stays on disk and everything inside a deleted folder is hidden with it.
CREATE TABLE IF NOT EXISTS drive_items (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('folder', 'file')),
    parent_id TEXT REFERENCES drive_items(id),
    space TEXT NOT NULL,
    name TEXT NOT NULL,
    storage_key TEXT NOT NULL DEFAULT '',
    byte_size BIGINT NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    deleted_by TEXT NOT NULL DEFAULT '',
    created_seq BIGINT GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX IF NOT EXISTS drive_items_top_idx ON drive_items (space) WHERE parent_id IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS drive_items_parent_idx ON drive_items (parent_id) WHERE deleted_at IS NULL;
-- Who an item is shared with: a staff member, a staff role, all staff, or a client company
-- (view only). A removed or changed share is marked, so who had access stays on record.
CREATE TABLE IF NOT EXISTS drive_shares (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES drive_items(id),
    target_type TEXT NOT NULL CHECK (target_type IN ('user', 'role', 'staff', 'client')),
    target_id TEXT NOT NULL DEFAULT '',
    access TEXT NOT NULL CHECK (access IN ('view', 'edit') AND (target_type <> 'client' OR access = 'view')),
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    removed_at TEXT,
    removed_by TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS drive_shares_active_idx ON drive_shares (item_id, target_type, target_id) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS drive_shares_target_idx ON drive_shares (target_type, target_id) WHERE removed_at IS NULL;

-- Receipt links (crm/receipt_links.py): anyone with the token can open one payment receipt
-- without signing in, until expires_at (30 days after it was made) or until someone stops it.
-- Stopped links are marked, never removed. Times are UTC ISO text in one format.
CREATE TABLE IF NOT EXISTS receipt_links (
    id TEXT PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    payment_id TEXT NOT NULL REFERENCES payments(id),
    created_by TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    stopped_at TEXT,
    stopped_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS receipt_links_payment_idx ON receipt_links (payment_id) WHERE stopped_at IS NULL;
-- A link opens either a payment's receipt (payment_id) or a whole invoice (invoice_id), never both.
ALTER TABLE receipt_links ADD COLUMN IF NOT EXISTS invoice_id TEXT REFERENCES invoices(id);
ALTER TABLE receipt_links ALTER COLUMN payment_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS receipt_links_invoice_idx ON receipt_links (invoice_id) WHERE stopped_at IS NULL;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'receipt_links_one_document' AND conrelid = 'receipt_links'::regclass) THEN
        ALTER TABLE receipt_links ADD CONSTRAINT receipt_links_one_document CHECK (num_nonnulls(payment_id, invoice_id) = 1);
    END IF;
END $$;

-- Links to files in Files (crm/receipt_links.py): anyone with the token can open and download one file
-- without signing in, until expires_at or until someone stops it. The same rules and settings as above.
CREATE TABLE IF NOT EXISTS drive_links (
    id TEXT PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    item_id TEXT NOT NULL REFERENCES drive_items(id),
    created_by TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    stopped_at TEXT,
    stopped_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS drive_links_item_idx ON drive_links (item_id) WHERE stopped_at IS NULL;

-- Invoices and receipts in Files (crm/billing_files.py): the ones someone exported as a PDF or shared by
-- link. A row names one invoice or one payment and keeps the signature put on it. The PDF itself is never
-- stored; it is printed from the record each time. signed_digest tells whether the record changed since.
CREATE TABLE IF NOT EXISTS billing_files (
    id TEXT PRIMARY KEY,
    invoice_id TEXT REFERENCES invoices(id),
    payment_id TEXT REFERENCES payments(id),
    created_by TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    signature_image TEXT NOT NULL DEFAULT '',
    signed_by TEXT NOT NULL DEFAULT '',
    signed_by_name TEXT NOT NULL DEFAULT '',
    signed_title TEXT NOT NULL DEFAULT '',
    signed_at TEXT NOT NULL DEFAULT '',
    signed_digest TEXT NOT NULL DEFAULT '',
    deleted_at TEXT,
    deleted_by TEXT NOT NULL DEFAULT '',
    CONSTRAINT billing_files_one_document CHECK (num_nonnulls(payment_id, invoice_id) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_files_invoice_idx ON billing_files (invoice_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS billing_files_payment_idx ON billing_files (payment_id) WHERE deleted_at IS NULL;

-- A saved primary keeps its person ID through later switches. On the first
-- switch the original contact is saved under its existing primary-<client> ID.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS primary_contact_id TEXT REFERENCES client_contacts(id);
ALTER TABLE client_contacts ADD COLUMN IF NOT EXISTS portal_user_id TEXT REFERENCES users(id);
CREATE OR REPLACE VIEW company_contacts AS
    SELECT k.id, k.client_id,
           CASE WHEN c.primary_contact_id = k.id THEN c.contact_person ELSE k.name END AS name,
           CASE WHEN c.primary_contact_id = k.id THEN c.email ELSE k.email END AS email,
           CASE WHEN c.primary_contact_id = k.id THEN c.phone ELSE k.phone END AS phone,
           k.job_title, k.notes, k.archived, k.telegram_username, k.telegram_chat_id,
           k.portal_user_id, (c.primary_contact_id IS NOT DISTINCT FROM k.id) AS is_primary
    FROM client_contacts k JOIN clients c ON c.id = k.client_id
    WHERE k.deleted_at IS NULL AND c.deleted_at IS NULL
    UNION ALL
    SELECT 'primary-' || id, id, contact_person, email, phone, '', '', 0, '', '', NULL, TRUE
    FROM clients WHERE primary_contact_id IS NULL AND contact_person <> '' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS receipt_link_settings (
    singleton BOOLEAN PRIMARY KEY CHECK (singleton),
    audience TEXT NOT NULL DEFAULT 'everyone' CHECK (audience IN ('everyone', 'staff', 'off')),
    lifetime_days INTEGER NOT NULL DEFAULT 30 CHECK (lifetime_days IN (7, 30, 90))
);
INSERT INTO receipt_link_settings (singleton) VALUES (TRUE) ON CONFLICT DO NOTHING;

-- Private Telegram conversations, separate from portal chat and campaign delivery.
CREATE TABLE IF NOT EXISTS telegram_chat_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bot_id TEXT NOT NULL,
    chat_id TEXT NOT NULL REFERENCES telegram_subscribers(chat_id),
    client_id TEXT,
    sender_id TEXT NOT NULL DEFAULT '',
    sender_name TEXT NOT NULL DEFAULT '',
    request_id TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Received', 'Sending', 'Sent', 'Failed', 'Unknown')),
    error TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (bot_id, sender_id, request_id)
);
CREATE INDEX IF NOT EXISTS telegram_chat_history_idx ON telegram_chat_messages (bot_id, chat_id, id DESC);
-- What a row is: 'text' someone typed; 'start', 'stopped' and 'blocked' mark where a conversation began and
-- ended; the rest are listed in crm/telegram_chat.py.
ALTER TABLE telegram_chat_messages ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'text';
-- The newest message each person has seen in a Telegram conversation.
CREATE TABLE IF NOT EXISTS telegram_chat_reads (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chat_id TEXT NOT NULL REFERENCES telegram_subscribers(chat_id) ON DELETE CASCADE,
    message_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, chat_id)
);
-- Messages sent to a chat from Contacts and Consultations are part of its conversation too.
CREATE INDEX IF NOT EXISTS contact_messages_telegram_idx ON contact_messages (destination) WHERE channel = 'Telegram';
CREATE INDEX IF NOT EXISTS reservation_messages_telegram_idx ON reservation_messages (destination) WHERE channel = 'Telegram';

-- One-time data changes. The API applies each named step once, at startup, in the same
-- transaction that records its name here (crm/database.py).
CREATE TABLE IF NOT EXISTS data_migrations (
    name TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
