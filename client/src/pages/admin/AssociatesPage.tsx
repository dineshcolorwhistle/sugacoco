import { Box, MenuItem, Stack, Tab, Tabs, TextField } from '@mui/material';
import { useOrderFilters } from '../../api/orders';
import { useMe } from '../../auth/useAuth';
import { can } from '../../auth/roles';
import ErrorState from '../../components/ErrorState';
import PageHeader from '../../components/PageHeader';
import { useUrlState } from '../../lib/useUrlState';
import OrdersListPage from '../orders/OrdersListPage';
import CustomersPage from '../sales/CustomersPage';

export default function AssociatesPage() {
  const { data: me } = useMe();
  const filters = useOrderFilters();
  const [by, setBy] = useUrlState('by');
  const [unit, setUnit] = useUrlState('unit');
  const [tab, setTab] = useUrlState('view', 'orders');
  const buyersAllowed = can(me, 'customers.view') || can(me, 'customers.manage');
  const view = buyersAllowed && tab === 'buyers' ? 'buyers' : 'orders';
  return (
    <Box>
      <PageHeader overline="MD / Admin" title="All Associates Data" />
      {filters.error && <ErrorState error={filters.error} onRetry={() => filters.refetch()} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField select label="Associate" value={by} onChange={(e) => setBy(e.target.value, { resetPage: true })}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">All associates</MenuItem>
          {filters.data?.associates.map((a) => <MenuItem key={a.id} value={String(a.id)}>{a.name}</MenuItem>)}
        </TextField>
        <TextField select label="Manufacturing unit" value={unit} onChange={(e) => setUnit(e.target.value, { resetPage: true })}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">All units</MenuItem>
          {filters.data?.units.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
        </TextField>
      </Stack>
      <Tabs value={view} onChange={(_, next) => setTab(next, { resetPage: true })} sx={{ my: 2 }} aria-label="Associate records">
        <Tab label="Orders" value="orders" />
        {buyersAllowed && <Tab label="Buyers" value="buyers" />}
      </Tabs>
      {view === 'buyers'
        ? <CustomersPage basePath="/admin/customers" readOnly associateFilters={{ createdBy: Number(by) || undefined, unit }} />
        : <OrdersListPage embedded overline="MD / Admin" title="Orders" />}
    </Box>
  );
}
