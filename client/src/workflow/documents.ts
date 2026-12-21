/** Mirror of server/src/workflow/documents.ts (labels only; permissions come from the API). */
export type DocumentCategory =
  | 'QUOTATION'
  | 'PI'
  | 'ADVANCE_VOUCHER'
  | 'BALANCE_VOUCHER'
  | 'CONTAINER_IMAGE'
  | 'LOADING_IMAGE'
  | 'QC_MEDIA'
  | 'LAB_REPORT'
  | 'QUALITY_CHECKLIST'
  | 'PACKAGING_IMAGE'
  | 'PACKAGING_DOC'
  | 'SAMPLE_PACKING_IMAGE'
  | 'PRESHIPMENT_DOC'
  | 'DRAFT_DOC'
  | 'FINAL_DOC'
  | 'SHIPPING_DOC'
  | 'LOADING_BILL'
  | 'COURIER_SCAN'
  | 'OTHER';

export const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  QUOTATION: 'Quotation',
  PI: 'Proforma Invoice (PI)',
  ADVANCE_VOUCHER: 'Advance payment proof (SWIFT copy)',
  BALANCE_VOUCHER: 'Pending payment proof',
  CONTAINER_IMAGE: 'Container image',
  LOADING_IMAGE: 'Loading photos',
  QC_MEDIA: 'QC photo',
  LAB_REPORT: 'Lab report / QC report',
  QUALITY_CHECKLIST: 'Quality checklist (batch / pallet)',
  PACKAGING_IMAGE: 'Packaging photo',
  PACKAGING_DOC: 'Packaging document',
  SAMPLE_PACKING_IMAGE: 'Sample packing picture',
  PRESHIPMENT_DOC: 'Pre-shipment documents',
  DRAFT_DOC: 'Draft documents',
  FINAL_DOC: 'Final documents',
  SHIPPING_DOC: 'Shipping document (earlier uploads)',
  LOADING_BILL: 'Container loading bill',
  COURIER_SCAN: 'Couriered documents (scanned copy)',
  OTHER: 'Other',
};

export const ACCEPT_FILES = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx';
export const MAX_FILE_MB = 15;
