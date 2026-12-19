-- Preview-only role accounts. Apply after postgresql.sql and postgresql-test-account.sql.
-- Passwords use the legacy verifier and upgrade automatically after successful sign-in.
BEGIN;

INSERT INTO users (id, initials, name, email, department, role, status, assigned_clients, last_login, password_hash)
VALUES
    ('PREVIEW-ADMIN', 'PA', 'Preview Administrator', 'admin.preview@shalom.example', 'Management', 'Administrator', 'Active', 'All Clients', '', '0a6338c6c92ead49f9f0151928f771682b28bf2aa643426c402d83d8add782fe'),
    ('PREVIEW-MANAGER', 'PM', 'Preview Manager', 'manager.preview@shalom.example', 'Management', 'Manager', 'Active', 'All Clients', '', 'f13f67bcdca895765cc28cc957fcd5c7cfa5330f8e0fe620368b424d29b1ab8a'),
    ('PREVIEW-AGENT', 'PA', 'Preview Agent', 'agent.preview@shalom.example', 'Client Services', 'Agent', 'Active', 'DEMO-CL-01, DEMO-CL-02', '', 'fc9789fe572af4c899109ecb786ce555c6c41db887d9fe61a96c2b599f2e933e'),
    ('PREVIEW-FINANCE', 'PF', 'Preview Finance', 'finance.preview@shalom.example', 'Finance', 'Finance Employee', 'Active', 'DEMO-CL-01, DEMO-CL-02', '', 'fbd7eb2b30bc44b92164d706dce1617ca1500b3879d0e82b8f43d69c0236734c'),
    ('PREVIEW-CLIENT', 'PC', 'Preview Client', 'client.preview@shalom.example', 'Client', 'User', 'Active', '', '', '61772fa340ac99315add10214033f08d9a7aa60346312bd288b8875d5ba27595')
ON CONFLICT (id) DO NOTHING;

INSERT INTO portal_memberships (user_id, client_id)
SELECT 'PREVIEW-CLIENT', 'DEMO-CL-01'
WHERE EXISTS (SELECT 1 FROM users WHERE id = 'PREVIEW-CLIENT')
  AND EXISTS (SELECT 1 FROM clients WHERE id = 'DEMO-CL-01')
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
