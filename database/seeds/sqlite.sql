-- Local SQLite fixture data. Apply after schema/sqlite.sql.
-- Production runs only schema/postgresql.sql.
-- IDs and existing user passwords are preserved when the fixture is reapplied.

BEGIN IMMEDIATE;

INSERT OR IGNORE INTO clients (id, code, initials, profile_initials, avatar_bg, avatar_text, company_name, registration_number, business_type, industry, tax_vat_tin, contact_person, phone, email, company_email, address, primary_service, status, is_new_this_month, created_on, last_activity, assigned_manager, notes) VALUES
    ('CL-001', 'CL-0001', 'AC', 'ABC', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'ABC Company', '123456789', 'Trading company', 'Import & Wholesale Distribution', 'K001-123456789', 'Dara Sok', '012 345 678', 'dara@abc-company.example', 'admin@abc-company.example', 'Sangkat Tonle Bassac, Phnom Penh', 'Tax Compliance', 'Active', 0, '04 Aug 2025', '12 Dec 2026', 'Lina Chan', 'Priority trading client with recurring monthly tax compliance and bookkeeping.'),
    ('CL-002', 'CL-0002', 'MT', 'MT', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Mekong Trading', '234567891', 'Logistics & Distribution', 'Freight & Supply Chain', 'K002-234567891', 'Lina Chan', '012 456 789', 'lina@mekong-trading.example', 'finance@mekong-trading.example', 'Street 271, Khan Meanchey, Phnom Penh', 'Bookkeeping', 'Active', 0, '18 Sep 2025', '11 Dec 2026', 'Dara Sok', 'Requires monthly bank reconciliation by the 20th of each month.'),
    ('CL-003', 'CL-0003', 'BF', 'BF', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Bright Future Co.', '345678912', 'Consulting Services', 'Education & Corporate Training', 'K003-345678912', 'Sareth Kim', '015 111 222', 'sareth@brightfuture.example', 'info@brightfuture.example', 'Russian Blvd, Khan Toul Kork, Phnom Penh', 'MOC Filing', 'Active', 1, '02 Dec 2026', '10 Dec 2026', 'Sareth Kim', 'Annual MOC filing due before year-end; director ID pending verification.'),
    ('CL-004', 'CL-0004', 'SG', 'SG', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Sovann Group', '456789123', 'Real Estate & Development', 'Commercial Property', 'K004-456789123', 'Kanha Ly', '016 222 333', 'kanha@sovanngroup.example', 'accounts@sovanngroup.example', 'Norodom Blvd, Khan Daun Penh, Phnom Penh', 'Tax Advisory', 'Pending', 1, '05 Dec 2026', '09 Dec 2026', 'Kanha Ly', 'Onboarding tax advisory engagement; awaiting signed contract countersignature.'),
    ('CL-005', 'CL-0005', 'GB', 'GB', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Golden Bridge Ltd.', '567891234', 'Manufacturing', 'Garment & Packaging', 'K005-567891234', 'Vuthy Heng', '017 333 444', 'vuthy@goldenbridge.example', 'legal@goldenbridge.example', 'National Road 4, Khan Kamboul, Phnom Penh', 'Company Reg.', 'Active', 0, '11 Jan 2026', '08 Dec 2026', 'Vuthy Heng', 'Subsidiary registration completed; transitioning to annual license maintenance.'),
    ('CL-006', 'CL-0006', 'LR', 'LR', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Lotus Retail', '678912345', 'Retail & Consumer Goods', 'Supermarket Chain', 'K006-678912345', 'Malis Chea', '010 444 555', 'malis@lotusretail.example', 'ops@lotusretail.example', 'Monivong Blvd, Khan Chamkar Mon, Phnom Penh', 'Tax Compliance', 'Inactive', 0, '14 Mar 2025', '05 Dec 2026', 'Lina Chan', 'Account paused pending contract renewal review.'),
    ('CL-007', 'CL-0007', 'AD', 'AD', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Angkor Digital', '789123456', 'Technology & Software', 'SaaS & IT Services', 'K007-789123456', 'Bora Noun', '098 555 666', 'bora@angkordigital.example', 'hello@angkordigital.example', 'Koh Pich, Khan Chamkar Mon, Phnom Penh', 'Bookkeeping', 'Active', 1, '01 Dec 2026', '03 Dec 2026', 'Dara Sok', 'Fast-growing tech client with quarterly reviews and monthly bookkeeping.'),
    ('CL-008', 'CL-0008', 'KH', 'KH', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Khmer Horizon Tours', '891234567', 'Hospitality & Tourism', 'Travel Agency', 'K008-891234567', 'Sophea Rin', '011 777 888', 'sophea@khmerhorizon.example', 'contact@khmerhorizon.example', 'Sivatha Blvd, Siem Reap', 'Business License', 'Active', 0, '22 May 2026', '01 Dec 2026', 'Vuthy Heng', 'Tourism license renewal and annual tax compliance.'),
    ('CL-009', 'CL-0009', 'PP', 'PP', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Phnom Penh Agro Co.', '912345678', 'Agribusiness', 'Rice & Export', 'K009-912345678', 'Rithy Meas', '077 888 999', 'rithy@ppagro.example', 'admin@ppagro.example', 'National Road 6, Chroy Changvar, Phnom Penh', 'Tax Audit & Assessment', 'Active', 1, '04 Dec 2026', '04 Dec 2026', 'Kanha Ly', 'Undergoing comprehensive 2024–2025 tax audit defense.'),
    ('CL-010', 'CL-010', 'BS', 'BS', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Bayon Solar Energy', '112233445', 'Renewable Energy', 'Solar Engineering', 'K010-112233445', 'Narin Touch', '089 234 567', 'narin@bayonsolar.example', 'finance@bayonsolar.example', 'Mao Tse Toung Blvd, Phnom Penh', 'Annual Tax on Income', 'Pending', 0, '19 Jul 2026', '29 Nov 2026', 'Sareth Kim', 'Preparing annual tax on income declaration.');

INSERT OR IGNORE INTO engagements (id, client_id, client_name, service_id, service_name, service_short, cycle_label, owner, contract_start, contract_end, expiring_soon, status, fee) VALUES
    ('ENG-001', 'CL-001', 'ABC Company', 'srv-mt', 'Monthly Tax Compliance', 'Tax Compliance', 'Recurring • Monthly', 'Lina Chan', '01 Jan 2026', '31 Dec 2026', 1, 'Active', '$450/mo'),
    ('ENG-002', 'CL-001', 'ABC Company', 'srv-bk', 'Bookkeeping', 'Bookkeeping', 'Ongoing engagement', 'Lina Chan', '01 Jan 2026', '30 Jun 2027', 0, 'Active', '$600/mo'),
    ('ENG-003', 'CL-001', 'ABC Company', 'srv-ai', 'Annual Tax on Income Declaration', 'Annual Tax on Income', 'Annual filing', 'Sareth Kim', '01 Dec 2026', '31 Mar 2027', 0, 'Pending', '$1,200'),
    ('ENG-004', 'CL-002', 'Mekong Trading', 'srv-bk', 'Bookkeeping', 'Bookkeeping', 'Ongoing engagement', 'Dara Sok', '15 Jan 2026', '15 Jan 2027', 1, 'Active', '$600/mo'),
    ('ENG-005', 'CL-003', 'Bright Future Co.', 'srv-mf', 'Annual MOC Filing', 'MOC Filing', 'Annual filing', 'Sareth Kim', '01 Dec 2026', '20 Dec 2026', 1, 'Pending', '$400'),
    ('ENG-006', 'CL-004', 'Sovann Group', 'srv-tr', 'Tax Review & Advisory', 'Tax Advisory', 'As required', 'Kanha Ly', '01 Nov 2026', '31 Jan 2027', 0, 'Active', '$1,800'),
    ('ENG-007', 'CL-005', 'Golden Bridge Ltd.', 'srv-cr', 'Company Registration', 'Company Reg.', 'One-time', 'Vuthy Heng', '10 Oct 2026', '—', 0, 'Completed', '$1,100'),
    ('ENG-008', 'CL-006', 'Lotus Retail', 'srv-mt', 'Monthly Tax Compliance', 'Tax Compliance', 'Recurring • Monthly', 'Lina Chan', '18 Dec 2025', '18 Dec 2026', 1, 'Active', '$450/mo'),
    ('ENG-009', 'CL-007', 'Angkor Digital', 'srv-bk', 'Bookkeeping', 'Bookkeeping', 'Ongoing engagement', 'Dara Sok', '10 Feb 2026', '10 Feb 2027', 0, 'Active', '$600/mo'),
    ('ENG-010', 'CL-009', 'Phnom Penh Agro Co.', 'srv-ta', 'Tax Audit & Assessment', 'Tax Audit', 'As required', 'Kanha Ly', '04 Dec 2026', '28 Feb 2027', 0, 'Active', '$2,500'),
    ('ENG-011', 'CL-008', 'Khmer Horizon Tours', 'srv-bl', 'Business License Registration', 'Business License', 'One-time', 'Vuthy Heng', '15 Nov 2026', '30 Dec 2026', 1, 'Active', '$850');

INSERT OR IGNORE INTO documents (id, client_id, client_name, service_name, document_name, file_name, file_size, received_date, due_date, status, uploaded_by, notes) VALUES
    ('DOC-001', 'CL-001', 'ABC Company', 'Tax Compliance', 'Monthly sales records', 'ABC_Sales_Nov2026.pdf', '1.4 MB', '12 Dec 2026', '15 Dec 2026', 'Received', 'Lina Chan', 'Verified against VAT invoice book.'),
    ('DOC-002', 'CL-001', 'ABC Company', 'Tax Compliance', 'Expense documents', '', '', '—', '17 Dec 2026', 'Missing', '', 'Requested from Dara Sok on 12 Dec; awaiting courier packet.'),
    ('DOC-003', 'CL-002', 'Mekong Trading', 'Bookkeeping', 'Bank statement', 'Mekong_ABA_Nov2026.pdf', '820 KB', '11 Dec 2026', '14 Dec 2026', 'Received', 'Dara Sok', 'ABA and ACLEDA statements reconciled.'),
    ('DOC-004', 'CL-003', 'Bright Future Co.', 'MOC Filing', 'Director identity document', 'Passport_Scan_Draft.pdf', '640 KB', '—', '18 Dec 2026', 'Pending', 'Sareth Kim', 'Submitted low-res scan; awaiting certified copy verification.'),
    ('DOC-005', 'CL-004', 'Sovann Group', 'Tax Advisory', 'Previous tax assessment', 'Sovann_GDT_Assessment_2025.pdf', '2.1 MB', '10 Dec 2026', '12 Dec 2026', 'Received', 'Kanha Ly', 'Reviewed by senior tax manager.'),
    ('DOC-006', 'CL-006', 'Lotus Retail', 'Tax Compliance', 'Purchase records', '', '', '—', '16 Dec 2026', 'Missing', '', 'Supplier VAT receipts outstanding for November.'),
    ('DOC-007', 'CL-007', 'Angkor Digital', 'Bookkeeping', 'Cash receipts', 'Angkor_CashReceipts_Dec.xlsx', '490 KB', '13 Dec 2026', '15 Dec 2026', 'Received', 'Dara Sok', 'All digital invoices matched.'),
    ('DOC-008', 'CL-001', 'ABC Company', 'Bookkeeping', 'Bank statement', 'ABC_Bank_Nov2026.pdf', '1.1 MB', '11 Dec 2026', '15 Dec 2026', 'Received', 'Lina Chan', 'Confirmed.'),
    ('DOC-009', 'CL-001', 'ABC Company', 'Annual Tax on Income', 'Fixed asset register', '', '', '—', '22 Dec 2026', 'Pending', '', 'Pending depreciation schedule confirmation.'),
    ('DOC-010', 'CL-009', 'Phnom Penh Agro Co.', 'Tax Audit & Assessment', 'General ledger export', '', '', '—', '19 Dec 2026', 'Missing', '', 'Required for GDT tax audit response.');

INSERT OR IGNORE INTO tasks (id, title, client_id, client_name, service_name, assignee, assignee_initials, due_date, due_full_date, priority, status, is_overdue, reminder_sent_at, notes) VALUES
    ('TSK-001', 'Collect expense documents', 'CL-001', 'ABC Company', 'Monthly Tax Compliance', 'Lina Chan', 'LC', '18 Dec', '18 Dec 2026', 'High', 'Not Started', 0, '', 'Follow up with ABC accounting team for November supplier receipts.'),
    ('TSK-002', 'Verify registration details', 'CL-005', 'Golden Bridge Ltd.', 'Company Registration', 'Vuthy Heng', 'VH', '20 Dec', '20 Dec 2026', 'Normal', 'Not Started', 0, '', 'Confirm final MOC certificate registration numbers.'),
    ('TSK-003', 'Prepare contract renewal', 'CL-006', 'Lotus Retail', 'Monthly Tax Compliance', 'Kanha Ly', 'KL', '23 Dec', '23 Dec 2026', 'Normal', 'Not Started', 0, '', 'Draft 2027 annual retainer proposal.'),
    ('TSK-004', 'Prepare monthly tax return', 'CL-002', 'Mekong Trading', 'Monthly Tax Compliance', 'Dara Sok', 'DS', '19 Dec', '19 Dec 2026', 'Normal', 'In Progress', 0, '', 'Drafting e-Filing return on GDT portal.'),
    ('TSK-005', 'Monthly bookkeeping', 'CL-001', 'ABC Company', 'Bookkeeping', 'Sareth Kim', 'SK', '21 Dec', '21 Dec 2026', 'High', 'In Progress', 0, '', 'Reconciling inventory purchases and sales ledger.'),
    ('TSK-006', 'Review tax records', 'CL-001', 'ABC Company', 'Monthly Tax Compliance', 'Lina Chan', 'LC', '22 Dec', '22 Dec 2026', 'Normal', 'In Progress', 0, '', 'Cross-check VAT input credits.'),
    ('TSK-007', 'Review bookkeeping records', 'CL-003', 'Bright Future Co.', 'Bookkeeping', 'Sareth Kim', 'SK', '20 Dec', '20 Dec 2026', 'High', 'Review', 0, '', 'Manager sign-off pending.'),
    ('TSK-008', 'Approve service documents', 'CL-006', 'Lotus Retail', 'Monthly Tax Compliance', 'Dara Sok', 'DS', '22 Dec', '22 Dec 2026', 'Normal', 'Review', 0, '', 'Verify compliance checklist before archiving.'),
    ('TSK-009', 'Verify bank statement', 'CL-002', 'Mekong Trading', 'Bookkeeping', 'Vuthy Heng', 'VH', '23 Dec', '23 Dec 2026', 'Normal', 'Review', 0, '', 'Match closing balance with general ledger.'),
    ('TSK-010', 'Complete MOC filing', 'CL-004', 'Sovann Group', 'Annual MOC Filing', 'Kanha Ly', 'KL', '12 Dec', '12 Dec 2026', 'Normal', 'Completed', 0, '', 'Submitted online and downloaded receipt.'),
    ('TSK-011', 'Update client profile', 'CL-007', 'Angkor Digital', 'Bookkeeping', 'Lina Chan', 'LC', '11 Dec', '11 Dec 2026', 'Normal', 'Completed', 0, '', 'Updated VAT TIN and secondary contact.'),
    ('TSK-012', 'Issue invoice', 'CL-005', 'Golden Bridge Ltd.', 'Company Registration', 'Kanha Ly', 'KL', '10 Dec', '10 Dec 2026', 'Normal', 'Completed', 0, '', 'Sent PDF invoice to client finance contact.'),
    ('TSK-013', 'Submit audit objection letter', 'CL-009', 'Phnom Penh Agro Co.', 'Tax Audit & Assessment', 'Kanha Ly', 'KL', '13 Dec', '13 Dec 2026', 'High', 'In Progress', 1, '14 Dec 2026', 'Overdue pending client signature on supporting annex.');

INSERT OR IGNORE INTO communications (id, client_id, client_name, badge_letter, badge_bg, badge_text, channel, summary, meeting_notes, pending_request, employee, date, follow_up_date, follow_up_full_date, is_today, status, status_type, calendar_task, reminder_enabled) VALUES
    ('COM-001', 'CL-001', 'ABC Company', 'C', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Phone Call', 'Requested missing expense documents', 'Spoke with Dara Sok regarding November expense vouchers and fuel receipts needed for monthly VAT filing.', 'Client to courier November expense folder', 'Dara Sok', '12 Dec 2026', '15 Dec', '15 Dec 2026', 1, 'Follow-up 15 Dec', 'followup', 'Confirm expense documents', 1),
    ('COM-002', 'CL-002', 'Mekong Trading', 'E', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Email', 'Sent bookkeeping checklist', 'Emailed December bookkeeping cut-off schedule and bank statement checklist to finance contact.', 'Awaiting signed December payroll summary', 'Lina Chan', '11 Dec 2026', '19 Dec', '19 Dec 2026', 0, 'Awaiting reply', 'awaiting', 'Check bookkeeping records', 1),
    ('COM-003', 'CL-003', 'Bright Future Co.', 'M', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Client Meeting', 'Discussed annual MOC filing', 'Reviewed shareholding structure changes and confirmed director ID certification requirement before MOC submission.', 'Certified passport copy from director', 'Sareth Kim', '10 Dec 2026', '17 Dec', '17 Dec 2026', 0, 'Follow-up 17 Dec', 'followup', 'MOC filing follow-up', 1),
    ('COM-004', 'CL-004', 'Sovann Group', 'C', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Phone Call', 'Confirmed tax advisory requirements', 'Confirmed scope of cross-border withholding tax review for Q1 2027.', '', 'Kanha Ly', '09 Dec 2026', '22 Dec', '22 Dec 2026', 0, 'Completed', 'completed', 'Tax advisory check-in', 0),
    ('COM-005', 'CL-006', 'Lotus Retail', 'E', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Email', 'Sent contract renewal reminder', 'Sent 2027 monthly tax compliance renewal terms and fee schedule.', 'Renewal contract approval', 'Dara Sok', '08 Dec 2026', '16 Dec', '16 Dec 2026', 0, 'Follow-up 16 Dec', 'followup', 'Contract renewal reminder', 1),
    ('COM-006', 'CL-007', 'Angkor Digital', 'M', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Client Meeting', 'Quarterly service review', 'Reviewed Q4 bookkeeping turnaround times and onboarded automated receipt folder.', '', 'Lina Chan', '07 Dec 2026', '', '', 0, 'Completed', 'completed', '', 0);

INSERT OR IGNORE INTO invoices (id, client_id, client_name, service_name, issued_date, issued_full_date, due_date, due_full_date, total, paid_amount, balance, status) VALUES
    ('INV-2026-018', 'CL-001', 'ABC Company', 'Monthly Tax Compliance & Bookkeeping', '01 Dec', '01 Dec 2026', '20 Dec', '20 Dec 2026', 1500, 1000, 500, 'Partial'),
    ('INV-2026-017', 'CL-002', 'Mekong Trading', 'Bookkeeping & Tax Filing', '28 Nov', '28 Nov 2026', '15 Dec', '15 Dec 2026', 2200, 0, 2200, 'Unpaid'),
    ('INV-2026-016', 'CL-003', 'Bright Future Co.', 'Annual MOC Filing', '24 Nov', '24 Nov 2026', '10 Dec', '10 Dec 2026', 850, 850, 0, 'Paid'),
    ('INV-2026-015', 'CL-004', 'Sovann Group', 'Tax Review & Advisory', '20 Nov', '20 Nov 2026', '05 Dec', '05 Dec 2026', 3000, 2000, 1000, 'Overdue'),
    ('INV-2026-014', 'CL-005', 'Golden Bridge Ltd.', 'Company Registration', '18 Nov', '18 Nov 2026', '18 Dec', '18 Dec 2026', 1200, 0, 1200, 'Unpaid'),
    ('INV-2026-013', 'CL-006', 'Lotus Retail', 'Monthly Tax Compliance', '15 Nov', '15 Nov 2026', '30 Nov', '30 Nov 2026', 750, 750, 0, 'Paid'),
    ('INV-2026-012', 'CL-007', 'Angkor Digital', 'Bookkeeping', '10 Nov', '10 Nov 2026', '10 Dec', '10 Dec 2026', 1100, 750, 350, 'Partial'),
    ('INV-2026-011', 'CL-001', 'ABC Company', 'Annual Tax on Income Prep', '05 Nov', '05 Nov 2026', '25 Dec', '25 Dec 2026', 750, 0, 750, 'Unpaid');

INSERT OR IGNORE INTO payments (id, invoice_id, date, amount, method, reference) VALUES
    ('PAY-101', 'INV-2026-018', '05 Dec 2026', 1000, 'ABA Bank Transfer', 'TXN-88412'),
    ('PAY-098', 'INV-2026-016', '08 Dec 2026', 850, 'ACLEDA Transfer', 'ACL-44021'),
    ('PAY-094', 'INV-2026-015', '25 Nov 2026', 2000, 'Bank Wire', 'WR-90211'),
    ('PAY-089', 'INV-2026-013', '28 Nov 2026', 750, 'ABA Bank Transfer', 'TXN-77102'),
    ('PAY-085', 'INV-2026-012', '02 Dec 2026', 750, 'ABA Bank Transfer', 'TXN-76390');

INSERT OR IGNORE INTO users (id, initials, name, email, department, role, status, assigned_clients, last_login, password_hash) VALUES
    ('USR-001', 'DR', 'Dara R.', 'dara@shalom.example', 'Management', 'Administrator', 'Active', 'All Clients', '15 Dec 2026, 09:15', '765af56b01a87b1d83288f899bf45f5da48289ba62427c31780def0631b1f3a8'),
    ('USR-002', 'LC', 'Lina Chan', 'lina@shalom.example', 'Tax & Compliance', 'Service Employee', 'Active', 'ABC Company, Lotus Retail', '15 Dec 2026, 08:40', '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'),
    ('USR-003', 'SK', 'Sareth Kim', 'sareth@shalom.example', 'Corporate Filing', 'Service Employee', 'Active', 'Bright Future Co., Bayon Solar Energy', '14 Dec 2026, 17:20', '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'),
    ('USR-004', 'KL', 'Kanha Ly', 'kanha@shalom.example', 'Finance & Advisory', 'Finance Employee', 'Active', 'Sovann Group, Phnom Penh Agro Co.', '15 Dec 2026, 10:02', '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'),
    ('USR-005', 'VH', 'Vuthy Heng', 'vuthy@shalom.example', 'Operations', 'Manager', 'Active', 'All Operations Teams', '15 Dec 2026, 09:05', '765af56b01a87b1d83288f899bf45f5da48289ba62427c31780def0631b1f3a8'),
    ('USR-006', 'MC', 'Malis Chea', 'malis@shalom.example', 'Bookkeeping', 'Service Employee', 'Invited', 'Mekong Trading, Angkor Digital', 'Invitation sent 14 Dec 2026', '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'),
    ('USR-ADMIN', 'AD', 'Admin Test', 'admin@shalom.example', 'Management', 'Administrator', 'Active', 'All Clients', 'Test Admin Account', '765af56b01a87b1d83288f899bf45f5da48289ba62427c31780def0631b1f3a8'),
    ('USR-USER', 'US', 'User Test', 'user@shalom.example', 'Tax & Compliance', 'Service Employee', 'Active', 'ABC Company, Mekong Trading', 'Test User Account', '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'),
    ('USR-LOCAL-ADMIN', 'AA', 'Local Admin', 'admin@email.com', 'Management', 'Administrator', 'Active', 'All Clients', '', '892585f92e575ae619321c0c415475aa:bd5d04403fadf599b5ef1c836aa6f34bfc34171e14abbd4a6258c53d081c65da'),
    ('USR-LOCAL-USER', 'LU', 'Local User', 'user@email.com', 'Client Services', 'Service Employee', 'Active', 'CL-001, CL-002', '', 'a0d8e0dbe3d50c7b01e07bbd602c7951:07846af3549c8cb53604579928dd72d45a56db7cfe9d78d978c623c92d4ce749');

INSERT OR IGNORE INTO activities (id, initials, avatar_bg, avatar_text, text, target, time, client_id) VALUES
    ('ACT-004', 'KT', 'bg-[#FDF2DC]', 'text-[#9A6314]', 'Kanha recorded a payment', 'Sovann Group', '2 hrs ago', 'CL-004'),
    ('ACT-003', 'SR', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Sareth completed a task', 'Bright Future Co.', '1 hr ago', 'CL-003'),
    ('ACT-002', 'LN', 'bg-[#E6F4F2]', 'text-[#0F6B66]', 'Lina uploaded documents', 'Mekong Trading', '32 min ago', 'CL-002'),
    ('ACT-001', 'DR', 'bg-[#F3ECF8]', 'text-[#4F2170]', 'Dara added a new client', 'ABC Company', '10 min ago', 'CL-001');

-- Upgrade pre-login copies of the original seed accounts with missing hashes.
-- A password already present in the database takes precedence.
UPDATE users SET password_hash = '765af56b01a87b1d83288f899bf45f5da48289ba62427c31780def0631b1f3a8'
WHERE id = 'USR-001' AND lower(email) = 'dara@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'
WHERE id = 'USR-002' AND lower(email) = 'lina@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'
WHERE id = 'USR-003' AND lower(email) = 'sareth@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'
WHERE id = 'USR-004' AND lower(email) = 'kanha@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '765af56b01a87b1d83288f899bf45f5da48289ba62427c31780def0631b1f3a8'
WHERE id = 'USR-005' AND lower(email) = 'vuthy@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '765af56b01a87b1d83288f899bf45f5da48289ba62427c31780def0631b1f3a8'
WHERE id = 'USR-ADMIN' AND lower(email) = 'admin@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '98db1980576c46cae9d7c11c55f4de61a5adf5576b852e6e4fd23f9cf536e048'
WHERE id = 'USR-USER' AND lower(email) = 'user@shalom.example' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = '892585f92e575ae619321c0c415475aa:bd5d04403fadf599b5ef1c836aa6f34bfc34171e14abbd4a6258c53d081c65da'
WHERE id = 'USR-LOCAL-ADMIN' AND lower(email) = 'admin@email.com' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');
UPDATE users SET password_hash = 'a0d8e0dbe3d50c7b01e07bbd602c7951:07846af3549c8cb53604579928dd72d45a56db7cfe9d78d978c623c92d4ce749'
WHERE id = 'USR-LOCAL-USER' AND lower(email) = 'user@email.com' AND password_hash = ''
  AND EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'users');

-- Exercise a downloadable attachment and the review employee's task list.
INSERT OR IGNORE INTO documents (
    id, client_id, client_name, service_name, document_name, file_name, file_size,
    received_date, due_date, status, uploaded_by, notes
) VALUES (
    'DOC-TEST-SALES', 'CL-001', 'ABC Company', 'Bookkeeping', 'Sample sales register',
    'sample-sales.csv', '1 KB', date('now', '+7 hours'), date('now', '+7 hours', '+2 days'),
    'Received', 'Local Admin', 'Synthetic sales rows for checking attachment downloads.'
);

INSERT OR IGNORE INTO document_files (document_id, content) VALUES (
    'DOC-TEST-SALES',
    CAST('invoice,amount,currency' || char(10) || 'TEST-001,125.00,USD' || char(10) ||
         'TEST-002,75.50,USD' || char(10) AS BLOB)
);

INSERT OR IGNORE INTO tasks (
    id, title, client_id, client_name, service_name, assignee, assignee_initials,
    due_date, due_full_date, priority, status, is_overdue, reminder_sent_at, notes
) VALUES (
    'TSK-TEST-SALES', 'Review the sample sales register', 'CL-001', 'ABC Company',
    'Bookkeeping', 'Local User', 'LU', date('now', '+7 hours', '+1 day'),
    date('now', '+7 hours', '+1 day'), 'Normal', 'Not Started', 0, '',
    'Download the sample sales register and review its two invoice rows.'
);

INSERT INTO crm_metadata (key, value) VALUES ('test_fixture', '1')
ON CONFLICT (key) DO UPDATE SET value = excluded.value;

COMMIT;
