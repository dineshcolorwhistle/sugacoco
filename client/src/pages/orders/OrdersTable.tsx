import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Box,
  Card,
  CardActionArea,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { OrderListRow } from '../../api/orders';
import { formatDate, formatDateTime, formatMoney } from '../../lib/format';
import StatusChip from '../../components/StatusChip';
import { ORDER_LINK_COLOR } from '../../theme';

type Props = { orders: OrderListRow[]; loading?: boolean; showValue?: boolean; showOwner?: boolean; showUnit?: boolean };

const APPROVAL_LABEL = { SAMPLE_PACKING: 'Sample packing picture', LOADING_PHOTOS: 'Loading photos' } as const;
/** What waits for the sales associate on this order: pictures to approve, a payment to record, an invoice or a delivery to confirm. */
function ApprovalWaiting({ order }: { order: OrderListRow }) {
  const lines = [
    order.approvalsWaiting?.length ? `Approval waiting: ${order.approvalsWaiting.map((k) => APPROVAL_LABEL[k]).join(', ')}` : null,
    order.paymentDue ? 'Gate-in done: record the pending payment' : null,
    order.invoiceDue ? 'Invoice checked: confirm it for the BL release' : null,
    order.documentsDue ? 'Documents couriered: confirm the buyer received them' : null,
    order.deliveryDue && !order.documentsDue ? 'Confirm when the buyer has collected the shipment' : null,
  ].filter(Boolean);
  if (!lines.length) return null;
  return (
    <>
      {lines.map((l) => (
        <Typography key={l} variant="caption" sx={{ display: 'block', mt: 0.5, color: 'warning.dark', fontWeight: 600 }}>
          {l}
        </Typography>
      ))}
    </>
  );
}

/** Orders as a table on desktop and cards on phones. Rows open the order. */
export default function OrdersTable({ orders, loading, showValue = true, showOwner = false, showUnit = showOwner }: Props) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const navigate = useNavigate();
  const hasValue = showValue && orders.some((o) => o.totalValue !== undefined);

  if (!isDesktop) {
    return (
      <Stack spacing={1.5}>
        {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={110} />)}
        {orders.map((o) => (
          <Card key={o.id}>
            <CardActionArea component={RouterLink} to={`/orders/${o.id}`} sx={{ p: 2 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                <Typography sx={{ fontWeight: 600 }}>{o.orderNo}</Typography>
                {hasValue && <Typography sx={{ fontWeight: 600 }}>{formatMoney(o.totalValue, o.currency)}</Typography>}
              </Stack>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {o.customerName} · PI no: {o.piNumber}
                {showUnit && ` · ${o.manufacturingUnit || 'Unit not set'}`}
                {showOwner && ` · ${o.createdByName}`}
              </Typography>
              <Stack direction="row" sx={{ mt: 1, justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Box>
                  <StatusChip status={o.status} />
                  <ApprovalWaiting order={o} />
                </Box>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {formatDate(o.piDate)}
                </Typography>
              </Stack>
            </CardActionArea>
          </Card>
        ))}
      </Stack>
    );
  }

  return (
    <Card>
      <TableContainer>
        <Table aria-label="Orders">
          <TableHead>
            <TableRow>
              <TableCell>Order / PI</TableCell>
              <TableCell>Buyer</TableCell>
              <TableCell>PI date</TableCell>
              {hasValue && <TableCell align="right">Value</TableCell>}
              <TableCell>Status</TableCell>
              <TableCell>Last update</TableCell>
              {showUnit && <TableCell>Unit</TableCell>}
              {showOwner && <TableCell>Sales</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={8}>
                    <Skeleton />
                  </TableCell>
                </TableRow>
              ))}
            {orders.map((o) => (
              <TableRow key={o.id} hover onClick={() => navigate(`/orders/${o.id}`)} sx={{ cursor: 'pointer' }}>
                <TableCell>
                  <Typography
                    component={RouterLink}
                    to={`/orders/${o.id}`}
                    onClick={(e) => e.stopPropagation()}
                    sx={{ fontWeight: 600, fontSize: 14, color: ORDER_LINK_COLOR, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                  >
                    {o.orderNo}
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {o.piNumber}
                  </Typography>
                </TableCell>
                <TableCell>{o.customerName}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(o.piDate)}</TableCell>
                {hasValue && (
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {formatMoney(o.totalValue, o.currency)}
                  </TableCell>
                )}
                <TableCell>
                  <StatusChip status={o.status} />
                  <ApprovalWaiting order={o} />
                </TableCell>
                <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{formatDateTime(o.statusChangedAt)}</TableCell>
                {showUnit && <TableCell>{o.manufacturingUnit || '—'}</TableCell>}
                {showOwner && <TableCell>{o.createdByName}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}
