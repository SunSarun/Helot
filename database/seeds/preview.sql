-- Fictional PostgreSQL data for the local preview. Run explicitly after schema setup.
-- This transaction never changes existing rows or resets passwords. The one exception fills a
-- missing link: Lantern Supply's primary contact to its sample portal login (its company admin).
BEGIN;

CREATE TEMP TABLE preview_clock ON COMMIT DROP AS
SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Phnom_Penh')::date AS today;

CREATE TEMP TABLE preview_companies ON COMMIT DROP AS
SELECT * FROM (VALUES
    ( 1, 'LS', 'Lantern Supply',       'Wholesale',     'Malis Heng',   'Phnom Penh', 'Active',   'srv-mt',  -38,  21, 1),
    ( 2, 'CF', 'Canopy Foods',         'Manufacturing', 'Dalin Sok',    'Kandal',     'Active',   'srv-bk',  -68,  58, 2),
    ( 3, 'HP', 'Harbor Printworks',    'Printing',      'Narin Tep',    'Phnom Penh', 'Active',   'srv-ai', -123,  45, 0),
    ( 4, 'NF', 'Northbank Freight',    'Logistics',     'Vicheka Lim',  'Sihanoukville','Active', 'srv-ta',  -85,  13, 2),
    ( 5, 'CR', 'Copperleaf Retail',    'Retail',        'Sophea Long',  'Siem Reap',  'Active',   'srv-mt', -158,  26, 3),
    ( 6, 'SR', 'Silver Reed Design',   'Design',        'Ratana Srey',  'Battambang', 'Active',   'srv-tr',  -52,  40, 1),
    ( 7, 'BW', 'Bluewater Workshop',   'Manufacturing', 'Pisey Nou',    'Kampot',     'Pending',  'srv-cr',   -6,  30, 0),
    ( 8, 'KT', 'Kingfisher Tools',     'Wholesale',     'Serey Men',    'Phnom Penh', 'Active',   'srv-bk', -226,  48, 2),
    ( 9, 'AR', 'Amber Roof Hospitality','Hospitality',  'Bopha Sun',    'Siem Reap',  'Active',   'srv-bl',  -17,  35, 1),
    (10, 'CW', 'Cedar Way Imports',    'Distribution',  'Lina Prak',    'Phnom Penh', 'Inactive', 'srv-mf', -270, -12, 4),
    (11, 'GB', 'Greenbank Produce',    'Agriculture',   'Sokha Kao',    'Kampong Cham','Pending', 'srv-cr',   -2,  38, 0),
    (12, 'FC', 'Fieldstone Ceramics',  'Manufacturing', 'Sovann Yim',   'Kandal',     'Active',   'srv-ai',  -96,  62, 3)
) AS company(number, initials, name, industry, contact, province, status, service_id, started, ends, completed_stages);

CREATE TEMP TABLE preview_services ON COMMIT DROP AS
SELECT * FROM (VALUES
    ('srv-mt', 'Monthly Tax Compliance', 'Tax Compliance', 'Recurring • Monthly', 450,
      ARRAY['Monthly sales records', 'Expense documents', 'Purchase records', 'Withholding tax summary']),
    ('srv-bk', 'Bookkeeping', 'Bookkeeping', 'Ongoing engagement', 625,
      ARRAY['Bank statement', 'Cash receipts', 'Vendor invoices']),
    ('srv-ai', 'Annual Tax on Income Declaration', 'Annual Tax on Income', 'Annual filing', 1450,
      ARRAY['Audited financial statements', 'Fixed asset register', 'Annual payroll summary']),
    ('srv-ta', 'Tax Audit & Assessment', 'Tax Audit & Assessment', 'As required', 1800,
      ARRAY['Tax assessment notice', 'Tax returns', 'Supporting schedules']),
    ('srv-tr', 'Tax Review & Advisory', 'Tax Advisory', 'As required', 950,
      ARRAY['Previous tax assessment', 'Commercial contracts', 'Cross-border payment summary']),
    ('srv-cr', 'Company Registration', 'Company Reg.', 'One-time registration', 1100,
      ARRAY['Director identity document', 'Shareholder resolution', 'Registered office lease agreement']),
    ('srv-mf', 'Annual MOC Filing', 'MOC Filing', 'Annual filing', 400,
      ARRAY['Director identity document', 'Updated company extract', 'Annual declaration form']),
    ('srv-bl', 'Business License Registration', 'Business License', 'One-time registration', 800,
      ARRAY['Business registration certificate', 'Registered office lease agreement', 'Business activity summary'])
) AS service(id, name, short_name, cycle, fee, checklist);

INSERT INTO clients (id, code, initials, profile_initials, avatar_bg, avatar_text, company_name,
                     registration_number, business_type, industry, tax_vat_tin, contact_person,
                     phone, email, company_email, address, primary_service, status, created_on,
                     last_activity, assigned_manager, notes)
SELECT 'SAMPLE-CL-' || c.number, 'SAMPLE-' || lpad(c.number::text, 3, '0'), c.initials, c.initials,
       'bg-brand-soft', 'text-brand-text', c.name || ' (Sample)', 'SAMPLE-REG-' || c.number,
       'Private limited company', c.industry, 'SAMPLE-TIN-' || c.number, c.contact,
       '', 'accounts@sample-' || c.number || '.example', 'office@sample-' || c.number || '.example',
       c.province || ', Cambodia', s.short_name, c.status, to_char(today + c.started, 'DD Mon YYYY'),
       to_char(today - CASE WHEN c.status = 'Inactive' THEN 12 ELSE c.number % 6 END, 'DD Mon YYYY'),
       CASE WHEN c.number IN (1, 2, 5) THEN 'Veasna Pen' ELSE 'Chenda Vong' END,
       'Fictional client for the CRM preview.'
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id CROSS JOIN preview_clock
ORDER BY c.number
ON CONFLICT (id) DO NOTHING;

-- Standard salted password hashes for the six public preview passwords.
LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO users (id, initials, name, email, department, role, status, assigned_clients, last_login, password_hash)
VALUES
    ('SAMPLE-ADMIN', 'MA', 'Mina Aun', 'admin@email.com', 'Management', 'Administrator', 'Active', 'All Clients', '', 'e661052f24f8dd6679a87c6689a81bff:84f5a14fc89ee525f0b1add9e178556f8d2026a309e08f059e7d6f59d99c288e'),
    ('SAMPLE-MANAGER', 'CV', 'Chenda Vong', 'manager@email.com', 'Client Services', 'Manager', 'Active', 'All Clients', '', '3fe6bd5652faa574de6625b4460204c1:d4f85ff8d080a72769ef176308aac90d54aea268f34b4166988c38457e176243'),
    ('SAMPLE-AGENT', 'VP', 'Veasna Pen', 'agent@email.com', 'Client Services', 'Agent', 'Active', 'SAMPLE-CL-1, SAMPLE-CL-2, SAMPLE-CL-5', '', '3d4614e6aab034d094388d3b052e1617:c5c7f55b223067c53251a4ce67531ad2f04a20cbfa5ef7c68923ffd98ad2c038'),
    ('SAMPLE-FINANCE', 'MK', 'Monika Khem', 'finance@email.com', 'Finance', 'Finance Employee', 'Active', 'SAMPLE-CL-1, SAMPLE-CL-3, SAMPLE-CL-8', '', '43ae71df59432919faabe3ac5df184e5:0271af19e9fa080e7ac6ff0062f2fc82603a146be327169a2ce5017035e7aa0d'),
    ('SAMPLE-CLIENT', 'MH', 'Malis Heng', 'client@email.com', 'Client', 'User', 'Active', '', '', '4c19f183de37aef62cc29a140116a502:07afaaca25b0b3f116e4b25c630f8948cfd537c8259db704258d8fb7284d1144'),
    -- A colleague Lantern Supply's admin invited to the portal: a company User, not its admin.
    ('SAMPLE-COLLEAGUE', 'SC', 'Sokun Chea', 'colleague@email.com', 'Client Portal', 'User', 'Active', '', '', '0c692001e1be58cef3262c603b8e4932:0a82010a4063a3a423e898e7065295150bc075deac901aebb5a9404052b463e5')
ON CONFLICT (id) DO NOTHING;

INSERT INTO portal_memberships (user_id, client_id)
VALUES ('SAMPLE-CLIENT', 'SAMPLE-CL-1'), ('SAMPLE-COLLEAGUE', 'SAMPLE-CL-1') ON CONFLICT (user_id) DO NOTHING;

INSERT INTO engagements (id, client_id, client_name, service_id, service_name, service_short,
                         cycle_label, owner, contract_start, contract_end, status, fee)
SELECT 'ENG-SAMPLE-' || c.number, client.id, client.company_name, s.id, s.name, s.short_name, s.cycle,
       client.assigned_manager, to_char(today + c.started, 'DD Mon YYYY'),
       to_char(today + c.ends, 'DD Mon YYYY'),
       CASE WHEN c.completed_stages = 4 THEN 'Completed' ELSE c.status END,
       '$' || to_char(s.fee, 'FM9,990')
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id
JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number CROSS JOIN preview_clock
ON CONFLICT (id) DO NOTHING;

INSERT INTO engagement_service_checklists (engagement_id, required_docs)
SELECT 'ENG-SAMPLE-' || c.number, to_json(s.checklist)::text
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id
ON CONFLICT (engagement_id) DO NOTHING;

INSERT INTO engagement_stages (engagement_id, stage_id, status, due_date, customer_note, completed_at)
SELECT 'ENG-SAMPLE-' || c.number, step.id,
       CASE WHEN step.position <= c.completed_stages THEN 'Completed'
            WHEN step.position = c.completed_stages + 1 AND c.status = 'Active' THEN 'In Progress'
            ELSE 'Not Started' END,
       to_char(today + dates.offset_days, 'YYYY-MM-DD'),
       CASE WHEN step.position <= c.completed_stages THEN step.note ELSE '' END,
       CASE WHEN step.position <= c.completed_stages THEN to_char(today + dates.offset_days, 'YYYY-MM-DD') ELSE '' END
FROM preview_companies c CROSS JOIN preview_clock
CROSS JOIN (VALUES
    (1, 'collection', 'We have the initial documents.'),
    (2, 'preparation', 'The working papers are ready.'),
    (3, 'review', 'The reviewer has signed off.'),
    (4, 'delivery', 'The final package has been delivered.')
) AS step(position, id, note)
CROSS JOIN LATERAL (SELECT CASE WHEN c.completed_stages = 4 THEN c.ends - (4 - step.position) * 3
                               ELSE 3 * (step.position - c.completed_stages) - 2 END AS offset_days) dates
ON CONFLICT (engagement_id, stage_id) DO NOTHING;

INSERT INTO documents (id, client_id, client_name, service_name, document_name, received_date,
                       due_date, status, uploaded_by, notes, file_name, file_size)
SELECT 'DOC-SAMPLE-' || c.number || '-' || (item.position - 1), client.id, client.company_name,
       s.short_name, item.name,
       CASE WHEN state.status = 'Received' THEN to_char(today - 14, 'DD Mon YYYY') ELSE '—' END,
       to_char(today + CASE WHEN c.completed_stages = 4 THEN c.ends - 5 ELSE (item.position::int - 2) * 4 END, 'DD Mon YYYY'),
       state.status, CASE WHEN c.number = 1 AND item.position = 2 THEN c.contact
                          WHEN state.status = 'Received' THEN client.assigned_manager ELSE '' END,
       CASE WHEN state.status = 'Missing' THEN 'Please send a complete export for the reporting period.' ELSE '' END,
       CASE WHEN c.number = 1 AND item.position = 2 THEN 'sample-expenses.csv' ELSE '' END,
       CASE WHEN c.number = 1 AND item.position = 2 THEN '1 KB' ELSE '' END
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id
JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number
CROSS JOIN preview_clock CROSS JOIN unnest(s.checklist) WITH ORDINALITY AS item(name, position)
CROSS JOIN LATERAL (SELECT CASE WHEN c.completed_stages >= 2 OR (c.completed_stages = 1 AND item.position = 1)
                               THEN 'Received' WHEN item.position % 2 = 0 THEN 'Pending' ELSE 'Missing' END AS status) state
ON CONFLICT (id) DO NOTHING;

INSERT INTO document_files (document_id, content)
SELECT id, convert_to(E'description,amount_usd
Office supplies,120.50
Local transport,48.00
', 'UTF8')
FROM documents WHERE id = 'DOC-SAMPLE-1-1' AND file_name = 'sample-expenses.csv'
ON CONFLICT (document_id) DO NOTHING;

INSERT INTO document_submissions (document_id, submitted_at)
SELECT d.id, to_char(today - 1, 'DD Mon YYYY')
FROM documents d CROSS JOIN preview_clock
WHERE d.id = 'DOC-SAMPLE-1-1' AND d.file_name = 'sample-expenses.csv' AND d.status = 'Pending'
ON CONFLICT (document_id) DO NOTHING;

INSERT INTO tasks (id, title, client_id, client_name, service_name, assignee, assignee_initials,
                   due_date, due_full_date, priority, status, notes)
SELECT 'SAMPLE-TASK-' || c.number || '-' || work.position, work.title, client.id, client.company_name,
       s.name, client.assigned_manager, CASE WHEN c.number IN (1, 2, 5) THEN 'VP' ELSE 'CV' END,
       to_char(today + work.offset_days, 'DD Mon'), to_char(today + work.offset_days, 'DD Mon YYYY'),
       CASE WHEN work.offset_days < 4 THEN 'High' ELSE 'Normal' END,
       CASE WHEN c.completed_stages = 4 THEN 'Completed'
            WHEN work.position = 2 AND c.completed_stages >= 2 THEN 'Review'
            WHEN work.position = 1 AND c.status = 'Active' THEN 'In Progress' ELSE 'Not Started' END,
       'Record source documents and open questions in the engagement before handoff.'
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id
JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number CROSS JOIN preview_clock
CROSS JOIN LATERAL (VALUES (1, 'Reconcile ' || s.short_name || ' inputs', CASE WHEN c.completed_stages = 4 THEN c.ends - 4 ELSE (c.number % 7) - 3 END),
                           (2, 'Review ' || s.short_name || ' workpapers', CASE WHEN c.completed_stages = 4 THEN c.ends - 1 ELSE (c.number % 10) + 3 END)) work(position, title, offset_days)
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE preview_billing ON COMMIT DROP AS
SELECT c.number, client.id AS client_id, client.company_name, s.name AS service_name, period.months_ago,
       (date_trunc('month', today)::date - make_interval(months => period.months_ago))::date AS issued,
       s.fee AS total,
       CASE WHEN period.months_ago >= 2 OR c.completed_stages = 4 OR c.number % 3 = 0 THEN s.fee
            WHEN c.number % 3 = 1 THEN round(s.fee * 0.40, 2) ELSE 0 END AS paid
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id
JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number CROSS JOIN preview_clock
CROSS JOIN generate_series(0, 3) period(months_ago)
WHERE c.status = 'Active'
  AND (period.months_ago = 0 OR s.id IN ('srv-mt', 'srv-bk'))
  AND (date_trunc('month', today)::date - make_interval(months => period.months_ago))::date >= today + c.started;

INSERT INTO invoices (id, client_id, client_name, service_name, issued_date, issued_full_date,
                      due_date, due_full_date, total, paid_amount, balance, status, subtotal)
SELECT 'SAMPLE-INV-' || number || '-' || months_ago, client_id, company_name, service_name,
       to_char(issued, 'DD Mon'), to_char(issued, 'DD Mon YYYY'), to_char(issued + 14, 'DD Mon'),
       to_char(issued + 14, 'DD Mon YYYY'), total, paid, total - paid,
       CASE WHEN paid = total THEN 'Paid' WHEN paid > 0 THEN 'Partial' ELSE 'Unpaid' END, total
FROM preview_billing
ON CONFLICT (id) DO NOTHING;

-- One line per bill for the month's ongoing work, as staff add it on a new invoice.
INSERT INTO invoice_lines (id, invoice_id, position, description, amount)
SELECT 'SAMPLE-LINE-' || b.number || '-' || b.months_ago, i.id, 1,
       b.service_name || ' — ' || to_char(b.issued, 'FMMonth YYYY'), b.total
FROM preview_billing b JOIN invoices i ON i.id = 'SAMPLE-INV-' || b.number || '-' || b.months_ago
WHERE NOT EXISTS (SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id)
ON CONFLICT (id) DO NOTHING;

INSERT INTO payments (id, invoice_id, date, amount, method, reference)
SELECT 'SAMPLE-PAY-' || number || '-' || months_ago, 'SAMPLE-INV-' || number || '-' || months_ago,
       to_char(least(issued + 7, today), 'DD Mon YYYY'), paid, 'Bank Transfer',
       'SAMPLE-TRANSFER-' || number || '-' || months_ago
FROM preview_billing CROSS JOIN preview_clock WHERE paid > 0
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservations (id, full_name, email, phone_number, company_name, profession,
                          service_interest, message, client_id, created_at)
SELECT 'SAMPLE-RES-' || c.number, c.contact, client.email, '', client.company_name,
       'Private limited company', s.name, 'We would like a timetable and a list of documents for registration.',
       client.id, to_char(today + c.started, 'DD Mon YYYY')
FROM preview_companies c JOIN preview_services s ON s.id = c.service_id
JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number CROSS JOIN preview_clock
WHERE c.status = 'Pending'
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservation_updates (reservation_id, status, appointment_date, notes)
SELECT 'SAMPLE-RES-7', 'Scheduled', to_char(today + 5, 'YYYY-MM-DD'), 'Confirm the registered office lease at the meeting.'
FROM preview_clock
ON CONFLICT (reservation_id) DO NOTHING;

INSERT INTO communications (id, client_id, client_name, badge_letter, badge_bg, badge_text, channel,
                            summary, pending_request, employee, date, follow_up_date, follow_up_full_date,
                            status, status_type, calendar_task, reminder_enabled)
SELECT 'SAMPLE-COM-' || c.number, client.id, client.company_name, 'E', 'bg-brand-soft', 'text-brand-text', 'Email',
       CASE WHEN c.completed_stages >= 3 THEN 'Shared the review summary and confirmed delivery dates'
            ELSE 'Sent the document checklist and agreed on the handoff date' END,
       CASE WHEN c.completed_stages >= 3 THEN '' ELSE 'Confirm the document delivery date' END,
       client.assigned_manager, to_char(today - 3, 'DD Mon YYYY'),
       CASE WHEN c.completed_stages >= 3 THEN '' ELSE to_char(today + c.number, 'DD Mon') END,
       CASE WHEN c.completed_stages >= 3 THEN '' ELSE to_char(today + c.number, 'DD Mon YYYY') END,
       CASE WHEN c.completed_stages >= 3 THEN 'Completed' ELSE 'Awaiting reply' END,
       CASE WHEN c.completed_stages >= 3 THEN 'completed' ELSE 'awaiting' END,
       CASE WHEN c.completed_stages >= 3 THEN '' ELSE 'Follow up on document delivery' END,
       CASE WHEN c.completed_stages >= 3 THEN 0 ELSE 1 END
FROM preview_companies c JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number CROSS JOIN preview_clock
WHERE c.status = 'Active'
ON CONFLICT (id) DO NOTHING;

-- A second person at each active company, who looks after its books. The primary contact is the one on
-- the client record, so this is someone else: saving the same person again would list them twice.
INSERT INTO client_contacts (id, client_id, name, job_title, email, notes)
SELECT 'SAMPLE-CONTACT-' || c.number, client.id, finance.name, 'Finance and operations lead',
       'finance@sample-' || c.number || '.example', 'Sends the monthly records and approves filings.'
FROM preview_companies c JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number
JOIN (VALUES (1, 'Dara Chhim'), (2, 'Kanha Ouk'), (3, 'Rithy Seng'), (4, 'Sreyneang Phan'), (5, 'Vuthy Kim'),
             (6, 'Bunthoeun Mao'), (8, 'Leakhena Sor'), (9, 'Piseth Chan'), (12, 'Sophal Nhem'))
  AS finance(number, name) ON finance.number = c.number
WHERE c.status = 'Active'
ON CONFLICT (id) DO NOTHING;

-- Malis Heng is Lantern Supply's primary contact and signs in as client@email.com, so that
-- login is the company admin. Only fills a missing link; a primary contact chosen since stays.
INSERT INTO client_contacts (id, client_id, name, phone, email, portal_user_id)
SELECT 'primary-' || client.id, client.id, client.contact_person, client.phone, client.email, 'SAMPLE-CLIENT'
FROM clients client
WHERE client.id = 'SAMPLE-CL-1' AND client.primary_contact_id IS NULL AND client.contact_person = 'Malis Heng'
  AND EXISTS (SELECT 1 FROM portal_memberships WHERE user_id = 'SAMPLE-CLIENT' AND client_id = client.id)
ON CONFLICT (id) DO NOTHING;
UPDATE clients SET primary_contact_id = 'primary-SAMPLE-CL-1'
WHERE id = 'SAMPLE-CL-1' AND primary_contact_id IS NULL
  AND EXISTS (SELECT 1 FROM client_contacts WHERE id = 'primary-SAMPLE-CL-1' AND portal_user_id = 'SAMPLE-CLIENT');

-- Silver Reed Design asked for one more service; staff have not answered yet.
INSERT INTO service_requests (id, client_id, service_id, service_name, note, requested_by_name, requested_at)
SELECT 'SAMPLE-SRQ-6', client.id, 'srv-ta', 'Tax Audit & Assessment',
       'We received a letter about a tax audit next quarter and would like help preparing.',
       client.contact_person,
       to_char((today - 1 + time '10:30') AT TIME ZONE 'Asia/Phnom_Penh' AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"+00:00"')
FROM clients client CROSS JOIN preview_clock
WHERE client.id = 'SAMPLE-CL-6'
  AND NOT EXISTS (SELECT 1 FROM service_requests WHERE client_id = client.id AND service_id = 'srv-ta' AND status = 'Pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO campaigns (id, name, channel, planned_on, message, created_at, updated_at)
SELECT 'SAMPLE-CAMPAIGN-01', 'Quarterly records reminder (Sample)', 'Email',
       to_char(today + 9, 'YYYY-MM-DD'), 'Please prepare closing statements and any outstanding supplier invoices.',
       to_char(today - 1, 'YYYY-MM-DD') || 'T09:00:00+07:00', to_char(today - 1, 'YYYY-MM-DD') || 'T09:00:00+07:00'
FROM preview_clock
ON CONFLICT (id) DO NOTHING;

INSERT INTO campaign_recipients (campaign_id, contact_id, contact_name, client_name, destination)
SELECT 'SAMPLE-CAMPAIGN-01', contact.id, contact.name, client.company_name, contact.email
FROM client_contacts contact JOIN clients client ON client.id = contact.client_id
WHERE contact.id IN ('SAMPLE-CONTACT-1', 'SAMPLE-CONTACT-2', 'SAMPLE-CONTACT-5')
ON CONFLICT (campaign_id, contact_id) DO NOTHING;

-- Show the authenticated client's own conversation and a private staff exchange.
INSERT INTO chat_threads (id, client_id, created_at)
SELECT 'CHT-SAMPLE-1', 'SAMPLE-CL-1', to_char(today - 2, 'YYYY-MM-DD') || 'T02:00:00Z'
FROM preview_clock ON CONFLICT (id) DO NOTHING;

INSERT INTO chat_messages (id, thread_id, sender_name, sender_type, body, created_at)
SELECT message.id, thread.id, message.sender, message.kind, message.body,
       to_char(today - 2, 'YYYY-MM-DD') || message.at_time
FROM chat_threads thread CROSS JOIN preview_clock
CROSS JOIN (VALUES
    ('MSG-90897df8d1721b765ce32b3e216433b3dab46282465e3d8e67e97b8560bf6936', 'Malis Heng', 'customer', 'Can we submit the expense export separately from the purchase register?', 'T02:00:00Z'),
    ('MSG-2fea0ad50316fd8ddd03ccb2ccb579e42677731760bdaa64a96d30428f276717', 'Veasna Pen', 'staff', 'Yes. Upload the expense export under Documents so I can review it while you finish the register.', 'T02:30:00Z')
) AS message(id, sender, kind, body, at_time)
WHERE thread.id = 'CHT-SAMPLE-1'
ORDER BY message.at_time
ON CONFLICT (id) DO NOTHING;

INSERT INTO chat_message_replies (message_id, reply_to_id)
SELECT 'MSG-2fea0ad50316fd8ddd03ccb2ccb579e42677731760bdaa64a96d30428f276717', 'MSG-90897df8d1721b765ce32b3e216433b3dab46282465e3d8e67e97b8560bf6936'
WHERE EXISTS (SELECT 1 FROM chat_messages WHERE id = 'MSG-2fea0ad50316fd8ddd03ccb2ccb579e42677731760bdaa64a96d30428f276717')
  AND EXISTS (SELECT 1 FROM chat_messages WHERE id = 'MSG-90897df8d1721b765ce32b3e216433b3dab46282465e3d8e67e97b8560bf6936')
ON CONFLICT (message_id) DO NOTHING;

INSERT INTO staff_chat_threads (id, first_user_id, second_user_id, created_at)
SELECT 'INT-SAMPLE-1', 'SAMPLE-AGENT', 'SAMPLE-MANAGER', to_char(today - 1, 'YYYY-MM-DD') || 'T03:00:00Z'
FROM preview_clock ON CONFLICT (id) DO NOTHING;

INSERT INTO staff_chat_messages (id, thread_id, sender_id, sender_name, body, created_at)
SELECT 'MSG-555ee45777f94a27a9305ca15e5caead25b7ce08b77494aed2a00fd2b247a182', thread.id, 'SAMPLE-MANAGER', 'Chenda Vong',
       'Please flag supplier invoices dated after the reporting period before we review the Lantern Supply return.',
       to_char(today - 1, 'YYYY-MM-DD') || 'T03:00:00Z'
FROM staff_chat_threads thread CROSS JOIN preview_clock WHERE thread.id = 'INT-SAMPLE-1'
ON CONFLICT (id) DO NOTHING;

INSERT INTO activities (id, initials, avatar_bg, avatar_text, text, target, time, client_id)
SELECT 'SAMPLE-ACT-' || c.number, 'CV', 'bg-brand-soft', 'text-brand-text',
       CASE WHEN c.status = 'Inactive' THEN 'Chenda marked the annual filing complete'
            WHEN c.status = 'Pending' THEN 'Chenda opened a consultation request'
            ELSE 'Chenda confirmed the service timetable' END,
       client.company_name, client.last_activity, client.id
FROM preview_companies c JOIN clients client ON client.id = 'SAMPLE-CL-' || c.number
-- History lists activity in the order it was saved, newest last saved first: save the oldest first.
ORDER BY to_date(client.last_activity, 'DD Mon YYYY'), c.number
ON CONFLICT (id) DO NOTHING;

COMMIT;
