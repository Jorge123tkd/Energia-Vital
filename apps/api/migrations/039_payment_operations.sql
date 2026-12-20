-- Preserve every existing encrypted entry; Apple Pay uses a contracted processor.
CREATE TABLE shop_connections_next (
 provider TEXT PRIMARY KEY CHECK(provider IN ('bank','paypal','stripe','applepay')),
 revision INTEGER NOT NULL CHECK(revision>=1), encrypted TEXT, nonce TEXT,
 changed_by TEXT NOT NULL, changed_at TEXT NOT NULL,
 CHECK((encrypted IS NULL)=(nonce IS NULL))
);
INSERT INTO shop_connections_next SELECT provider,revision,encrypted,nonce,changed_by,changed_at FROM shop_connections;
DROP TABLE shop_connections;
ALTER TABLE shop_connections_next RENAME TO shop_connections;
-- Latest actual automated check per order. Never store provider responses or credentials.
CREATE TABLE shop_payment_checks (
 order_id TEXT PRIMARY KEY REFERENCES shop_orders(id) ON DELETE CASCADE,
 state TEXT NOT NULL CHECK(state IN ('pending','paid','cancelled','error')),
 checked_at TEXT NOT NULL
);
CREATE INDEX shop_payment_checks_recent ON shop_payment_checks(checked_at DESC);
