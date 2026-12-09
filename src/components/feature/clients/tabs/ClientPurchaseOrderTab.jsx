import ProspectPurchaseOrderTab from '@/components/feature/prospects/ProspectPurchaseOrder/ProspectPurchaseOrderTab';
import { MOCK_PURCHASE_ORDER } from '@/components/feature/prospects/ProspectPurchaseOrder/purchaseOrderData';
import { clientAsBuyer, getMockApprovedQuotation } from '@/data/clientsData';

// The client's purchase order against the approved quotation: the same PO document as the prospect's tab.
export default function ClientPurchaseOrderTab({ client = {} }) {
  const quotation = getMockApprovedQuotation(client);
  const po = client.purchaseOrder;

  if (!quotation || !po) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
        No purchase order has been received from this client yet.
      </p>
    );
  }

  const source = client.source || {};
  const purchaseOrder = {
    ...MOCK_PURCHASE_ORDER,
    id: `${client.id}-po`,
    poNumber: po.poNumber,
    poDate: po.poDate,
    receivedOn: po.poDate,
    projectName: source.projectName || MOCK_PURCHASE_ORDER.projectName,
    siteAddress: quotation.delivery?.deliveryLocation || source.projectLocation || MOCK_PURCHASE_ORDER.siteAddress,
    quotation,
  };

  return <ProspectPurchaseOrderTab prospect={clientAsBuyer(client)} purchaseOrder={purchaseOrder} />;
}
