-- Bind every V2 commercial quote to the exact technical project revision used to prepare it.
-- A draft may be rebound only while it remains a draft; reviewed and approved history is immutable.
CREATE TABLE studio_quote_revision_bindings (
  quote_id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL,
  dossier_id TEXT NOT NULL,
  generation TEXT NOT NULL,
  revision TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX studio_quote_revision_bindings_project_idx
ON studio_quote_revision_bindings(project_id,dossier_id,generation,revision);

CREATE TRIGGER studio_quote_revision_binding_insert_guard
BEFORE INSERT ON studio_quote_revision_bindings
WHEN NOT EXISTS (
  SELECT 1 FROM commercial_quote_versions q
  WHERE q.id=NEW.quote_id AND q.status='draft'
)
BEGIN
  SELECT RAISE(ABORT,'studio_quote_revision_requires_draft');
END;

CREATE TRIGGER studio_quote_revision_binding_update_guard
BEFORE UPDATE ON studio_quote_revision_bindings
WHEN NEW.quote_id<>OLD.quote_id
  OR NEW.created_at<>OLD.created_at
  OR NOT EXISTS (
    SELECT 1 FROM commercial_quote_versions q
    WHERE q.id=OLD.quote_id AND q.status='draft'
  )
BEGIN
  SELECT RAISE(ABORT,'studio_quote_revision_binding_immutable');
END;

CREATE TRIGGER studio_quote_revision_binding_delete_guard
BEFORE DELETE ON studio_quote_revision_bindings
WHEN EXISTS (
  SELECT 1 FROM commercial_quote_versions q
  WHERE q.id=OLD.quote_id AND q.status<>'draft'
)
BEGIN
  SELECT RAISE(ABORT,'studio_quote_revision_binding_immutable');
END;

CREATE TRIGGER studio_quote_revision_binding_cleanup
BEFORE DELETE ON commercial_quote_versions
WHEN OLD.status='draft'
BEGIN
  DELETE FROM studio_quote_revision_bindings WHERE quote_id=OLD.id;
END;
