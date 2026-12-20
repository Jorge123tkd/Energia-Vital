-- Professional accounts have their own authorization boundary. Existing admin/customer
-- principals and Studio sessions are not converted or elevated.
CREATE TABLE specialist_users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 display_name TEXT NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('manager','marketing','designer','engineer','worker')),
 customer_id TEXT UNIQUE REFERENCES customers(id) ON DELETE SET NULL,
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE specialist_sessions (
 fingerprint TEXT PRIMARY KEY, specialist_id TEXT NOT NULL REFERENCES specialist_users(id) ON DELETE CASCADE,
 expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX specialist_sessions_principal ON specialist_sessions(specialist_id);
CREATE TABLE specialist_work_items (
 id TEXT PRIMARY KEY, specialist_id TEXT NOT NULL REFERENCES specialist_users(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('operations','catalog','design','engineering','installation')),
 title TEXT NOT NULL, brief TEXT NOT NULL DEFAULT '', due_date TEXT,
 request_id TEXT REFERENCES requests(id) ON DELETE SET NULL,
 draft_product_id TEXT UNIQUE REFERENCES products(id) ON DELETE SET NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','submitted','reviewed')),
 result TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX specialist_work_owner ON specialist_work_items(specialist_id,updated_at);
-- Reject a simultaneous hire across the two staff account families.
CREATE TRIGGER specialist_no_legacy_email BEFORE INSERT ON specialist_users
 WHEN EXISTS(SELECT 1 FROM admin_users WHERE lower(email)=lower(NEW.email))
 OR EXISTS(SELECT 1 FROM staff_customer_links WHERE customer_id=NEW.customer_id)
 BEGIN SELECT RAISE(ABORT,'staff_identity_conflict'); END;
CREATE TRIGGER legacy_no_specialist_email BEFORE INSERT ON admin_users
 WHEN EXISTS(SELECT 1 FROM specialist_users WHERE email=NEW.email COLLATE NOCASE)
 BEGIN SELECT RAISE(ABORT,'staff_identity_conflict'); END;
CREATE TRIGGER legacy_no_specialist_link BEFORE INSERT ON staff_customer_links
 WHEN EXISTS(SELECT 1 FROM specialist_users WHERE customer_id=NEW.customer_id)
 BEGIN SELECT RAISE(ABORT,'staff_identity_conflict'); END;
