-- Optional employee login for local review. Apply after seeds/postgresql.sql.
-- Uses the same review credentials as the SQLite fixture.
BEGIN;

LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;

WITH review_user AS (
    INSERT INTO users (id, initials, name, email, department, role, status,
                       assigned_clients, last_login, password_hash)
    SELECT 'DEMO-USR-REVIEW', 'LU', 'Local User', 'user@email.com', 'Client Services',
           'Agent', 'Active', 'DEMO-CL-01, DEMO-CL-02', '',
           'a0d8e0dbe3d50c7b01e07bbd602c7951:07846af3549c8cb53604579928dd72d45a56db7cfe9d78d978c623c92d4ce749'
    WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = 'user@email.com')
    ON CONFLICT DO NOTHING
    RETURNING name, initials
)
UPDATE tasks AS task
SET assignee = review_user.name, assignee_initials = review_user.initials
FROM review_user
WHERE task.id IN ('DEMO-TASK-01', 'DEMO-TASK-03')
  AND task.client_id IN ('DEMO-CL-01', 'DEMO-CL-02');

COMMIT;
