// Purchase Order (client → us) built from the accepted quotation.
// Dummy data for now: replace with ProspectPurchaseOrderService.getByProspect(prospectId) once the API exists.
import { MOCK_QUOTATION_DETAILS } from '@/data/clientsData';

/* ------------------------------------------------------------------ */
/* Dummy data                                                          */
/* ------------------------------------------------------------------ */

// Our company: the vendor / supplier the client's PO is addressed to.
export const MOCK_VENDOR = {
  name: 'MV Tech Products Pvt. Ltd.',
  address: 'Office No. 12, Shivam Business Park, Wakad',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411057',
  gstin: '27AABCM1234F1Z5',
  pan: 'AABCM1234F',
  contactPerson: 'Sales Department',
  email: 'sales@mvtechproducts.in',
  phone: '+91 98220 00000',
};

// The client (buyer) who issues the PO. Prospect details override these when available.
export const MOCK_BUYER = {
  name: 'Vertex Realty Developers Pvt. Ltd.',
  address: 'Vertex House, Survey No. 45, Baner Road',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411045',
  gstin: '27AAFCV5678K1Z2',
  pan: 'AAFCV5678K',
  contactPerson: 'Rahul Deshmukh',
  designation: 'Purchase Manager',
  email: 'purchase@vertexrealty.in',
  phone: '+91 98500 11111',
};

export const MOCK_PURCHASE_ORDER = {
  id: 'po1',
  poNumber: 'VRD/PO/2026-27/0148',
  poDate: '2026-12-04',
  status: 'RECEIVED',
  receivedOn: '2026-12-04',
  projectName: 'Vertex Business Hub',
  siteAddress: 'Vertex Business Hub, Baner, Pune - 411045',
  // The accepted quotation this PO confirms (same data as the Quotation details page).
  quotation: MOCK_QUOTATION_DETAILS,
  // Client-side approvals shown in the signature block.
  preparedBy: { name: 'Rahul Deshmukh', designation: 'Purchase Manager' },
  approvedBy: { name: 'Anil Kulkarni', designation: 'Director - Projects' },
  // Standard purchase-order conditions (in addition to the accepted quotation's terms).
  generalConditions: [
    'Prices mentioned in this Purchase Order are firm and fixed till completion of the work. No escalation of any kind shall be payable.',
  ],
};

/* ------------------------------------------------------------------ */
/* Calculations — same formulas as the Quotation details page          */
/* GST is on the material amount; labour & installation carry no GST.  */
/* ------------------------------------------------------------------ */

export const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export const money = (value) =>
  '₹' + Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

export const quotationCode = (quotation) =>
  `${quotation.quotationCode}/R${String(quotation.revision ?? 0).padStart(2, '0')}`;

const lineFigures = (item) => {
  const amount = round2(item.qty * item.rate);
  const gst = round2((amount * (item.gstPct || 0)) / 100);
  const labour = round2(item.qty * (item.labourRate || 0));
  return { amount, gst, labour, final: round2(amount + gst + labour) };
};

const normaliseState = (value) => String(value || '').trim().toLowerCase();

// Same state → CGST + SGST (half each); different states → IGST.
export const buildPurchaseOrderTotals = (items = [], charges = [], vendorState, buyerState) => {
  const sum = (rows, key) => round2(rows.reduce((total, row) => total + (Number(row[key]) || 0), 0));

  const lines = items.map((item) => ({ ...item, ...lineFigures(item) }));
  const chargeRows = charges.map((charge) => {
    const gst = round2((charge.amount * (charge.gstPct || 0)) / 100);
    return { ...charge, gst, final: round2(charge.amount + gst) };
  });

  const materials = {
    amount: sum(lines, 'amount'),
    gst: sum(lines, 'gst'),
    labour: sum(lines, 'labour'),
    final: sum(lines, 'final'),
  };
  const extra = { amount: sum(chargeRows, 'amount'), gst: sum(chargeRows, 'gst'), final: sum(chargeRows, 'final') };

  const totalGst = round2(materials.gst + extra.gst);
  const intraState = normaliseState(vendorState) && normaliseState(vendorState) === normaliseState(buyerState);
  const cgst = intraState ? round2(totalGst / 2) : 0;

  return {
    lines,
    chargeRows,
    materials,
    extra,
    taxableValue: round2(materials.amount + extra.amount),
    beforeGst: round2(materials.amount + materials.labour + extra.amount),
    totalGst,
    intraState: Boolean(intraState),
    cgst,
    sgst: intraState ? round2(totalGst - cgst) : 0,
    igst: intraState ? 0 : totalGst,
    grandTotal: round2(materials.final + extra.final),
  };
};

/* ------------------------------------------------------------------ */
/* Amount in words (Indian numbering: thousand, lakh, crore)           */
/* ------------------------------------------------------------------ */

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const twoDigits = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);

const threeDigits = (n) => {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  return [hundred ? `${ONES[hundred]} Hundred` : '', rest ? twoDigits(rest) : ''].filter(Boolean).join(' ');
};

const integerToWords = (value) => {
  let n = Math.floor(value);
  if (n === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${integerToWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  return parts.join(' ');
};

export const amountInWords = (value) => {
  const total = round2(value);
  const rupees = Math.floor(total);
  const paise = Math.round((total - rupees) * 100);
  return `Rupees ${integerToWords(rupees)}${paise ? ` and ${twoDigits(paise)} Paise` : ''} Only`;
};
