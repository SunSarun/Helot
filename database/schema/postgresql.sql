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

CREATE TABLE IF NOT EXISTS invitations (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS document_files (
    document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    content BYTEA NOT NULL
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

CREATE TABLE IF NOT EXISTS chat_threads (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL UNIQUE REFERENCES clients(id) ON DELETE CASCADE,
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
    CHECK (first_user_id <> second_user_id),
    UNIQUE (first_user_id, second_user_id)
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
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Sent', 'Skipped')),
    PRIMARY KEY (campaign_id, contact_id)
);

CREATE TABLE IF NOT EXISTS campaign_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    actor TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS campaign_events_campaign_idx ON campaign_events (campaign_id, id);
