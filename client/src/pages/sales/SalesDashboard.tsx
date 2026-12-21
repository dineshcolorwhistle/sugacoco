import { Link as RouterLink } from 'react-router';
import { Box, Button, Card, Grid, Skeleton, Stack, Typography } from '@mui/material';
import AddOutlined from '@mui/icons-material/AddOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import DirectionsBoatOutlined from '@mui/icons-material/DirectionsBoatOutlined';
import { useOptions, useOrders, useOrderSummary, withSaved } from '../../api/orders';
import UnitFlag from '../../components/UnitFlag';
import { useMe } from '../../auth/useAuth';
import PageHeader from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import StatCard from '../../components/StatCard';
import type { StatColor } from '../../theme';
import OrdersTable from '../orders/OrdersTable';
import { SALES_FILTERS } from './MyOrdersPage';

const TILES: { key: string; label: string; color: StatColor; icon: React.ReactNode }[] = [
  { key: 'all', label: 'Total Orders', color: 'pink', icon: <ReceiptLongOutlined /> },
  { key: 'closed', label: 'Completed', color: 'green', icon: <TaskAltOutlined /> },
  { key: 'accounts', label: 'With Accounts', color: 'slate', icon: <AccountBalanceOutlined /> },
  { key: 'production', label: 'Production & Packaging', color: 'olive', icon: <PrecisionManufacturingOutlined /> },
  { key: 'shipping', label: 'Shipping & Documents', color: 'teal', icon: <LocalShippingOutlined /> },
  // Shipped orders stay open until the buyer has collected the goods: they need a tile of their own,
  // otherwise an order seems to vanish from the dashboard after the BL release.
  { key: 'delivery', label: 'Shipped - Awaiting Delivery', color: 'blue', icon: <DirectionsBoatOutlined /> },
];

export default function SalesDashboard() {
  const { data: me } = useMe();
  const summary = useOrderSummary(true);
  const action = useOrders({ mine: true, status: SALES_FILTERS.action.statuses, pageSize: 10 });
  // Sample packing pictures / loading photos sent by QC / Packaging and not decided yet.
  const approvals = useOrders({ mine: true, approval: 'PENDING', pageSize: 10 });
  // Every container has gated in: the pending payment can be recorded.
  const payments = useOrders({ mine: true, paymentDue: true, pageSize: 10 });
  const recent = useOrders({ mine: true, pageSize: 8 });
  const counts = summary.data?.counts ?? {};
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const count = (key: string) => key === 'all' ? total : SALES_FILTERS[key].statuses.reduce((n, s) => n + (counts[s] ?? 0), 0);
  // Country-wise: the associate's orders per manufacturing unit (S2).
  const unitRows = summary.data?.units ?? [];
  const units = withSaved(useOptions().MANUFACTURING_UNIT, ...unitRows.map((u) => u.unit));
  const unassigned = total - unitRows.reduce((sum, row) => sum + row.total, 0);

  return (
    <Box>
      <PageHeader
        overline={`Welcome back, ${me?.name ?? ''}`}
        title="Dashboard"
        actions={
          <Button variant="contained" startIcon={<AddOutlined />} component={RouterLink} to="/sales/orders/new">
            Create order
          </Button>
        }
      />

      {summary.error && <ErrorState error={summary.error} onRetry={() => summary.refetch()} />}
      <Grid container spacing={2.5} sx={{ mb: 4 }}>
        {TILES.map((t) => (
          <Grid key={t.key} size={{ xs: 6, sm: 4, lg: 'grow' }}>
            <StatCard
              label={t.label}
              value={summary.error ? '—' : count(t.key)}
              icon={t.icon}
              color={t.color}
              to={`/sales/orders?filter=${t.key}`}
              loading={summary.isPending}
            />
          </Grid>
        ))}
      </Grid>

      <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
        Orders by manufacturing unit
      </Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${Math.min(Math.max(units.length, 1), 4)}, minmax(0, 1fr))` }, mb: 4 }}>
        {units.map((u) => {
          const row = unitRows.find((r) => r.unit === u);
          return (
            <Card key={u} component={RouterLink} to={`/sales/orders?unit=${encodeURIComponent(u)}`}
              sx={{ p: 1.75, display: 'flex', alignItems: 'center', gap: 1.5, textDecoration: 'none', '&:hover': { bgcolor: 'action.hover' } }}>
              <UnitFlag unit={u} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 14, wordBreak: 'break-word' }}>{u}</Typography>
                {summary.error ? <Typography variant="body2">Counts unavailable</Typography> : summary.isPending ? (
                  <Skeleton width={110} sx={{ fontSize: 12 }} />
                ) : (
                  <>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, color: row?.open ? 'success.main' : 'text.secondary' }}>
                      {row?.open ? `${row.open} open order${row.open === 1 ? '' : 's'}` : 'No open orders'}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      {row?.total ?? 0} in all · {row?.completed ?? 0} completed
                    </Typography>
                  </>
                )}
              </Box>
            </Card>
          );
        })}
        {unassigned > 0 && <Card sx={{ p: 1.75 }}>Unit not set · {unassigned} in all</Card>}
        {!summary.isPending && !summary.error && !units.length && !total && <Typography>No manufacturing units configured.</Typography>}
      </Box>

      {(approvals.data?.orders.length ?? 0) > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" component="h2">
            Waiting for your approval
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
            QC / Packaging sent pictures. Open the order to approve them or ask for changes.
          </Typography>
          <OrdersTable showUnit orders={approvals.data!.orders} />
        </Box>
      )}

      {(payments.data?.orders.length ?? 0) > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" component="h2">
            Pending payment to record
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
            Every container has gated in. Record the buyer's pending payment so Accounts can verify it and the Bill of Lading can be released.
          </Typography>
          <OrdersTable showUnit orders={payments.data!.orders} />
        </Box>
      )}

      {(action.data?.orders.length ?? 0) > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
            Needs your action
          </Typography>
          <OrdersTable showUnit orders={action.data!.orders} />
        </Box>
      )}

      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1.5 }}>
        <Typography variant="h6" component="h2">
          Recent orders
        </Typography>
        <Button component={RouterLink} to="/sales/orders">
          View all
        </Button>
      </Stack>
      {recent.error ? (
        <ErrorState error={recent.error} onRetry={() => recent.refetch()} />
      ) : !recent.isPending && recent.data?.orders.length === 0 ? (
        <Card>
          <EmptyState
            title="No orders yet"
            text="When a buyer approves a PI, register it here."
            action={
              <Button variant="contained" component={RouterLink} to="/sales/orders/new">
                Create your first order
              </Button>
            }
          />
        </Card>
      ) : (
        <OrdersTable showUnit orders={recent.data?.orders ?? []} loading={recent.isPending} />
      )}
    </Box>
  );
}
