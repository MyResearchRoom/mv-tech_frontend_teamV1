import SalesOrderDetails from '../salesOrder/SalesOrderDetails';

export default function ClientSalesOrdersTab({ client = {}, salesOrders = [] }) {
  const order = salesOrders.find((item) => item.status !== 'CANCELLED') || salesOrders[0];

  if (!order) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
        <p className="text-sm font-semibold text-slate-700">No sales order available</p>
        <p className="mt-1 text-xs text-slate-500">Sales order details will appear here once an order is recorded.</p>
      </div>
    );
  }

  return <SalesOrderDetails client={client} order={order} />;
}
