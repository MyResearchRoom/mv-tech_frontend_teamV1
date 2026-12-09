// Builds one sales order document, used by both the Sales Orders tab view and the PDF,
// so the screen and the printed copy always show the same figures.
// A sales order is created from the client's approved quotation and its purchase order.
import { amountInWords, buildPurchaseOrderTotals } from '@/components/feature/prospects/ProspectPurchaseOrder/purchaseOrderData';
import { getMockApprovedQuotation } from '@/data/clientsData';

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const joinParts = (parts) => parts.filter((part) => part !== undefined && part !== null && String(part).trim() !== '').join(', ');

// Standard sales-order conditions (in addition to the approved quotation's terms).
export const SALES_ORDER_CONDITIONS = [
  'This sales order is issued against the customer’s purchase order and our approved quotation referenced above. Prices are firm for the scope of this order.',
  'Materials shall be supplied of the make and model listed in this order. Any change requires written approval from the customer.',
  'Delivery and execution periods start from the date of advance payment and site readiness, whichever is later.',
  'Tax invoices shall be raised as per the payment milestones below. GST shall be charged at the rates applicable on the date of invoice.',
  'Payment shall be made within 30 days of the invoice date. Delayed payments may attract interest at 18% per annum.',
  'Goods once delivered and accepted at site are the customer’s responsibility for safe custody until handover.',
  'Any work outside this order shall be carried out only against a separate written order.',
  'Subject to Pune jurisdiction.',
];

export const salesOrderFileName = (doc) =>
  `${String(doc.soNumber || 'Sales-Order').replace(/[^\w-]+/g, '-')}_${String(doc.customer?.name || 'Customer')
    .replace(/[^\w]+/g, '-')
    .slice(0, 40)}.pdf`;

/**
 * @param {object} p
 * @param {object} p.client   client record (clientsData)
 * @param {object} p.order    sales order row (soNumber, soDate, poNumber, poDate, status …)
 * @param {object} p.company  our company block: { name, tagline, address, gstin, state, email, phone, logoUrl }
 */
export function buildSalesOrderDoc({ client = {}, order = {}, company = {} }) {
  const quotation = getMockApprovedQuotation(client) || {};
  const source = client.source || {};
  const delivery = quotation.delivery || {};

  const totals = buildPurchaseOrderTotals(quotation.boqItems || [], quotation.additionalCharges || [], company.state, client.state);

  const paymentTerms = (quotation.paymentTerms || []).map((term) => ({
    ...term,
    amount: term.amount ?? round2((totals.grandTotal * (Number(term.percent) || 0)) / 100),
  }));

  // Quantity per unit, e.g. { Nos: 27, Mtr: 4500 }.
  const qtyByUnit = totals.lines.reduce((acc, line) => ({ ...acc, [line.unit]: (acc[line.unit] || 0) + (Number(line.qty) || 0) }), {});

  return {
    soNumber: order.soNumber,
    soDate: order.soDate,
    status: order.status,
    towerName: order.towerName || quotation.towerName,
    title: quotation.title,

    company,
    customer: {
      name: client.name,
      code: client.clientCode,
      contactPerson: client.contactPerson,
      designation: client.designation,
      phone: client.mobile,
      email: client.email,
      gstin: client.gstin,
      pan: client.pan,
      state: client.state,
      billingAddress: joinParts([client.registeredAddress, client.city, client.state, client.pinCode]),
    },
    shipTo: {
      name: source.projectName,
      address: delivery.deliveryLocation || joinParts([source.projectName, source.projectLocation]),
      contact: joinParts([client.contactPerson, client.mobile]),
    },
    placeOfSupply: client.state,

    references: {
      poNumber: order.poNumber,
      poDate: order.poDate,
      quotationCode: source.quotationCode || `${quotation.quotationCode || ''}`,
      quotationDate: quotation.quotationDate,
      quotationApprovedOn: source.quotationApprovedOn,
      boqRef: quotation.boqRef || source.boqRef,
      estimationRef: source.estimationRef,
      prospectCode: source.prospectCode,
    },

    lines: totals.lines,
    chargeRows: totals.chargeRows,
    qtyByUnit,
    totals,
    amountInWords: amountInWords(totals.grandTotal),

    paymentTerms,
    paymentPercent: round2(paymentTerms.reduce((sum, term) => sum + (Number(term.percent) || 0), 0)),
    delivery,
    scopeInclusions: quotation.scopeInclusions || [],
    scopeExclusions: quotation.scopeExclusions || [],
    conditions: [...SALES_ORDER_CONDITIONS, ...(quotation.termsAndConditions || [])],
  };
}
