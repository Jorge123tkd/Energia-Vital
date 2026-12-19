-- Deployment is separate from Pages. Reversible withdrawal affects the admin inbox only.
CREATE TABLE request_withdrawals (
 request_id TEXT PRIMARY KEY REFERENCES requests(id) ON DELETE CASCADE,
 actor TEXT NOT NULL, withdrawn_at TEXT NOT NULL
);
-- A changed snapshot aborts the entire D1 batch before any deletion.
CREATE TABLE request_removal_receipts (
 id TEXT PRIMARY KEY, request_id TEXT NOT NULL, actor TEXT NOT NULL,
 scope TEXT NOT NULL CHECK(scope IN ('hide','restore','remove','cascade')),
 verified INTEGER NOT NULL CHECK(verified=1), created_at TEXT NOT NULL
);
CREATE TABLE request_asset_cleanup (
 receipt_id TEXT NOT NULL REFERENCES request_removal_receipts(id),
 storage_key TEXT NOT NULL, PRIMARY KEY(receipt_id,storage_key)
);
CREATE TABLE shop_connections (
 provider TEXT PRIMARY KEY CHECK(provider IN ('bank','paypal','stripe')),
 revision INTEGER NOT NULL CHECK(revision>=1), encrypted TEXT, nonce TEXT,
 changed_by TEXT NOT NULL, changed_at TEXT NOT NULL,
 CHECK((encrypted IS NULL)=(nonce IS NULL))
);
