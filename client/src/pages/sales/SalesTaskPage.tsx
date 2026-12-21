import { Box, Card } from '@mui/material';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import { useOrders, type OrderListParams } from '../../api/orders';
import { useUrlPage } from '../../lib/useUrlState';
import { usePageSize } from '../../lib/pageSize';
import PageHeader from '../../components/PageHeader';
import ListPagination from '../../components/ListPagination';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import OrdersTable from '../orders/OrdersTable';

type Props = {
  title: string;
  subtitle: string;
  /** Which of the sales associate's own orders belong on this screen. */
  filter: Pick<OrderListParams, 'approval' | 'invoiceDue' | 'deliveryDue'>;
  emptyTitle: string;
  emptyText: string;
};

/**
 * One job of the sales associate as its own screen (menu item): the orders waiting for that job and nothing else.
 * The line under each status says what to do; opening the order shows the step itself.
 */
export default function SalesTaskPage({ title, subtitle, filter, emptyTitle, emptyText }: Props) {
  const [page, setPage] = useUrlPage();
  const [pageSize] = usePageSize();
  const { data, isPending, error, refetch } = useOrders({ ...filter, mine: true, page, pageSize });
  return (
    <Box>
      <PageHeader overline="Sales" title={title} subtitle={subtitle} />
      <ListPagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={setPage} noun="orders" placement="top" />
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : !isPending && data?.orders.length === 0 ? (
        <Card>
          <EmptyState icon={<TaskAltOutlined />} title={emptyTitle} text={emptyText} />
        </Card>
      ) : (
        <OrdersTable orders={data?.orders ?? []} loading={isPending} />
      )}
      <ListPagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={setPage} noun="orders" />
    </Box>
  );
}
