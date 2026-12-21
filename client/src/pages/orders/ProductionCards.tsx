/**
 * Cards for the QC / Packaging team (client change document of 2026-12-11):
 *  - Product specification of every product (Q9): entered by QC / Packaging, shown to everyone on the order.
 *  - Sample packing picture and loading photos (S14, S15, Q5, Q6): uploaded and sent by QC / Packaging,
 *    approved by the sales associate. Final packing waits for the sample approval.
 */
import { useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import {
  useDecideApproval,
  useRequestApproval,
  useSaveSpec,
  useUploadDocuments,
  type ApprovalRound,
  type OrderApproval,
  type OrderDetail,
  type OrderItem,
} from '../../api/orders';
import { fieldErrors, formError } from '../../lib/formErrors';
import { formatDate, formatDateTime } from '../../lib/format';
import { parseNum } from '../../lib/money';
import { apiUrl } from '../../lib/api';
import FilePicker from '../../components/FilePicker';
import { useToast } from '../../components/useToast';

const actionCardSx = { border: '2px solid', borderColor: 'primary.main' } as const;
const pct = (v?: string | null) => (v == null ? '—' : `${Number(v)}%`);
const qty = (v: string) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 });

// ═════════════ Product specification ═════════════

function SpecValue({ label, value }: { label: string; value?: string | null }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 600, fontSize: 14, wordBreak: 'break-word' }}>{value || '—'}</Typography>
    </Box>
  );
}

type SpecForm = { pith: string; chips: string; fibre: string; ec: string; weight: string; size: string; expansion: string; sieve: string; chipSize: string; colour: string };

function SpecDialog({ orderId, item, onClose }: { orderId: number; item: OrderItem; onClose: () => void }) {
  const num = (v?: string | null) => (v == null ? '' : String(Number(v)));
  const [v, setV] = useState<SpecForm>({
    pith: num(item.specPith),
    chips: num(item.specChips),
    fibre: num(item.specFibre),
    ec: item.specEc ?? '',
    weight: item.specWeight ?? '',
    size: item.specSize ?? '',
    expansion: item.specExpansion ?? '',
    sieve: item.specSieve ?? '',
    chipSize: item.specChipSize ?? '',
    colour: item.specColour ?? '',
  });
  const save = useSaveSpec(orderId);
  const toast = useToast();
  const errors = fieldErrors(save.error);
  const set = (k: keyof SpecForm) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const mix = [v.pith, v.chips, v.fibre].map((x) => parseNum(x));
  const mixTotal = mix.every((n) => !Number.isNaN(n)) ? mix.reduce((a, b) => a + b, 0) : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Empty or mistyped numbers are sent as they are, so the server marks the field.
    const n = (x: string) => (Number.isNaN(parseNum(x)) ? (x.trim() as unknown as number) : parseNum(x));
    const text = (x: string) => x.trim() || null;
    save.mutate(
      {
        itemId: item.id!,
        pith: n(v.pith), chips: n(v.chips), fibre: n(v.fibre),
        ec: v.ec.trim(), weight: v.weight.trim(), size: v.size.trim(),
        expansion: text(v.expansion), sieve: text(v.sieve), chipSize: text(v.chipSize), colour: text(v.colour),
      },
      { onSuccess: () => { toast('Product specification saved'); onClose(); } },
    );
  }
  const percentField = (k: 'pith' | 'chips' | 'fibre', label: string) => (
    <Grid size={4}>
      <TextField required label={label} value={v[k]} onChange={set(k)} error={!!errors[k]} helperText={errors[k]} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
    </Grid>
  );
  const textField = (k: keyof SpecForm, label: string, required = false, placeholder?: string) => (
    <Grid size={{ xs: 12, sm: 6 }}>
      <TextField required={required} label={label} placeholder={placeholder} value={v[k]} onChange={set(k)} error={!!errors[k]} helperText={errors[k]} />
    </Grid>
  );

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { component: 'form', onSubmit, noValidate: true } as object }}>
      <DialogTitle>Product specification · {item.productName}</DialogTitle>
      <DialogContent>
        {formError(save.error) && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {formError(save.error)}
          </Alert>
        )}
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600, mb: 1.5 }}>
          Material mix ratio (%)
        </Typography>
        <Grid container spacing={2}>
          {percentField('pith', 'Pith %')}
          {percentField('chips', 'Chips %')}
          {percentField('fibre', 'Fibre %')}
          {mixTotal != null && (
            <Grid size={12} sx={{ pt: '4px !important' }}>
              <Typography variant="body2" sx={{ color: Math.abs(mixTotal - 100) < 0.005 ? 'text.secondary' : 'warning.main' }}>
                Total {mixTotal}%{Math.abs(mixTotal - 100) < 0.005 ? '' : ' · a mix ratio usually adds up to 100%'}
              </Typography>
            </Grid>
          )}
          {textField('ec', 'EC', true, 'e.g. < 0.5 mS/cm')}
          {textField('weight', 'Weight', true, 'e.g. 5 kg')}
          <Grid size={12}>
            <TextField required label="Size" placeholder="e.g. 30 × 30 × 12 cm" value={v.size} onChange={set('size')} error={!!errors.size} helperText={errors.size} />
          </Grid>
        </Grid>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600, mt: 2.5, mb: 1.5 }}>
          Optional
        </Typography>
        <Grid container spacing={2}>
          {textField('expansion', 'Expansion / Volume')}
          {textField('sieve', 'Sieve')}
          {textField('chipSize', 'Chip size')}
          {textField('colour', 'Colour of pith / chips')}
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="contained" loading={save.isPending}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Specification of every product of the order. QC / Packaging fills it in; everyone else reads it. */
export function ProductSpecCard({ detail }: { detail: OrderDetail }) {
  const { items, permissions, order } = detail;
  const [editing, setEditing] = useState<OrderItem | null>(null);
  const canEdit = permissions.canEditSpecs;
  const filled = items.filter((i) => i.specComplete);
  // Nothing to show to the other teams until QC has entered something.
  if (!canEdit && !items.some((i) => i.specUpdatedAt)) return null;
  const missing = items.length - filled.length;

  return (
    <Card id="product-specification" sx={{ scrollMarginTop: 80, ...(canEdit && missing > 0 ? actionCardSx : {}) }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="subtitle1">Product specification</Typography>
          <Typography variant="caption" sx={{ color: missing ? 'warning.main' : 'text.secondary', fontWeight: 600 }}>
            {filled.length} of {items.length} product{items.length > 1 ? 's' : ''} filled in
          </Typography>
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
          {canEdit
            ? 'Enter the specification of every product. Mix ratio, EC, weight and size are compulsory: the order cannot be marked ready for packaging without them.'
            : 'Entered by the QC / Packaging team.'}
        </Typography>
        <Stack spacing={1.5}>
          {items.map((i) => (
            <Box key={i.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '14px', p: 1.75 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.75 }}>
                <Typography sx={{ fontWeight: 700 }}>{i.productName}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {qty(i.quantity)} {i.unit}
                </Typography>
                {!i.specComplete && <Chip size="small" variant="outlined" color="warning" label="Not entered yet" />}
                {canEdit && (
                  <Button size="small" variant={i.specComplete ? 'text' : 'contained'} startIcon={<EditOutlined />} onClick={() => setEditing(i)} sx={{ ml: 'auto !important' }}>
                    {i.specComplete ? 'Edit' : 'Enter specification'}
                  </Button>
                )}
              </Stack>
              {i.specUpdatedAt && (
                <>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5, mt: 1.5 }}>
                    <SpecValue label="Mix ratio · Pith / Chips / Fibre" value={`${pct(i.specPith)} / ${pct(i.specChips)} / ${pct(i.specFibre)}`} />
                    <SpecValue label="EC" value={i.specEc} />
                    <SpecValue label="Weight" value={i.specWeight} />
                    <SpecValue label="Size" value={i.specSize} />
                    {i.specExpansion && <SpecValue label="Expansion / Volume" value={i.specExpansion} />}
                    {i.specSieve && <SpecValue label="Sieve" value={i.specSieve} />}
                    {i.specChipSize && <SpecValue label="Chip size" value={i.specChipSize} />}
                    {i.specColour && <SpecValue label="Colour of pith / chips" value={i.specColour} />}
                  </Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }}>
                    Updated by {i.specUpdatedByName ?? '—'}, {formatDateTime(i.specUpdatedAt)}
                  </Typography>
                </>
              )}
            </Box>
          ))}
        </Stack>
      </CardContent>
      {editing && <SpecDialog key={editing.id} orderId={order.id} item={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

// ═════════════ Approvals by Sales: sample packing picture, loading photos ═════════════

const APPROVAL_CHIP: Record<OrderApproval['status'], { label: string; color: 'default' | 'warning' | 'success' | 'error' }> = {
  NONE: { label: 'Not sent yet', color: 'default' },
  PENDING: { label: 'Waiting for Sales', color: 'warning' },
  APPROVED: { label: 'Approved by Sales', color: 'success' },
  REJECTED: { label: 'Changes asked', color: 'error' },
};

function RoundLine({ round }: { round: ApprovalRound }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Sent by {round.requestedByName}, {formatDateTime(round.requestedAt)}
        {round.note ? ` · ${round.note}` : ''}
      </Typography>
      {round.decidedAt && (
        <Typography variant="body2" sx={{ color: round.status === 'APPROVED' ? 'success.main' : 'error.main' }}>
          {round.status === 'APPROVED' ? 'Approved' : 'Changes asked'} by {round.decidedByName}, {formatDateTime(round.decidedAt)}
          {round.decisionRemarks ? ` · ${round.decisionRemarks}` : ''}
        </Typography>
      )}
    </Box>
  );
}

function ApprovalCard({ detail, approval }: { detail: OrderDetail; approval: OrderApproval }) {
  const orderId = detail.order.id;
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const [deciding, setDeciding] = useState<'approve' | 'changes' | null>(null);
  const [remarks, setRemarks] = useState('');
  const upload = useUploadDocuments(orderId);
  const send = useRequestApproval(orderId);
  const decide = useDecideApproval(orderId);
  const toast = useToast();
  const pictures = detail.documents.filter((d) => d.category === approval.category);
  const canUpload = detail.permissions.uploadCategories.includes(approval.category) && approval.status !== 'PENDING';
  const chip = APPROVAL_CHIP[approval.status];
  // The card is highlighted for whoever has to act on it now.
  const sample = approval.kind === 'SAMPLE_PACKING';
  // The sender's turn: nothing sent yet, Sales asked for changes, or new pictures are not sent yet.
  const senderTurn = approval.sendOpen && approval.status !== 'PENDING' && (approval.newFiles > 0 || (sample && approval.status !== 'APPROVED'));
  const mine = approval.canDecide || senderTurn;
  const errors = fieldErrors(decide.error);
  const sendLabel = approval.status === 'NONE' ? 'Send to Sales for approval' : approval.status === 'APPROVED' ? 'Send the new pictures to Sales' : 'Send again to Sales';
  // Pictures uploaded after the last round was sent: Sales has not seen them.
  const sentUpTo = approval.current?.upToDocumentId ?? 0;
  const unsent = (id: number) => approval.status !== 'NONE' && id > sentUpTo;

  function uploadFiles() {
    upload.mutate(
      { files, category: approval.category },
      {
        onSuccess: () => { toast(`${files.length} file${files.length > 1 ? 's' : ''} uploaded`); setFiles([]); },
        onError: (e) => toast(formError(e) ?? 'Upload failed', 'error'),
      },
    );
  }
  function onDecide(e: FormEvent) {
    e.preventDefault();
    if (!approval.current || !deciding) return;
    decide.mutate(
      { id: approval.current.id, approve: deciding === 'approve', remarks: remarks.trim() || null },
      { onSuccess: () => { toast(deciding === 'approve' ? `${approval.label} approved` : 'Sent back to QC / Packaging'); setDeciding(null); setRemarks(''); } },
    );
  }

  return (
    <Card id={sample ? 'sample-packing' : 'loading-photos'} sx={{ scrollMarginTop: 80, ...(mine ? actionCardSx : {}) }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="subtitle1">{approval.label}</Typography>
          <Chip size="small" variant="outlined" color={chip.color} label={chip.label} />
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.25 }}>
          {approval.hint}
        </Typography>

        {pictures.length > 0 ? (
          <Stack spacing={0.25} sx={{ mb: 1.25 }}>
            {pictures.map((d) => (
              <Link key={d.id} href={apiUrl(`/documents/${d.id}/download?inline=1`)} target="_blank" rel="noopener" underline="hover" sx={{ fontSize: 14, fontWeight: 500, wordBreak: 'break-all' }}>
                {d.originalName}
                <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 0.75 }}>
                  {formatDate(d.createdAt)}
                </Typography>
                {unsent(d.id) && (
                  <Typography component="span" variant="caption" sx={{ color: 'warning.dark', fontWeight: 600, ml: 0.75 }}>
                    New · not sent to Sales yet
                  </Typography>
                )}
              </Link>
            ))}
          </Stack>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.disabled', mb: 1.25 }}>
            No pictures uploaded yet.
          </Typography>
        )}

        {approval.current && <RoundLine round={approval.current} />}
        {approval.history.length > 0 && (
          <Box sx={{ mt: 1 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
              Earlier
            </Typography>
            <Stack spacing={0.75} divider={<Divider />} sx={{ mt: 0.5 }}>
              {approval.history.map((r) => (
                <RoundLine key={r.id} round={r} />
              ))}
            </Stack>
          </Box>
        )}

        {approval.sendOpen && approval.status === 'PENDING' && (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            With the sales associate. Pictures can be added or removed after Sales has decided.
          </Alert>
        )}
        {approval.sendOpen && approval.status === 'REJECTED' && approval.newFiles === 0 && (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            Sales asked for changes. Upload the corrected picture, then send it again.
          </Alert>
        )}
        {canUpload && (
          <Box sx={{ mt: 1.5 }}>
            <FilePicker label={approval.status === 'REJECTED' ? 'Choose the corrected pictures' : pictures.length ? 'Add more pictures' : 'Choose pictures'} hint="Photos or PDF, 15 MB each" files={files} onChange={setFiles} onError={(m) => toast(m, 'error')} />
            {files.length > 0 && (
              <Button variant="outlined" onClick={uploadFiles} loading={upload.isPending} sx={{ mt: 1 }}>
                Upload {files.length} file{files.length > 1 ? 's' : ''}
              </Button>
            )}
          </Box>
        )}
        {approval.canSend && files.length === 0 && (
          <Stack spacing={1.25} sx={{ mt: 1.5 }}>
            <TextField size="small" label="Note for Sales (optional)" value={note} onChange={(e) => setNote(e.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
            <Button
              variant="contained"
              startIcon={<SendOutlined />}
              loading={send.isPending}
              onClick={() =>
                send.mutate(
                  { kind: approval.kind, note: note.trim() || null },
                  { onSuccess: () => { toast('Sent to the sales associate'); setNote(''); }, onError: (e) => toast(formError(e) ?? 'Could not send', 'error') },
                )
              }
            >
              {sendLabel}
            </Button>
          </Stack>
        )}
        {approval.canDecide && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <Button variant="contained" onClick={() => { decide.reset(); setRemarks(''); setDeciding('approve'); }} sx={{ flex: 1 }}>
              Approve
            </Button>
            <Button variant="outlined" color="error" onClick={() => { decide.reset(); setRemarks(''); setDeciding('changes'); }} sx={{ flex: 1 }}>
              Ask for changes
            </Button>
          </Stack>
        )}
      </CardContent>

      <Dialog open={!!deciding} onClose={() => setDeciding(null)} fullWidth maxWidth="xs" slotProps={{ paper: { component: 'form', onSubmit: onDecide, noValidate: true } as object }}>
        <DialogTitle>{deciding === 'approve' ? `Approve the ${approval.label.toLowerCase()}?` : 'Ask for changes'}</DialogTitle>
        <DialogContent>
          {formError(decide.error) && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formError(decide.error)}
            </Alert>
          )}
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            {deciding === 'approve'
              ? sample
                ? 'QC / Packaging can go ahead with the final packing.'
                : 'QC / Packaging is told the loading photos are approved.'
              : 'Say what has to be changed. QC / Packaging sends it again after correcting it.'}
          </Typography>
          <TextField
            multiline
            minRows={2}
            required={deciding === 'changes'}
            label={deciding === 'approve' ? 'Remarks (optional)' : 'What has to be changed'}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            error={!!errors.remarks}
            helperText={errors.remarks}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button color="inherit" onClick={() => setDeciding(null)}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" color={deciding === 'changes' ? 'error' : 'primary'} loading={decide.isPending}>
            {deciding === 'approve' ? 'Approve' : 'Send back'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

/** The approvals that are in play on this order for this user. */
export function ApprovalCards({ detail }: { detail: OrderDetail }) {
  const uploadable = detail.permissions.uploadCategories;
  const shown = detail.approvals.filter((a) => a.status !== 'NONE' || a.sendOpen || (a.fileCount > 0 && uploadable.includes(a.category)));
  return (
    <>
      {shown.map((a) => (
        <ApprovalCard key={a.kind} detail={detail} approval={a} />
      ))}
    </>
  );
}
