import { useSearchParams } from 'react-router';
import { Alert, Box, Card, Chip, Grid, Skeleton, Stack, Tab, Tabs, Typography } from '@mui/material';
import PlaylistAddOutlined from '@mui/icons-material/PlaylistAddOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import { useMe } from '../../auth/useAuth';
import { useDocumentationQueue, type StageRow } from '../../api/stages';
import { useOptions, withSaved } from '../../api/orders';
import UnitFlag from '../../components/UnitFlag';
import { formatDateTime } from '../../lib/format';
import { PACKAGING_STATUS_LABEL, QC_STATUS_LABEL, type OrderStatus, type QcStatus } from '../../workflow/statuses';
import PageHeader from '../../components/PageHeader';
import ListPagination from '../../components/ListPagination';
import { usePaged } from '../../lib/usePaged';
import StatCard from '../../components/StatCard';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import StageOrderCard from '../../components/StageOrderCard';

// Flow: book (can start during production) → load → gate-in → balance approved by Accounts → BL release → courier & email.
// "Production" is the first tab (D3): Documentation starts together with production (pre-shipment documents, container booking).
const ALL_GROUPS: { key: string; label: string; statuses: OrderStatus[]; empty: string }[] = [
  {
    key: 'production',
    label: 'Production',
    statuses: ['AWAITING_QC', 'QC_IN_PROGRESS', 'WAITING_FOR_MATERIALS', 'AWAITING_QUALITY_CHECK', 'AWAITING_PACKAGING', 'PACKAGING_IN_PROGRESS', 'PACKAGING_ON_HOLD', 'PACKAGING_ISSUE'],
    empty: 'No orders in production.',
  },
  { key: 'start', label: 'To start', statuses: ['READY_FOR_DOCUMENTATION'], empty: 'No packed orders waiting for loading.' },
  { key: 'loading', label: 'Loading & gate-in', statuses: ['DOCUMENTATION_IN_PROGRESS'], empty: 'No orders being loaded.' },
  { key: 'balance', label: 'Waiting for pending payment', statuses: ['AWAITING_BALANCE_VERIFICATION', 'BALANCE_REJECTED'], empty: 'No orders waiting for pending payment.' },
  { key: 'release', label: 'BL release', statuses: ['AWAITING_DOCUMENT_RELEASE'], empty: 'No orders ready for the Bill of Lading release.' },
  { key: 'delivery', label: 'Courier & email', statuses: ['AWAITING_DELIVERY'], empty: 'No shipped orders waiting for documents courier or delivery.' },
];

/** The single-job screens (menu items): which stages they show and how they are titled. */
const JOBS = {
  booking: { title: 'Container Booking', subtitle: 'QC / Packaging is working on these orders. Prepare the pre-shipment documents and book the containers meanwhile.', groups: ['production'] },
  loading: { title: 'Loading & Gate-in', subtitle: 'Packed orders: start loading, then enter the loading and gate-in of every container.', groups: ['start', 'loading'] },
  release: { title: 'BL Release', subtitle: 'Check the invoice, wait for the sales associate to confirm it, then release the Bill of Lading.', groups: ['release'] },
  courier: { title: 'Courier & Email', subtitle: 'The BL is released. Mark the documents as couriered and emailed.', groups: ['delivery'] },
} as const;

/** Without `job` this is the full queue with every stage as a tab. With `job` it is one job of Documentation as its own screen. */
export default function DocumentationQueuePage({ job }: { job?: keyof typeof JOBS }) {
  const GROUPS = job ? ALL_GROUPS.filter((g) => (JOBS[job].groups as readonly string[]).includes(g.key)) : ALL_GROUPS;
  const defaultTab = GROUPS[0].key;
  const { data: me } = useMe();
  const [params, setParams] = useSearchParams();
  const { data, isPending, error, refetch } = useDocumentationQueue();
  const all = data?.orders ?? [];
  // Production comes first (D3). When it is empty, open the first tab that has orders, so a new user
  // does not land on an empty list while work is waiting in another tab.
  const firstWithOrders = GROUPS.find((g) => all.some((o) => g.statuses.includes(o.status)))?.key;
  const fallbackTab = firstWithOrders ?? defaultTab;
  const tab = GROUPS.some((g) => g.key === params.get('tab')) ? params.get('tab')! : fallbackTab;
  // One Documentation user handles every unit (D1); this shows the orders of one unit at a time (D2).
  const unit = params.get('unit') ?? '';
  const units = withSaved(useOptions().MANUFACTURING_UNIT, ...all.map((o) => o.manufacturingUnit));
  const orders = unit ? all.filter((o) => o.manufacturingUnit === unit) : all;
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  // Unit counts on a single-job screen count only the orders of that job.
  const inJob = (list: StageRow[]) => (job ? list.filter((o) => GROUPS.some((g) => g.statuses.includes(o.status))) : list);
  const inGroup = (key: string) => orders.filter((o) => GROUPS.find((g) => g.key === key)!.statuses.includes(o.status));
  const group = GROUPS.find((g) => g.key === tab)!;
  const tabPaged = usePaged(inGroup(tab), undefined, tab);

  const meta = (r: StageRow) => [
    // Production (QC) status first, so Documentation can plan the booking (client change D1).
    {
      label: 'Production (QC / Packaging)',
      value: r.packagingStatus && r.packagingStatus !== 'AWAITING'
        ? `Packaging: ${PACKAGING_STATUS_LABEL[r.packagingStatus]}`
        : r.qcStatus ? (QC_STATUS_LABEL[r.qcStatus as QcStatus] ?? r.qcStatus) : 'Not started',
    },
    { label: 'Unit', value: r.manufacturingUnit ?? '—' },
    { label: 'Containers', value: r.shipmentContainers != null ? `${r.containerCount ?? 0} of ${r.shipmentContainers}` : (r.containerCount ?? 0) },
    { label: 'Loaded', value: `${r.loadedCount ?? 0}/${r.containerCount ?? 0}` },
    { label: 'Gate-in', value: `${r.gatedCount ?? 0}/${r.containerCount ?? 0}` },
    { label: 'Released docs', value: r.releasedCount ?? 0 },
    { label: 'Last update', value: formatDateTime(r.statusChangedAt) },
  ];

  return (
    <Box>
      <PageHeader overline={`Welcome back, ${me?.name ?? ''}`} title={job ? JOBS[job].title : 'All Documentation'} subtitle={job ? JOBS[job].subtitle : 'Every order with Documentation, stage by stage: container booking during production, then loading, gate-in, BL release, documents courier and email.'} />
      {/* Manufacturing unit: all units, or one at a time. */}
      <Stack direction="row" spacing={1} sx={{ mb: 2.5, flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }} role="group" aria-label="Manufacturing unit">
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600, mr: 0.5 }}>
          Manufacturing unit
        </Typography>
        <Chip label={`All units (${inJob(all).length})`} color={unit ? 'default' : 'primary'} variant={unit ? 'outlined' : 'filled'} onClick={() => setParam('unit', '')} aria-pressed={!unit} />
        {units.map((u) => (
          <Chip
            key={u}
            icon={<Box sx={{ display: 'flex', pl: 0.5 }}><UnitFlag unit={u} size={22} /></Box>}
            label={`${u} (${inJob(all).filter((o) => o.manufacturingUnit === u).length})`}
            color={unit === u ? 'primary' : 'default'}
            variant={unit === u ? 'filled' : 'outlined'}
            onClick={() => setParam('unit', unit === u ? '' : u)}
            aria-pressed={unit === u}
          />
        ))}
      </Stack>
      {!job && <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[
          { key: 'start', color: 'slate' as const, icon: <PlaylistAddOutlined /> },
          { key: 'loading', color: 'teal' as const, icon: <LocalShippingOutlined /> },
          { key: 'release', color: 'pink' as const, icon: <DescriptionOutlined /> },
          { key: 'delivery', color: 'olive' as const, icon: <AccountBalanceOutlined /> },
        ].map((t) => (
          <Grid key={t.key} size={{ xs: 6, md: 3 }}>
            <StatCard label={GROUPS.find((g) => g.key === t.key)!.label} value={inGroup(t.key).length} icon={t.icon} color={t.color} loading={isPending} to={`?tab=${t.key}${unit ? `&unit=${encodeURIComponent(unit)}` : ''}`} />
          </Grid>
        ))}
      </Grid>}
      {GROUPS.length > 1 && <Tabs value={tab} onChange={(_, v) => setParam('tab', v)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        {GROUPS.map((g) => (
          <Tab key={g.key} value={g.key} label={`${g.label} (${inGroup(g.key).length})`} />
        ))}
      </Tabs>}
      {error && <ErrorState error={error} onRetry={() => refetch()} />}
      {tab === 'balance' && <Alert severity="info" sx={{ mb: 2 }}>Gate-in is done. The Bill of Lading can be released once Accounts approves the pending payment.</Alert>}
      {tab === 'production' && <Alert severity="info" sx={{ mb: 2 }}>{job ? 'Loading and gate-in start after packaging is completed.' : 'QC / Packaging is working on these orders. Prepare the pre-shipment documents and book the containers meanwhile. Loading and gate-in start after packaging is completed.'}</Alert>}
      {tab === 'delivery' && <Alert severity="info" sx={{ mb: 2 }}>{job ? 'The order stays open until the buyer collects the shipment.' : 'The BL is released. Mark the documents as couriered and emailed; the order stays open until the buyer collects the shipment.'}</Alert>}
      <ListPagination page={tabPaged.page} pageSize={tabPaged.pageSize} total={tabPaged.total} onChange={tabPaged.setPage} noun="orders" placement="top" />
      <Stack spacing={1.5}>
        {isPending && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} variant="rounded" height={110} />)}
        {!error && !isPending && !inGroup(tab).length && (
          <Card>
            <EmptyState icon={<LocalShippingOutlined />} title={group.empty} />
          </Card>
        )}
        {tabPaged.pageItems.map((r) => {
          // Every container gated in: nothing left for Documentation until Sales records the balance.
          const waitingForSales =
            r.status === 'DOCUMENTATION_IN_PROGRESS' &&
            (r.containerCount ?? 0) > 0 &&
            r.gatedCount === r.containerCount &&
            (r.shipmentContainers == null || (r.containerCount ?? 0) >= r.shipmentContainers);
          // After the BL: Documentation's own steps are courier and email; the rest is with Accounts and Sales.
          const docsDone = tab === 'delivery' && !!r.couriered && !!r.emailed;
          // Before the BL: Documentation checks the invoice, then waits for the sales associate to confirm it.
          const invoiceWithSales = tab === 'release' && !!r.invoiceChecked && !r.invoiceConfirmed;
          // During production the only job is booking: done once every container of the shipment is entered.
          const booked = (r.containerCount ?? 0) >= (r.shipmentContainers ?? 1);
          return (
            <StageOrderCard
              key={r.id}
              row={r}
              meta={meta(r)}
              chips={
                waitingForSales ? (
                  <Chip size="small" variant="outlined" label="Gated in · waiting for pending payment" />
                ) : tab === 'production' ? (
                  <Chip size="small" variant="outlined" color={booked ? 'success' : 'warning'} label={booked ? 'Containers booked' : (r.containerCount ?? 0) > 0 ? 'More containers to book' : 'Container to book'} />
                ) : tab === 'release' ? (
                  <Chip
                    size="small"
                    variant="outlined"
                    color={r.invoiceConfirmed ? 'success' : 'warning'}
                    label={r.invoiceConfirmed ? 'Invoice confirmed' : r.invoiceChecked ? 'Invoice: waiting for Sales' : 'Invoice to check'}
                  />
                ) : tab === 'delivery' ? (
                  <>
                    <Chip size="small" variant="outlined" color={r.couriered ? 'success' : 'warning'} label={r.couriered ? 'Couriered' : 'Courier pending'} />
                    <Chip size="small" variant="outlined" color={r.emailed ? 'success' : 'warning'} label={r.emailed ? 'Emailed' : 'Email pending'} />
                  </>
                ) : undefined
              }
              action={{
                label: tab === 'start' ? 'Start loading' : tab === 'production' ? 'Container Booking' : tab === 'balance' || waitingForSales || docsDone || invoiceWithSales ? 'View' : 'Open',
                primary: tab !== 'balance' && tab !== 'production' && !waitingForSales && !docsDone && !invoiceWithSales,
              }}
            />
          );
        })}
        <ListPagination page={tabPaged.page} pageSize={tabPaged.pageSize} total={tabPaged.total} onChange={tabPaged.setPage} noun="orders" />
      </Stack>
    </Box>
  );
}
