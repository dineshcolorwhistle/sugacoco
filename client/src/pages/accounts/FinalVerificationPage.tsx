import { Box, Card, Skeleton, Stack, Typography } from '@mui/material';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import { useFinalQueue, type FinalRow } from '../../api/stages';
import { formatDateTime, formatMoney } from '../../lib/format';
import PageHeader from '../../components/PageHeader';
import ListPagination from '../../components/ListPagination';
import { usePaged } from '../../lib/usePaged';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import StageOrderCard from '../../components/StageOrderCard';

/**
 * Accounts, after the BL is released. Two jobs, each its own menu item:
 *  - "courier": confirm the courier of documents (once Documentation has couriered them);
 *  - "completion": complete the order after the buyer has collected the shipment.
 */
export default function FinalVerificationPage({ view }: { view: 'courier' | 'completion' }) {
  const { data, isPending, error, refetch } = useFinalQueue();
  return (
    <Box>
      {view === 'courier' ? (
        <PageHeader overline="Accounts" title="Courier to Confirm" subtitle="Documentation has couriered the documents to the buyer. Open the order and confirm the courier." />
      ) : (
        <PageHeader overline="Accounts" title="Completion" subtitle="The buyer has collected the shipment and every step is confirmed. Complete the order to close it." />
      )}
      {error && <ErrorState error={error} onRetry={() => refetch()} />}
      {isPending && <Skeleton variant="rounded" height={110} />}
      {data && view === 'courier' && (
        <Section title="Courier to confirm" rows={data.courier} action="Confirm courier" empty="No courier waiting for confirmation" emptyText="An order appears here when Documentation marks its documents as couriered." />
      )}
      {data && view === 'completion' && (
        <Section title="Ready for completion" rows={data.orders} action="Complete order" empty="No orders ready for completion" emptyText="An order appears here when the courier is confirmed and Sales has confirmed that the buyer collected the shipment." />
      )}
    </Box>
  );
}

function Section(props: { title: string; rows: FinalRow[]; action: string; empty: string; emptyText: string }) {
  const paged = usePaged(props.rows);
  return (
    <Box sx={{ mb: 4 }}>
      <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
        {props.title} ({props.rows.length})
      </Typography>
      <ListPagination page={paged.page} pageSize={paged.pageSize} total={paged.total} onChange={paged.setPage} noun="orders" placement="top" />
      <Stack spacing={1.5}>
        {!props.rows.length && (
          <Card>
            <EmptyState icon={<TaskAltOutlined />} title={props.empty} text={props.emptyText} />
          </Card>
        )}
        {paged.pageItems.map((o) => {
          const outstanding = Number(o.totalValue) - Number(o.received);
          return (
            <StageOrderCard
              key={o.id}
              row={o}
              meta={[
                { label: 'Order total', value: formatMoney(o.totalValue, o.currency) },
                { label: 'Received', value: formatMoney(o.received, o.currency) },
                { label: 'Difference', value: formatMoney(outstanding, o.currency), tone: Math.abs(outstanding) >= 0.005 ? 'warning' : 'success' },
                { label: 'Waiting since', value: formatDateTime(o.statusChangedAt) },
              ]}
              action={{ label: props.action, primary: true }}
            />
          );
        })}
        <ListPagination page={paged.page} pageSize={paged.pageSize} total={paged.total} onChange={paged.setPage} noun="orders" />
      </Stack>
    </Box>
  );
}
