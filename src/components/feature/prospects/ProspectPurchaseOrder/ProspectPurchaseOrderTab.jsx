import { useMemo } from 'react';
import { BadgeCheck, CalendarDays, FileText, Truck } from 'lucide-react';

import PurchaseOrderDocument from './PurchaseOrderDocument';
import {
  MOCK_BUYER,
  MOCK_PURCHASE_ORDER,
  MOCK_VENDOR,
  buildPurchaseOrderTotals,
  formatDate,
  money,
  quotationCode,
} from './purchaseOrderData';

// Client PO lifecycle (for when the API exists).
const PO_STATUS = {
  RECEIVED: { label: 'Received', className: 'border-blue-200 bg-blue-50 text-blue-700' },
  ACKNOWLEDGED: { label: 'Acknowledged', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  AMENDED: { label: 'Amended', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  CANCELLED: { label: 'Cancelled', className: 'border-rose-200 bg-rose-50 text-rose-700' },
};

// The client (buyer) from the prospect's details; the dummy buyer fills anything missing.
const buyerFromProspect = (prospect) => {
  if (!prospect) return MOCK_BUYER;
  const pick = (value, fallback) => (value === undefined || value === null || String(value).trim() === '' ? fallback : value);
  return {
    name: pick(prospect.prospectName, MOCK_BUYER.name),
    address: pick(prospect.registeredAddress, MOCK_BUYER.address),
    city: pick(prospect.city, MOCK_BUYER.city),
    state: pick(prospect.state, MOCK_BUYER.state),
    pinCode: pick(prospect.pinCode, MOCK_BUYER.pinCode),
    gstin: pick(prospect.gstin, MOCK_BUYER.gstin),
    pan: pick(prospect.pan, MOCK_BUYER.pan),
    contactPerson: pick(prospect.contactPersonName, MOCK_BUYER.contactPerson),
    designation: pick(prospect.designation, MOCK_BUYER.designation),
    email: pick(prospect.email, MOCK_BUYER.email),
    phone: pick(prospect.mobileNumber, MOCK_BUYER.phone),
  };
};

function SummaryItem({ icon: Icon, label, children }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
        <Icon size={15} />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="truncate text-xs font-semibold text-slate-800">{children}</p>
      </div>
    </div>
  );
}

// Purchase Order tab: the client's PO, created from the accepted quotation.
// Dummy data for now: replace purchaseOrder with the API response once it exists.
export default function ProspectPurchaseOrderTab({ prospect, purchaseOrder = MOCK_PURCHASE_ORDER }) {
  const buyer = useMemo(() => buyerFromProspect(prospect), [prospect]);
  const vendor = MOCK_VENDOR;
  const quotation = purchaseOrder.quotation || {};

  const totals = useMemo(
    () => buildPurchaseOrderTotals(quotation.boqItems || [], quotation.additionalCharges || [], vendor.state, buyer.state),
    [quotation.boqItems, quotation.additionalCharges, vendor.state, buyer.state]
  );

  const status = PO_STATUS[purchaseOrder.status] || { label: purchaseOrder.status, className: 'border-slate-200 bg-slate-100 text-slate-600' };

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">Purchase Order {purchaseOrder.poNumber}</h2>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${status.className}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {status.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Issued by {buyer.name} against our accepted quotation {quotationCode(quotation)}
            </p>
          </div>
          <div className="w-full text-left sm:w-auto sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Order value</p>
            <p className="text-lg font-bold text-slate-900">{money(totals.grandTotal)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryItem icon={CalendarDays} label="PO date">
            {formatDate(purchaseOrder.poDate)}
          </SummaryItem>
          <SummaryItem icon={FileText} label="Quotation ref.">
            {quotationCode(quotation)} · {quotation.boqRef || '—'}
          </SummaryItem>
          <SummaryItem icon={BadgeCheck} label="Tower">
            {quotation.towerName || '—'}
          </SummaryItem>
          <SummaryItem icon={Truck} label="Delivery period">
            {quotation.delivery?.deliveryPeriod || '—'}
          </SummaryItem>
        </div>
      </div>

      {/* Standard purchase order */}
      <PurchaseOrderDocument purchaseOrder={purchaseOrder} buyer={buyer} vendor={vendor} totals={totals} />
    </div>
  );
}
