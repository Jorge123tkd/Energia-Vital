-- Staff authentication and customer authentication remain separate accounts.
CREATE TABLE staff_customer_links (
 staff_id TEXT PRIMARY KEY REFERENCES admin_users(id) ON DELETE CASCADE,
 customer_id TEXT UNIQUE REFERENCES customers(id) ON DELETE SET NULL,
 linked_by TEXT NOT NULL, linked_at TEXT NOT NULL
);
