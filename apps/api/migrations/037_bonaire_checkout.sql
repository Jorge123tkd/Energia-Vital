-- Additive. Both payment methods require explicit activation by the owner.
CREATE TABLE shop_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), manual INTEGER NOT NULL DEFAULT 0 CHECK(manual IN (0,1)),
 online INTEGER NOT NULL DEFAULT 0 CHECK(online IN (0,1)),
 currency TEXT NOT NULL DEFAULT 'CUP' CHECK(currency IN ('CUP','USD','MLC')),
 instructions TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 0,
 changed_by TEXT, changed_at TEXT
);
INSERT INTO shop_settings(id) VALUES(1);
CREATE TABLE shop_orders (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
 attempt TEXT NOT NULL, method TEXT NOT NULL CHECK(method IN ('transfer','bank')),
 currency TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0 AND typeof(amount)='integer'),
 lines TEXT NOT NULL CHECK(json_valid(lines) AND json_array_length(lines) BETWEEN 1 AND 20),
 settings_version INTEGER NOT NULL, instructions TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','review','paid','cancelled')),
 checked_at TEXT, customer_ref TEXT, bank_ref TEXT UNIQUE, verified_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(customer_id,attempt)
);
CREATE INDEX shop_by_customer ON shop_orders(customer_id,created_at DESC);
CREATE INDEX shop_by_state ON shop_orders(status,created_at DESC);
CREATE UNIQUE INDEX shop_pending ON shop_orders(customer_id) WHERE status IN ('pending','review');
-- The insert and stock reservation execute in the same SQLite statement.
CREATE TRIGGER shop_reserve AFTER INSERT ON shop_orders BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM shop_settings WHERE id=1 AND version=NEW.settings_version
  AND ((NEW.method='bank' AND online=1 AND NEW.currency='CUP') OR
       (NEW.method='transfer' AND manual=1 AND currency=NEW.currency AND instructions=NEW.instructions)))
  THEN RAISE(ABORT,'shop_off') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM json_each(NEW.lines) AS l LEFT JOIN products p ON p.id=json_extract(l.value,'$.id')
  WHERE p.id IS NULL OR p.is_active<>1 OR p.stock_status<>'in_stock'
   OR p.price IS NULL OR CAST(round(p.price*100) AS INTEGER)<>json_extract(l.value,'$.unit')
   OR p.currency<>NEW.currency OR p.name<>json_extract(l.value,'$.name')
   OR (p.stock_quantity IS NOT NULL AND p.stock_quantity<json_extract(l.value,'$.qty')))
   THEN RAISE(ABORT,'shop_stale') END;
 UPDATE products SET stock_quantity=stock_quantity-(SELECT json_extract(value,'$.qty')
  FROM json_each(NEW.lines) WHERE json_extract(value,'$.id')=products.id),updated_at=NEW.created_at
  WHERE stock_quantity IS NOT NULL AND id IN (SELECT json_extract(value,'$.id') FROM json_each(NEW.lines));
END;
CREATE TRIGGER shop_state BEFORE UPDATE OF status,method,id,customer_id,amount,currency,lines,customer_ref,bank_ref,attempt ON shop_orders BEGIN
 SELECT CASE WHEN (OLD.status NOT IN ('pending','review') OR
   NOT (NEW.status IN ('paid','cancelled') OR (OLD.status='pending' AND NEW.status='review' AND OLD.method='transfer'))
   OR OLD.id<>NEW.id OR OLD.attempt<>NEW.attempt OR OLD.customer_id<>NEW.customer_id
   OR OLD.method<>NEW.method OR OLD.lines<>NEW.lines OR OLD.amount<>NEW.amount OR OLD.currency<>NEW.currency
   OR (NEW.status='paid' AND (NEW.bank_ref IS NULL OR NEW.verified_by IS NULL)))
   THEN RAISE(ABORT,'shop_transition') END;
END;
CREATE TRIGGER shop_release AFTER UPDATE OF status ON shop_orders WHEN NEW.status='cancelled' BEGIN
 UPDATE products SET stock_quantity=stock_quantity+(SELECT json_extract(value,'$.qty')
  FROM json_each(OLD.lines) WHERE json_extract(value,'$.id')=products.id),updated_at=NEW.updated_at
  WHERE stock_quantity IS NOT NULL AND id IN (SELECT json_extract(value,'$.id') FROM json_each(OLD.lines));
END;
CREATE TRIGGER shop_block_delete BEFORE DELETE ON products WHEN EXISTS(
 SELECT 1 FROM shop_orders o,json_each(o.lines) l WHERE o.status IN ('pending','review')
 AND json_extract(l.value,'$.id')=OLD.id
) BEGIN SELECT RAISE(ABORT,'shop_pending_product'); END;
