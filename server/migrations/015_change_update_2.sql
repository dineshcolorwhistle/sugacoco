-- Client document "Software Change Update" (received 2026-12-11), changes listed user by user.
-- EXW incoterm, CHA name, buyer's address, product specification, Sales approvals (sample packing, loading
-- photos), three document sections for Documentation, and QC + Packaging as one user.
-- Lists here must match server/src (workflow/documents.ts, services/approvals.ts, routes/specs.ts).

-- ───────────── Incoterms (S3, S4) ─────────────
-- Order: EXW, FOB, CIF, DDP, DAP. A shipping charge can be entered (optional) for all but EXW.
-- needs_shipping keeps its column name; it now means "the order form offers the shipping charge box".
INSERT INTO option_lists (list_key, label, sort_order, needs_shipping) VALUES ('INCOTERM', 'EXW', 1, 0)
ON DUPLICATE KEY UPDATE is_active = 1, needs_shipping = 0;
UPDATE option_lists SET sort_order = sort_order + 100 WHERE list_key = 'INCOTERM' AND label NOT IN ('EXW', 'FOB', 'CIF', 'DDP', 'DAP') AND sort_order < 100;
UPDATE option_lists SET sort_order = 1, needs_shipping = 0 WHERE list_key = 'INCOTERM' AND label = 'EXW';
UPDATE option_lists SET sort_order = 2, needs_shipping = 1 WHERE list_key = 'INCOTERM' AND label = 'FOB';
UPDATE option_lists SET sort_order = 3, needs_shipping = 1 WHERE list_key = 'INCOTERM' AND label = 'CIF';
UPDATE option_lists SET sort_order = 4, needs_shipping = 1 WHERE list_key = 'INCOTERM' AND label = 'DDP';
UPDATE option_lists SET sort_order = 5, needs_shipping = 1 WHERE list_key = 'INCOTERM' AND label = 'DAP';
-- Open FOB orders get the box too. updated_at is set to itself so this bookkeeping does not show as a change.
UPDATE orders SET freight_included = 1, updated_at = updated_at
WHERE incoterm = 'FOB' AND status NOT IN ('CLOSED', 'CANCELLED');

-- ───────────── Packaging methods (S6): "Floor Loading" ─────────────
UPDATE option_lists SET label = 'Floor Loading'
WHERE list_key = 'PACKAGING_TYPE' AND label = 'Floor / Loose Loading'
  AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM option_lists WHERE list_key = 'PACKAGING_TYPE' AND label = 'Floor Loading') x);
UPDATE orders SET packaging_types = REPLACE(packaging_types, 'Floor / Loose Loading', 'Floor Loading'), updated_at = updated_at
WHERE packaging_types LIKE '%Floor / Loose Loading%';

-- ───────────── Order: buyer's address (S10), CHA name (D5) ─────────────
ALTER TABLE orders
  ADD COLUMN buyer_address VARCHAR(500) NULL AFTER destination_port,
  ADD COLUMN cha_name VARCHAR(150) NULL AFTER forwarder_name;

-- Orders so far get the address saved on the buyer, so nothing compulsory is empty when Sales edits one.
UPDATE orders o JOIN customers c ON c.id = o.customer_id
SET o.buyer_address = NULLIF(LEFT(CONCAT_WS(', ', NULLIF(c.address_line1, ''), NULLIF(c.address_line2, ''), NULLIF(c.city, ''),
                                             NULLIF(c.state, ''), NULLIF(c.postal_code, ''), NULLIF(c.country, '')), 500), ''),
    o.updated_at = o.updated_at;

-- ───────────── Product specification (Q9) ─────────────
-- Entered by QC / Packaging for each product of the order, shown to everyone on the order.
-- Compulsory: mix ratio, EC, weight, size. Optional: expansion / volume, sieve, chip size, colour.
ALTER TABLE order_items
  ADD COLUMN spec_pith DECIMAL(5,2) NULL AFTER specification,    -- material mix ratio, % pith
  ADD COLUMN spec_chips DECIMAL(5,2) NULL AFTER spec_pith,       -- % chips
  ADD COLUMN spec_fibre DECIMAL(5,2) NULL AFTER spec_chips,      -- % fibre
  ADD COLUMN spec_ec VARCHAR(60) NULL AFTER spec_fibre,
  ADD COLUMN spec_weight VARCHAR(60) NULL AFTER spec_ec,
  ADD COLUMN spec_size VARCHAR(100) NULL AFTER spec_weight,
  ADD COLUMN spec_expansion VARCHAR(100) NULL AFTER spec_size,
  ADD COLUMN spec_sieve VARCHAR(100) NULL AFTER spec_expansion,
  ADD COLUMN spec_chip_size VARCHAR(100) NULL AFTER spec_sieve,
  ADD COLUMN spec_colour VARCHAR(100) NULL AFTER spec_chip_size,
  ADD COLUMN spec_updated_by INT UNSIGNED NULL AFTER spec_colour,
  ADD COLUMN spec_updated_at DATETIME NULL AFTER spec_updated_by,
  ADD CONSTRAINT fk_order_items_spec_user FOREIGN KEY (spec_updated_by) REFERENCES users(id);

-- ───────────── Files ─────────────
-- Documentation: pre-shipment, draft and final documents as three sections (D10).
-- QC / Packaging: sample packing picture (Q6), quality checklist per batch / pallet (Q7).
ALTER TABLE order_documents DROP CONSTRAINT chk_order_documents_category;
ALTER TABLE order_documents ADD CONSTRAINT chk_order_documents_category CHECK (category IN (
  'QUOTATION','PI','ADVANCE_VOUCHER','BALANCE_VOUCHER',
  'CONTAINER_IMAGE','LOADING_IMAGE','QC_MEDIA','LAB_REPORT','QUALITY_CHECKLIST',
  'PACKAGING_IMAGE','PACKAGING_DOC','SAMPLE_PACKING_IMAGE',
  'PRESHIPMENT_DOC','DRAFT_DOC','FINAL_DOC',
  'SHIPPING_DOC','LOADING_BILL','COURIER_SCAN','OTHER'));

-- ───────────── Approvals by Sales (S14, S15, Q5, Q6) ─────────────
-- QC / Packaging sends the sample packing picture, and later the loading photos, to the sales associate.
-- Sales approves or asks for changes. Every round is one row; the newest row of a kind is its current state.
CREATE TABLE order_approvals (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  kind VARCHAR(20) NOT NULL,                        -- SAMPLE_PACKING | LOADING_PHOTOS
  status VARCHAR(12) NOT NULL DEFAULT 'PENDING',    -- PENDING | APPROVED | REJECTED
  note VARCHAR(2000) NULL,                          -- from the team that sent it
  requested_by INT UNSIGNED NOT NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by INT UNSIGNED NULL,
  decided_at DATETIME NULL,
  decision_remarks VARCHAR(2000) NULL,
  up_to_document_id INT UNSIGNED NULL,              -- newest picture of the order that was part of this round
  KEY idx_order_approvals_order (order_id, kind, id),
  CONSTRAINT fk_order_approvals_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_order_approvals_requested_by FOREIGN KEY (requested_by) REFERENCES users(id),
  CONSTRAINT fk_order_approvals_decided_by FOREIGN KEY (decided_by) REFERENCES users(id),
  CONSTRAINT chk_order_approvals_kind CHECK (kind IN ('SAMPLE_PACKING', 'LOADING_PHOTOS')),
  CONSTRAINT chk_order_approvals_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Orders already being packed (or further) were packed under the old rule: they count as approved,
-- so nobody is stopped half-way. The approval is recorded in the name of whoever registered the order.
INSERT INTO order_approvals (order_id, kind, status, note, requested_by, decided_by, decided_at, decision_remarks)
SELECT o.id, 'SAMPLE_PACKING', 'APPROVED', NULL, o.created_by, o.created_by, NOW(), 'Packed before sample approval was introduced'
FROM orders o
WHERE o.status IN ('PACKAGING_IN_PROGRESS', 'PACKAGING_ON_HOLD', 'PACKAGING_ISSUE');

-- ───────────── QC and Packaging are one user (Q1) ─────────────
-- The QC / Production role becomes "QC / Packaging" and does both stages. Packaging users move to it.
INSERT IGNORE INTO role_permissions (role_id, permission) SELECT id, 'packaging.work' FROM roles WHERE code = 'QC';
INSERT IGNORE INTO role_permissions (role_id, permission) SELECT id, 'qc.work' FROM roles WHERE code = 'QC';
UPDATE users SET role_id = (SELECT id FROM (SELECT id FROM roles WHERE code = 'QC') q)
WHERE role_id = (SELECT id FROM (SELECT id FROM roles WHERE code = 'PACKAGING') p);
DELETE FROM roles WHERE code = 'PACKAGING';
UPDATE roles SET name = 'QC / Packaging', description = 'Production, quality check, product specification, packaging, loading photos.'
WHERE code = 'QC' AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM roles WHERE name = 'QC / Packaging') x);
