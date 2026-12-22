-- Initial stock is part of products, never a second counter. No costs on public rows.
CREATE TABLE studio_product_intake (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
  unit TEXT NOT NULL,
  warehouse TEXT NOT NULL,
  initial_qty INTEGER NOT NULL CHECK(initial_qty >= 0),
  actor TEXT NOT NULL REFERENCES admin_users(id),
  attempt TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(actor,attempt)
);
-- Recheck permissions within the write transaction, including publication status.
CREATE TRIGGER studio_intake_access BEFORE INSERT ON studio_product_intake
WHEN NOT EXISTS (
  SELECT 1 FROM products p JOIN categories c ON c.id=p.category_id JOIN admin_users a ON a.id=NEW.actor
  WHERE p.id=NEW.product_id AND a.is_active=1 AND p.stock_quantity=NEW.initial_qty
  AND (a.role='admin' OR (a.role='operator' AND c.is_active=1 AND p.is_active=0 AND p.is_featured=0))
)
BEGIN SELECT RAISE(ABORT,'intake_denied'); END;

-- Freeze the private reference at internal approval. Rows without a cost stay unresolved.
CREATE TABLE studio_quote_product_costs (
  quote_id TEXT NOT NULL REFERENCES commercial_quote_versions(id) ON DELETE CASCADE,
  line_index INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  cost_revision INTEGER,
  PRIMARY KEY(quote_id,line_index)
) WITHOUT ROWID;
CREATE TRIGGER studio_capture_product_cost AFTER UPDATE OF status ON commercial_quote_versions
WHEN NEW.status='approved_internal' AND OLD.status<>'approved_internal'
BEGIN
  INSERT INTO studio_quote_product_costs(quote_id,line_index,product_id,cost_revision)
  SELECT NEW.id,j.key,json_extract(j.value,'$.product_id'),r.revision
  FROM json_each(NEW.items_json) j LEFT JOIN studio_economic_current r
    ON r.kind='product' AND r.period='all' AND r.entity=json_extract(j.value,'$.product_id')
  WHERE json_type(j.value,'$.product_id')='text';
END;
