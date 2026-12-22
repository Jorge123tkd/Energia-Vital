-- Private costs and defaults have separate identities from the public catalog.
-- Revisions remain available after a product is removed or a tariff changes.
CREATE TABLE studio_economic_revisions (
 kind TEXT NOT NULL CHECK(kind IN ('product','annual','defaults')),
 period TEXT NOT NULL,
 entity TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 actor TEXT NOT NULL,
 recorded_at TEXT NOT NULL,
 PRIMARY KEY(kind,period,entity,revision)
) WITHOUT ROWID;
CREATE VIEW studio_economic_current AS
 SELECT r.* FROM studio_economic_revisions r WHERE NOT EXISTS(
  SELECT 1 FROM studio_economic_revisions n WHERE n.kind=r.kind AND n.period=r.period AND n.entity=r.entity AND n.revision>r.revision);
CREATE TRIGGER studio_economic_no_edit BEFORE UPDATE ON studio_economic_revisions
 BEGIN SELECT RAISE(ABORT,'economic_revision_is_immutable'); END;
CREATE TRIGGER studio_economic_no_delete BEFORE DELETE ON studio_economic_revisions
 BEGIN SELECT RAISE(ABORT,'economic_revision_is_immutable'); END;
