-- Permit editing private drafts and preparing contract before actual customer acceptance.
-- Existing approvals, signatures, issued offers and execution evidence remain immutable.
ALTER TABLE service_contract_drafts ADD COLUMN updated_at TEXT;
DROP TRIGGER service_contract_draft_guard;
DROP TRIGGER service_contract_approval_guard;
DROP TRIGGER service_contract_draft_no_update;
DROP TRIGGER service_contract_draft_no_delete;
CREATE TRIGGER service_contract_draft_guard BEFORE INSERT ON service_contract_drafts BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM admin_users WHERE id=NEW.created_by AND role='admin' AND is_active=1)
 OR NEW.revision<>COALESCE((SELECT MAX(revision) FROM service_contract_drafts WHERE quote_id=NEW.quote_id),0)+1
 OR EXISTS(SELECT 1 FROM service_contract_drafts WHERE reference=NEW.reference AND quote_id<>NEW.quote_id)
 OR EXISTS(SELECT 1 FROM service_contract_drafts WHERE quote_id=NEW.quote_id AND reference<>NEW.reference)
 OR EXISTS(SELECT 1 FROM service_contract_approvals WHERE quote_id=NEW.quote_id)
 OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id WHERE q.id=NEW.quote_id AND q.status='approved_internal' AND r.status NOT IN ('cancelled','completed') AND NOT EXISTS(SELECT 1 FROM commercial_quote_decisions d WHERE d.quote_id=q.id AND d.decision<>'accept') AND (EXISTS(SELECT 1 FROM commercial_quote_decisions d WHERE d.quote_id=q.id AND d.decision='accept') OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions v WHERE v.request_id=q.request_id AND v.version_no>q.version_no AND v.status='approved_internal')))
 THEN RAISE(ABORT,'service_contract_not_authorized') END;
END;

CREATE TRIGGER service_contract_approval_guard BEFORE INSERT ON service_contract_approvals BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM admin_users WHERE id=NEW.approved_by AND role='admin' AND is_active=1)
 OR NEW.revision<>(SELECT MAX(revision) FROM service_contract_drafts WHERE quote_id=NEW.quote_id)
 OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id WHERE q.id=NEW.quote_id AND q.status='approved_internal' AND r.status NOT IN ('cancelled','completed') AND NOT EXISTS(SELECT 1 FROM commercial_quote_decisions d WHERE d.quote_id=q.id AND d.decision<>'accept') AND (EXISTS(SELECT 1 FROM commercial_quote_decisions d WHERE d.quote_id=q.id AND d.decision='accept') OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions v WHERE v.request_id=q.request_id AND v.version_no>q.version_no AND v.status='approved_internal')))
 THEN RAISE(ABORT,'service_contract_review_not_authorized') END;
END;

CREATE TRIGGER service_contract_draft_no_update BEFORE UPDATE ON service_contract_drafts
WHEN NEW.quote_id<>OLD.quote_id OR NEW.revision<>OLD.revision OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
 OR NEW.revision<>(SELECT MAX(revision) FROM service_contract_drafts WHERE quote_id=OLD.quote_id)
 OR EXISTS(SELECT 1 FROM service_contract_approvals WHERE quote_id=OLD.quote_id)
 OR EXISTS(SELECT 1 FROM service_contract_drafts WHERE reference=NEW.reference AND quote_id<>NEW.quote_id)
 OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id WHERE q.id=NEW.quote_id AND q.status='approved_internal' AND r.status NOT IN ('cancelled','completed') AND NOT EXISTS(SELECT 1 FROM commercial_quote_decisions d WHERE d.quote_id=q.id AND d.decision<>'accept') AND (EXISTS(SELECT 1 FROM commercial_quote_decisions d WHERE d.quote_id=q.id AND d.decision='accept') OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions v WHERE v.request_id=q.request_id AND v.version_no>q.version_no AND v.status='approved_internal')))
BEGIN SELECT RAISE(ABORT,'service_contract_immutable'); END;
CREATE TRIGGER service_contract_draft_no_delete BEFORE DELETE ON service_contract_drafts
WHEN EXISTS(SELECT 1 FROM service_contract_approvals WHERE quote_id=OLD.quote_id)
BEGIN SELECT RAISE(ABORT,'service_contract_immutable'); END;
DROP TRIGGER trg_quote_immutable_content;
CREATE TRIGGER trg_quote_immutable_content
BEFORE UPDATE OF request_id,version_no,title,currency,items_json,subtotal_cents,taxes_cents,freight_cents,discount_cents,total_cents,valid_until,delivery_terms,warranty_terms,payment_terms,stock_notes,tax_notes,freight_notes,internal_notes,created_by,created_at ON commercial_quote_versions
WHEN OLD.status<>'draft' OR NEW.status<>'draft' OR NEW.request_id<>OLD.request_id OR NEW.version_no<>OLD.version_no OR NEW.currency<>OLD.currency OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
 OR EXISTS(SELECT 1 FROM notifications WHERE id='quote-issued-'||OLD.id)
 OR EXISTS(SELECT 1 FROM commercial_quote_decisions WHERE quote_id=OLD.id)
 OR EXISTS(SELECT 1 FROM service_contract_drafts WHERE quote_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'El contenido de una cotizacion publicada o revisada es inmutable'); END;
DROP TRIGGER trg_quote_no_delete;
CREATE TRIGGER trg_quote_no_delete BEFORE DELETE ON commercial_quote_versions
WHEN OLD.status<>'draft' OR EXISTS(SELECT 1 FROM notifications WHERE id='quote-issued-'||OLD.id)
 OR EXISTS(SELECT 1 FROM commercial_quote_decisions WHERE quote_id=OLD.id)
 OR EXISTS(SELECT 1 FROM service_contract_drafts WHERE quote_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'No se elimina el historial de cotizaciones'); END;
DROP TRIGGER trg_quote_status_transitions;
CREATE TRIGGER trg_quote_status_transitions BEFORE UPDATE OF status ON commercial_quote_versions
WHEN NOT ((OLD.status='draft' AND NEW.status IN ('in_review','superseded')) OR (OLD.status='in_review' AND NEW.status IN ('draft','approved_internal','rejected')))
BEGIN SELECT RAISE(ABORT,'Transicion de revision de cotizacion no autorizada'); END;
