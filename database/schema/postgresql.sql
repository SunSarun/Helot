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
