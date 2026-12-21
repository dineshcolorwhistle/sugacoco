/** Which file categories each permission may upload, and who may see them. Enforced on every document API. */
import type { Permission } from '../auth/permissions.js';
import type { AuthUser } from '../auth/users.js';
import { isLocked, ORDER_STATUSES, type OrderStatus } from './statuses.js';

export const DOCUMENT_CATEGORIES = [
  'QUOTATION',
  'PI',
  'ADVANCE_VOUCHER',
  'BALANCE_VOUCHER',
  'CONTAINER_IMAGE',
  'LOADING_IMAGE',
  'QC_MEDIA',
  'LAB_REPORT',
  'QUALITY_CHECKLIST',
  'PACKAGING_IMAGE',
  'PACKAGING_DOC',
  'SAMPLE_PACKING_IMAGE',
  'PRESHIPMENT_DOC',
  'DRAFT_DOC',
  'FINAL_DOC',
  'SHIPPING_DOC',
  'LOADING_BILL',
  'COURIER_SCAN',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/** Files that show prices or payments. Hidden from QC/Packaging unless allowed to see pricing. */
// Shipping documents, loading bills and "other" files often carry invoice values too.
export const FINANCIAL_CATEGORIES: readonly DocumentCategory[] = [
  'QUOTATION', 'PI', 'ADVANCE_VOUCHER', 'BALANCE_VOUCHER',
  'PRESHIPMENT_DOC', 'DRAFT_DOC', 'FINAL_DOC', 'SHIPPING_DOC', 'LOADING_BILL', 'COURIER_SCAN', 'OTHER',
];

/**
 * Who may upload what, and from which stage on (`from` = the order must have reached this status).
 * A user gets every category of every permission their role has.
 */
const UPLOAD_RULES: { perm: Permission; categories: readonly DocumentCategory[]; from?: OrderStatus }[] = [
  // Lab reports are optional and can be added at any time, before or after production.
  // The quotation is no longer attached (S7 of 2026-12-11); quotations already on an order stay visible.
  { perm: 'orders.create', categories: ['PI', 'ADVANCE_VOUCHER', 'BALANCE_VOUCHER', 'LAB_REPORT', 'OTHER'] },
  { perm: 'payments.record', categories: ['ADVANCE_VOUCHER', 'BALANCE_VOUCHER'] },
  // QC and Packaging are one user (Q1): lab / QC reports (Q3), the quality checklist of each batch / pallet (Q7),
  // the sample packing picture (Q6) and the loading photos (Q5), which the sales associate approves.
  { perm: 'qc.work', categories: ['QC_MEDIA', 'LAB_REPORT', 'QUALITY_CHECKLIST', 'CONTAINER_IMAGE', 'LOADING_IMAGE'], from: 'AWAITING_QC' },
  { perm: 'packaging.work', categories: ['SAMPLE_PACKING_IMAGE', 'PACKAGING_IMAGE', 'PACKAGING_DOC', 'LOADING_IMAGE'], from: 'AWAITING_PACKAGING' },
  // Documentation starts together with production (pre-shipment documents, container booking), so its files open
  // at the same time. Its papers go in three sections (D10): pre-shipment, draft and final documents.
  { perm: 'documentation.work', categories: ['PRESHIPMENT_DOC', 'DRAFT_DOC', 'LOADING_IMAGE', 'CONTAINER_IMAGE', 'LOADING_BILL', 'OTHER'], from: 'AWAITING_QC' },
  { perm: 'documentation.work', categories: ['FINAL_DOC'], from: 'READY_FOR_DOCUMENTATION' },
  // Scanned copy of the documents couriered to the customer (D5): once the BL is released.
  { perm: 'documentation.work', categories: ['COURIER_SCAN'], from: 'AWAITING_DELIVERY' },
];

export function uploadCategoriesAt(user: AuthUser, status: OrderStatus): readonly DocumentCategory[] {
  if (isLocked(status)) return [];
  const reached = (from?: OrderStatus) => !from || ORDER_STATUSES.indexOf(status) >= ORDER_STATUSES.indexOf(from);
  // Set keeps the rule order, so a QC user still sees "QC media" first.
  const out = new Set<DocumentCategory>();
  for (const rule of UPLOAD_RULES) {
    if (user.permissions.includes(rule.perm) && reached(rule.from)) rule.categories.forEach((c) => out.add(c));
  }
  // Financial files can't be added by someone who can't see them.
  return [...out].filter((c) => canView(user, c));
}

export function canUpload(user: AuthUser, category: DocumentCategory, status: OrderStatus): boolean {
  return uploadCategoriesAt(user, status).includes(category);
}

export function canView(user: AuthUser, category: string): boolean {
  if (FINANCIAL_CATEGORIES.includes(category as DocumentCategory)) return user.canViewPricing;
  return true;
}
