-- Optional CRM sample records. Run after schema/postgresql.sql.
-- Stable sample IDs allow safe reapplication. No accounts or invitations are created.
BEGIN;

CREATE TEMP TABLE seed_context ON COMMIT DROP AS
SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Phnom_Penh')::date AS day,
       COALESCE((SELECT name FROM users WHERE id = 'PREVIEW-AGENT' AND status = 'Active'
                 ORDER BY created_seq LIMIT 1),
                (SELECT name FROM users WHERE role = 'Administrator' AND status = 'Active'
                 ORDER BY created_seq LIMIT 1), 'Sample team') AS owner,
       COALESCE((SELECT initials FROM users WHERE id = 'PREVIEW-ADMIN' AND status = 'Active'
                 ORDER BY created_seq LIMIT 1),
                (SELECT initials FROM users WHERE role = 'Administrator' AND status = 'Active'
                 ORDER BY created_seq LIMIT 1), 'ST') AS owner_initials;

CREATE TEMP TABLE seed_companies ON COMMIT DROP AS
SELECT * FROM (VALUES
    ('01', 'LT', 'Lotus Trade',       'Wholesale',       'Ari Dara',   'lotus',    'Active',   'srv-mt', 'Monthly Tax Compliance', 'Tax Compliance',       'Recurring • Monthly', '$450',   -48,  12),
    ('02', 'MR', 'Mekong Retail',     'Retail',          'Lina Sok',   'mekong',   'Active',   'srv-bk', 'Bookkeeping',            'Bookkeeping',          'Ongoing engagement',   '$600',   -90,  78),
    ('03', 'SC', 'Sunrise Crafts',    'Manufacturing',  'Kiri Seng',  'sunrise',  'Pending',  'srv-cr', 'Company Registration',   'Company Reg.',         'One-time registration', '$1,100',  -3,  35),
    ('04', 'PC', 'Pandan Consulting', 'Consulting',     'Nita Kim',   'pandan',   'Active',   'srv-ai', 'Annual Tax on Income Declaration', 'Annual Tax on Income', 'Annual filing', '$1,200', -60, 100),
    ('05', 'BH', 'Banyan Hospitality','Hospitality',    'Mony Chea',  'banyan',   'Inactive', 'srv-mf', 'Annual MOC Filing',      'MOC Filing',            'Annual filing',        '$400',  -150,  -8),
    ('06', 'JS', 'Jasmine Studio',    'Creative agency','Mira Heng',  'jasmine',  'Pending',  'srv-tr', 'Tax Review & Advisory',  'Tax Advisory',         'As required',           '$950',    -1,  44)
) AS company(number, initials, name, industry, contact, domain, status,
             service_id, service_name, service_short, cycle, fee, start_offset, end_offset);

INSERT INTO clients (id, code, initials, profile_initials, avatar_bg, avatar_text, company_name,
                     registration_number, business_type, industry, tax_vat_tin, contact_person,
                     phone, email, company_email, address, primary_service, status, created_on,
                     last_activity, assigned_manager, notes)
SELECT 'DEMO-CL-' || number, 'DEMO-' || number, initials, initials, 'bg-[#F3ECF8]', 'text-[#4F2170]',
       name || ' (Sample)', 'DEMO-REG-' || number, 'Private limited company', industry, 'DEMO-TIN-' || number,
       contact, '', 'contact@' || domain || '.example', 'office@' || domain || '.example',
       'Phnom Penh, Cambodia', service_short, status, to_char(day + start_offset, 'DD Mon YYYY'),
       to_char(day - 1, 'DD Mon YYYY'), owner, 'Fictional company for reviewing the CRM.'
FROM seed_companies CROSS JOIN seed_context
ON CONFLICT (id) DO NOTHING;

INSERT INTO engagements (id, client_id, client_name, service_id, service_name, service_short,
                         cycle_label, owner, contract_start, contract_end, status, fee)
SELECT 'ENG-DEMO-' || company.number, client.id, client.company_name, company.service_id,
       company.service_name, company.service_short, company.cycle, context.owner,
       to_char(context.day + company.start_offset, 'DD Mon YYYY'), to_char(context.day + company.end_offset, 'DD Mon YYYY'),
       CASE company.status WHEN 'Inactive' THEN 'Completed' ELSE company.status END, company.fee
FROM seed_companies company
JOIN clients client ON client.id = 'DEMO-CL-' || company.number
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

INSERT INTO engagement_stages (engagement_id, stage_id, status, due_date, customer_note, completed_at)
SELECT 'ENG-DEMO-' || stage.number, stage.stage_id, stage.status,
       to_char(context.day + stage.due_offset, 'YYYY-MM-DD'), stage.note,
       CASE WHEN stage.status = 'Completed' THEN to_char(context.day + stage.due_offset, 'YYYY-MM-DD') ELSE '' END
FROM (VALUES
    ('01', 'collection',  'Completed',   -4, 'Sales and purchase records received.'),
    ('01', 'preparation', 'In Progress',  2, 'Preparing the monthly return.'),
    ('01', 'review',      'Not Started',  5, ''),
    ('01', 'delivery',    'Not Started',  8, ''),
    ('02', 'collection',  'Completed',   -7, 'December bank statements received.'),
    ('02', 'preparation', 'Completed',   -2, 'Bank reconciliation is complete.'),
    ('02', 'review',      'In Progress',  3, 'Reviewing the month-end ledger.'),
    ('02', 'delivery',    'Not Started',  6, ''),
    ('03', 'collection',  'In Progress',  4, 'Waiting for the shareholder resolution.'),
    ('04', 'collection',  'In Progress', 10, 'Gathering the annual supporting documents.'),
    ('05', 'collection',  'Completed',  -18, ''),
    ('05', 'preparation', 'Completed',  -15, ''),
    ('05', 'review',      'Completed',  -12, ''),
    ('05', 'delivery',    'Completed',   -8, 'Example annual declaration filed.')
) AS stage(number, stage_id, status, due_offset, note)
CROSS JOIN seed_context context
ON CONFLICT (engagement_id, stage_id) DO NOTHING;

INSERT INTO documents (id, client_id, client_name, service_name, document_name,
                       received_date, due_date, status, uploaded_by, notes)
SELECT 'DOC-DEMO-' || company.number || '-' || doc.position, client.id, client.company_name,
       company.service_short, doc.title,
       CASE WHEN doc.status = 'Received' THEN to_char(context.day - 6, 'DD Mon YYYY') ELSE '—' END,
       to_char(context.day + doc.due_offset, 'DD Mon YYYY'), doc.status,
       CASE WHEN doc.status = 'Received' THEN context.owner ELSE '' END,
       'Sample checklist item.'
FROM (VALUES
    ('01', 0, 'Monthly sales records',       'Received', -3),
    ('01', 1, 'Expense documents',           'Pending',   2),
    ('01', 2, 'Purchase records',            'Received', -3),
    ('01', 3, 'Withholding tax summary',     'Missing',   4),
    ('02', 0, 'Bank statement',              'Received', -3),
    ('02', 1, 'Cash receipts',               'Received', -2),
    ('02', 2, 'Vendor invoices',             'Received', -2),
    ('03', 0, 'Director identity document', 'Received', -2),
    ('03', 1, 'Shareholder resolution',      'Missing',   4),
    ('03', 2, 'Registered office lease agreement', 'Pending', 6),
    ('04', 0, 'Audited financial statements','Pending',  10),
    ('04', 1, 'Fixed asset register',        'Missing',  10),
    ('04', 2, 'Annual payroll summary',      'Received',  8),
    ('05', 0, 'Director identity document',  'Received', -5),
    ('05', 1, 'Updated company extract',     'Received', -5),
    ('05', 2, 'Annual declaration form',     'Received', -5),
    ('06', 0, 'Previous tax assessment',    'Missing',   8),
    ('06', 1, 'Commercial contracts',        'Pending',  10),
    ('06', 2, 'Cross-border payment summary','Missing',  12)
) AS doc(number, position, title, status, due_offset)
JOIN seed_companies company USING (number)
JOIN clients client ON client.id = 'DEMO-CL-' || company.number
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

INSERT INTO tasks (id, title, client_id, client_name, service_name, assignee, assignee_initials,
                   due_date, due_full_date, priority, status, notes)
SELECT 'DEMO-TASK-' || task.id, task.title, client.id, client.company_name, company.service_name,
       context.owner, context.owner_initials, to_char(context.day + task.due_offset, 'DD Mon'),
       to_char(context.day + task.due_offset, 'DD Mon YYYY'), task.priority, task.status, 'Sample task.'
FROM (VALUES
    ('01', 'Prepare monthly tax return',       '01',  2, 'High',   'In Progress'),
    ('02', 'Collect withholding tax summary',  '01', -2, 'High',   'Not Started'),
    ('03', 'Review reconciled ledger',         '02',  3, 'Normal', 'Review'),
    ('04', 'Send month-end bookkeeping pack',  '02',  6, 'Normal', 'Not Started'),
    ('05', 'Confirm registration documents',   '03',  4, 'Normal', 'In Progress'),
    ('06', 'Check annual supporting records',  '04', 10, 'Normal', 'Not Started'),
    ('07', 'File annual declaration',          '05', -8, 'Normal', 'Completed'),
    ('08', 'Prepare tax advisory consultation','06',  7, 'Normal', 'Not Started')
) AS task(id, title, number, due_offset, priority, status)
JOIN seed_companies company USING (number)
JOIN clients client ON client.id = 'DEMO-CL-' || company.number
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservations (id, full_name, email, phone_number, company_name, profession, service_interest, message, client_id, created_at)
SELECT 'DEMO-RES-' || company.number, client.contact_person, client.email, client.phone,
       client.company_name, client.industry, company.service_name, 'Sample consultation request.',
       client.id, to_char(context.day - 1, 'DD Mon YYYY')
FROM seed_companies company
JOIN clients client ON client.id = 'DEMO-CL-' || company.number
CROSS JOIN seed_context context
WHERE company.number IN ('03', '06')
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservation_updates (reservation_id, status, appointment_date, notes)
SELECT 'DEMO-RES-03', 'Scheduled', to_char(day + 4, 'YYYY-MM-DD'), 'Sample consultation appointment.'
FROM seed_context
ON CONFLICT (reservation_id) DO NOTHING;

INSERT INTO communications (id, client_id, client_name, badge_letter, badge_bg, badge_text, channel,
                            summary, meeting_notes, pending_request, employee, date,
                            follow_up_date, follow_up_full_date, status, status_type, calendar_task, reminder_enabled)
SELECT 'DEMO-COM-' || interaction.number, client.id, client.company_name, left(interaction.channel, 1),
       'bg-[#F3ECF8]', 'text-[#4F2170]', interaction.channel, interaction.summary, 'Sample CRM interaction.',
       interaction.request, context.owner, to_char(context.day - 2, 'DD Mon YYYY'),
       COALESCE(to_char(context.day + interaction.follow_up, 'DD Mon'), ''),
       COALESCE(to_char(context.day + interaction.follow_up, 'DD Mon YYYY'), ''),
       CASE WHEN interaction.follow_up IS NULL THEN 'Completed' ELSE 'Awaiting reply' END,
       CASE WHEN interaction.follow_up IS NULL THEN 'completed' ELSE 'awaiting' END,
       interaction.request, CASE WHEN interaction.follow_up IS NULL THEN 0 ELSE 1 END
FROM (VALUES
    ('01', 'Email',        'Requested the withholding summary', 'Confirm the remaining tax records', 2),
    ('02', 'Client Meeting','Reviewed the December ledger',     '', NULL),
    ('04', 'Phone Call',   'Discussed annual filing documents', 'Check for the financial statements', 7),
    ('05', 'Email',        'Sent annual filing confirmation',   '', NULL)
) AS interaction(number, channel, summary, request, follow_up)
JOIN clients client ON client.id = 'DEMO-CL-' || interaction.number
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

INSERT INTO invoices (id, client_id, client_name, service_name, issued_date, issued_full_date,
                      due_date, due_full_date, total, paid_amount, balance, status)
SELECT 'DEMO-INV-' || invoice.number, client.id, client.company_name, company.service_name,
       to_char(context.day + invoice.issued_offset, 'DD Mon'), to_char(context.day + invoice.issued_offset, 'DD Mon YYYY'),
       to_char(context.day + invoice.due_offset, 'DD Mon'), to_char(context.day + invoice.due_offset, 'DD Mon YYYY'),
       invoice.total, invoice.paid, invoice.total - invoice.paid,
       CASE WHEN invoice.paid = invoice.total THEN 'Paid' WHEN invoice.paid > 0 THEN 'Partial' ELSE 'Unpaid' END
FROM (VALUES
    ('01', -15,  7,  450, 200),
    ('02', -26, -4,  600,   0),
    ('04',  -8, 14, 1200,   0),
    ('05', -30, -8,  400, 400)
) AS invoice(number, issued_offset, due_offset, total, paid)
JOIN seed_companies company USING (number)
JOIN clients client ON client.id = 'DEMO-CL-' || invoice.number
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

INSERT INTO payments (id, invoice_id, date, amount, method, reference)
SELECT 'DEMO-PAY-' || payment.id, 'DEMO-INV-' || payment.number,
       to_char(context.day + payment.offset_days, 'DD Mon YYYY'), payment.amount, 'Bank Transfer',
       'DEMO-TRANSFER-' || payment.id
FROM (VALUES ('01', '01', -5, 200), ('02', '05', -9, 400))
    AS payment(id, number, offset_days, amount)
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

INSERT INTO client_contacts (id, client_id, name, job_title, email, notes)
VALUES
    ('DEMO-CONTACT-01', 'DEMO-CL-01', 'Rina Roeun', 'Finance lead', 'finance@lotus.example', 'Fictional contact.'),
    ('DEMO-CONTACT-02', 'DEMO-CL-02', 'Visal Lim', 'Accounting lead', 'accounting@mekong.example', 'Fictional contact.'),
    ('DEMO-CONTACT-04', 'DEMO-CL-04', 'Srey Mai', 'Operations lead', 'operations@pandan.example', 'Fictional contact.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO campaigns (id, name, channel, planned_on, message, created_at, updated_at)
SELECT 'DEMO-CAMPAIGN-01', 'Annual filing document reminder (Sample)', 'Email',
       to_char(day + 8, 'YYYY-MM-DD'), 'Sample draft reminder to prepare annual filing materials.',
       to_char(day, 'YYYY-MM-DD') || 'T09:00:00+07:00', to_char(day, 'YYYY-MM-DD') || 'T09:00:00+07:00'
FROM seed_context
ON CONFLICT (id) DO NOTHING;

INSERT INTO campaign_recipients (campaign_id, contact_id, contact_name, client_name, destination)
SELECT 'DEMO-CAMPAIGN-01', contact.id, contact.name, client.company_name, contact.email
FROM client_contacts contact JOIN clients client ON client.id = contact.client_id
WHERE contact.id IN ('DEMO-CONTACT-01', 'DEMO-CONTACT-04')
ON CONFLICT (campaign_id, contact_id) DO NOTHING;

INSERT INTO activities (id, initials, avatar_bg, avatar_text, text, target, time, client_id)
SELECT 'DEMO-ACT-' || activity.number, 'DE', 'bg-[#F3ECF8]', 'text-[#4F2170]', activity.description,
       client.company_name, to_char(context.day + activity.offset_days, 'DD Mon YYYY'), client.id
FROM (VALUES
    ('01', 'Sample records received for monthly tax compliance', -4),
    ('02', 'Sample bookkeeping reconciliation completed', -2),
    ('05', 'Sample annual declaration filed', -8)
) AS activity(number, description, offset_days)
JOIN clients client ON client.id = 'DEMO-CL-' || activity.number
CROSS JOIN seed_context context
ON CONFLICT (id) DO NOTHING;

COMMIT;
