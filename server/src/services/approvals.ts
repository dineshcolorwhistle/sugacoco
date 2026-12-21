/**
 * Approvals by the sales associate (client changes S14, S15, Q5, Q6 of 2026-12-11):
 *  - Sample packing picture: QC / Packaging sends it before final packing. Packaging cannot be marked
 *    completed until Sales has approved it.
 *  - Loading photos: QC / Packaging uploads them and Sales approves them.
 * Every round is one row in order_approvals; the newest row of a kind is its current state.
 * A round covers the pictures uploaded up to then (up_to_document_id), so:
 *  - while a round is with Sales, its pictures cannot be added to or removed;
 *  - after "changes asked", a corrected picture has to be uploaded before it can be sent again;
 *  - after an approval, only new pictures can be sent (a new round), and approved pictures stay on the order.
 */
import type { Request } from 'express';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Permission } from '../auth/permissions.js';
import { can, type AuthUser } from '../auth/users.js';
import { HttpError } from '../middleware/error.js';
import type { DocumentCategory } from '../workflow/documents.js';
import { isLocked, ORDER_STATUSES, type OrderStatus } from '../workflow/statuses.js';
import { audit } from './audit.js';
import { notifyTeam } from './notify.js';
import { lockOrder } from './workflow.js';

export const APPROVAL_KINDS = ['SAMPLE_PACKING', 'LOADING_PHOTOS'] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

type KindDef = {
  kind: ApprovalKind;
  label: string;
  /** The pictures being approved. */
  category: DocumentCategory;
  /** Who sends them to Sales. */
  senders: Permission[];
  /** Sending opens when the order reaches this status and stays open until the order is closed. */
  from: OrderStatus;
  /** Sending closes when the order has passed this status (the sample is only useful before packing is finished). */
  until?: OrderStatus;
  hint: string;
};

const KINDS: KindDef[] = [
  {
    kind: 'SAMPLE_PACKING', label: 'Sample packing picture', category: 'SAMPLE_PACKING_IMAGE',
    senders: ['packaging.work', 'qc.work'], from: 'AWAITING_PACKAGING', until: 'PACKAGING_ISSUE',
    hint: 'Final packing starts only after the sales associate approves the sample packing picture.',
  },
  {
    kind: 'LOADING_PHOTOS', label: 'Loading photos', category: 'LOADING_IMAGE',
    senders: ['packaging.work', 'qc.work', 'documentation.work'], from: 'AWAITING_PACKAGING',
    hint: 'Upload the loading photos and send them to the sales associate for approval.',
  },
];
const DEF = Object.fromEntries(KINDS.map((k) => [k.kind, k])) as Record<ApprovalKind, KindDef>;
/** The sales associate of the order decides. */
const DECIDERS: Permission[] = ['orders.create'];

const at = (s: OrderStatus) => ORDER_STATUSES.indexOf(s);
function sendOpen(def: KindDef, status: OrderStatus) {
  if (isLocked(status)) return false;
  return at(status) >= at(def.from) && (!def.until || at(status) <= at(def.until));
}

const SELECT = `
  SELECT a.id, a.kind, a.status, a.note, ru.name AS requestedByName, a.requested_at AS requestedAt,
         du.name AS decidedByName, a.decided_at AS decidedAt, a.decision_remarks AS decisionRemarks,
         a.up_to_document_id AS upToDocumentId
  FROM order_approvals a
  JOIN users ru ON ru.id = a.requested_by
  LEFT JOIN users du ON du.id = a.decided_by`;

/** Both approvals of an order: current state, earlier rounds, and what this user may do now. */
export async function approvalsOf(db: Pool | PoolConnection, orderId: number, status: OrderStatus, user: AuthUser) {
  const [rows] = await db.query<RowDataPacket[]>(`${SELECT} WHERE a.order_id = ? ORDER BY a.id DESC`, [orderId]);
  const [files] = await db.query<RowDataPacket[]>(
    'SELECT id, category FROM order_documents WHERE order_id = ? AND deleted_at IS NULL AND category IN (?)',
    [orderId, KINDS.map((k) => k.category)],
  );
  return KINDS.map((def) => {
    const rounds = rows.filter((r) => r.kind === def.kind);
    const current = rounds[0] ?? null;
    const pending = current?.status === 'PENDING';
    const pictures = files.filter((f) => f.category === def.category);
    // Pictures uploaded after the last round was sent: Sales has not seen them.
    const newFiles = current ? pictures.filter((f) => Number(f.id) > Number(current.upToDocumentId ?? 0)).length : pictures.length;
    const open = can(user, ...def.senders) && sendOpen(def, status);
    return {
      kind: def.kind,
      label: def.label,
      category: def.category,
      hint: def.hint,
      /** NONE = nothing sent yet. */
      status: (current?.status ?? 'NONE') as 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED',
      current,
      /** Earlier rounds, newest first. */
      history: rounds.slice(1),
      fileCount: pictures.length,
      newFiles,
      /** This user is one of the senders and the order is at a stage where pictures can be sent. */
      sendOpen: open,
      /** There is something Sales has not seen yet, and nothing is waiting with Sales. */
      canSend: open && !pending && newFiles > 0,
      canDecide: can(user, ...DECIDERS) && pending && !isLocked(status),
    };
  });
}

/** SQL test: the newest approval of `kind` on order `o` is approved. */
export const approvedSql = (kind: ApprovalKind) =>
  `(SELECT a.status FROM order_approvals a WHERE a.order_id = o.id AND a.kind = '${kind}' ORDER BY a.id DESC LIMIT 1) = 'APPROVED'`;

/**
 * Pictures of a round stay as Sales saw them. Called before a picture of `category` is uploaded
 * (documentId undefined) or removed (the picture's id). Does nothing for other categories.
 */
export async function assertPicturesFree(conn: PoolConnection, orderId: number, category: string, documentId?: number) {
  const def = KINDS.find((k) => k.category === category);
  if (!def) return;
  const [rounds] = await conn.query<RowDataPacket[]>(
    'SELECT status, up_to_document_id AS upTo FROM order_approvals WHERE order_id = ? AND kind = ? ORDER BY id DESC',
    [orderId, def.kind],
  );
  if (rounds[0]?.status === 'PENDING') {
    throw new HttpError(409, `The ${def.label.toLowerCase()} ${def.kind === 'SAMPLE_PACKING' ? 'is' : 'are'} with the sales associate for approval. ${
      documentId ? 'Pictures cannot be removed' : 'More pictures can be added'} after Sales has decided.`);
  }
  if (documentId && rounds.some((r) => r.status === 'APPROVED' && Number(r.upTo ?? 0) >= documentId)) {
    throw new HttpError(409, 'Sales approved this picture, so it stays on the order');
  }
}

export async function isApproved(db: Pool | PoolConnection, orderId: number, kind: ApprovalKind) {
  const [[row]] = await db.query<RowDataPacket[]>(
    'SELECT status FROM order_approvals WHERE order_id = ? AND kind = ? ORDER BY id DESC LIMIT 1',
    [orderId, kind],
  );
  return row?.status === 'APPROVED';
}

/** QC / Packaging sends the pictures to the sales associate. Runs in the caller's transaction. */
export async function requestApproval(conn: PoolConnection, req: Request, orderId: number, kind: ApprovalKind, note: string | null) {
  const def = DEF[kind];
  const user = req.user!;
  const { status } = await lockOrder(conn, orderId);
  if (!can(user, ...def.senders)) throw new HttpError(403, 'You do not have permission for this step');
  if (!sendOpen(def, status)) {
    throw new HttpError(409, kind === 'SAMPLE_PACKING'
      ? 'The sample packing picture is sent at the Packaging stage, before packing is completed'
      : 'Loading photos can be sent once the order has reached Packaging');
  }
  const [[files]] = await conn.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS n, MAX(id) AS newest FROM order_documents WHERE order_id = ? AND category = ? AND deleted_at IS NULL',
    [orderId, def.category],
  );
  if (!Number(files.n)) throw new HttpError(409, `Upload the ${def.label.toLowerCase()} first`);
  const [[last]] = await conn.query<RowDataPacket[]>(
    'SELECT status, up_to_document_id AS upTo FROM order_approvals WHERE order_id = ? AND kind = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
    [orderId, kind],
  );
  if (last?.status === 'PENDING') throw new HttpError(409, 'This is already with the sales associate for approval');
  // Sales has decided on every picture there is: there must be a new one to send.
  if (last && Number(files.newest) <= Number(last.upTo ?? 0)) {
    throw new HttpError(409, last.status === 'REJECTED'
      ? 'Sales asked for changes. Upload the corrected picture first, then send it again.'
      : 'Sales has already approved these pictures. Upload the new pictures first.');
  }
  const [r] = await conn.query<ResultSetHeader>(
    'INSERT INTO order_approvals (order_id, kind, note, requested_by, up_to_document_id) VALUES (?, ?, ?, ?, ?)',
    [orderId, kind, note, user.id, files.newest],
  );
  await audit(req, { action: 'APPROVAL_REQUESTED', entityType: 'approval', entityId: r.insertId, orderId, changes: { kind: def.label, note } }, conn);
  await notifyTeam(conn, user.id, orderId, { title: `${def.label}: please approve`, message: note, permissions: [], creator: true });
}

/** The sales associate approves, or asks for changes (remarks needed). */
export async function decideApproval(conn: PoolConnection, req: Request, orderId: number, approvalId: number, approve: boolean, remarks: string | null) {
  const user = req.user!;
  const { status } = await lockOrder(conn, orderId);
  if (isLocked(status)) throw new HttpError(409, 'This order is closed or cancelled and can no longer be changed');
  if (!can(user, ...DECIDERS)) throw new HttpError(403, 'Only the sales associate can approve this');
  const [[row]] = await conn.query<RowDataPacket[]>(
    'SELECT id, kind, status FROM order_approvals WHERE id = ? AND order_id = ? FOR UPDATE',
    [approvalId, orderId],
  );
  if (!row) throw new HttpError(404, 'Approval request not found');
  if (row.status !== 'PENDING') throw new HttpError(409, 'This was already decided');
  if (!approve && !remarks) {
    throw new HttpError(400, 'Please check the highlighted fields', { fields: { remarks: 'Say what has to be changed' } });
  }
  const def = DEF[row.kind as ApprovalKind];
  await conn.query(
    'UPDATE order_approvals SET status = ?, decided_by = ?, decided_at = NOW(), decision_remarks = ? WHERE id = ?',
    [approve ? 'APPROVED' : 'REJECTED', user.id, remarks, approvalId],
  );
  await audit(req, { action: approve ? 'APPROVAL_GIVEN' : 'APPROVAL_REFUSED', entityType: 'approval', entityId: approvalId, orderId, changes: { kind: def.label, remarks } }, conn);
  await notifyTeam(conn, user.id, orderId, {
    title: approve ? `${def.label} approved by Sales` : `${def.label}: changes asked by Sales`,
    message: remarks ?? (def.kind === 'SAMPLE_PACKING' ? 'Final packing can go ahead' : null),
    permissions: def.senders,
  });
}
