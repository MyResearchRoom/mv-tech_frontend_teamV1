import { useMemo, useState } from 'react';
import { Document, Page, View, Text, Image, StyleSheet, Font, PDFViewer, pdf } from '@react-pdf/renderer';
import { FileDown, Loader2, Printer, Send, X } from 'lucide-react';

// Company block shared with the BOQ document. Adjust the path if your utils folder is elsewhere.
import { BOQ_COMPANY } from '../../../utils/boqDocUtils';

/* ======================================================================
   Fonts. Same Inter files as BOQInvoice (public/fonts) so ₹ prints.
   ====================================================================== */
Font.register({
  family: 'Inter',
  fonts: [
    { src: '/fonts/Inter-Regular.ttf', fontWeight: 400 },
    { src: '/fonts/Inter-SemiBold.ttf', fontWeight: 600 },
    { src: '/fonts/Inter-Bold.ttf', fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

const C = {
  navy: '#1E3A5F',
  ink: '#0F172A',
  text: '#1E293B',
  muted: '#64748B',
  border: '#E2E8F0',
  soft: '#F8FAFC',
  highlight: '#EAF2FF',
  blue: '#2563EB',
};

/* ======================================================================
   Data: turn a saved quotation (same shape as ProspectQuotationDetails)
   into everything the document prints. Totals match the details page.
   ====================================================================== */
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v) => `₹${inr.format(round2(v))}`;
// Plain amount for table cells (the column header says INR).
const amt = (v) => inr.format(round2(v));
const pct = (v) => `${Number.isInteger(Number(v)) ? Number(v) : round2(v)}%`;
const qtyText = (v) => (Number.isInteger(Number(v)) ? String(Number(v)) : round2(v).toFixed(2));

// Amount in words, Indian system (lakh / crore).
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`);
const belowThousand = (n) =>
  [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', n % 100 ? belowHundred(n % 100) : ''].filter(Boolean).join(' ');
const integerWords = (value) => {
  if (value === 0) return 'Zero';
  let n = value;
  const parts = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  if (crore) parts.push(`${integerWords(crore)} Crore`);
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return parts.join(' ');
};
const amountInWords = (amount) => {
  const paiseTotal = Math.round(Math.abs(Number(amount) || 0) * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  return `${integerWords(rupees)} Rupees${paise ? ` and ${belowHundred(paise)} Paise` : ''} Only.`;
};
const dateText = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

// Milestone amounts of the grand total; the last one takes the rounding difference
// (as the backend does) so they add up to the grand total.
const paymentRows = (terms, grandTotal) => {
  let allocated = 0;
  const totalPercent = terms.reduce((sum, t) => sum + (Number(t.percent) || 0), 0);
  return terms.map((t, index) => {
    const last = index === terms.length - 1 && Math.abs(totalPercent - 100) < 0.001;
    const amount = last ? round2(grandTotal - allocated) : round2((grandTotal * (Number(t.percent) || 0)) / 100);
    allocated = round2(allocated + amount);
    return { milestone: t.milestone, percent: t.percent, amount };
  });
};

export function buildQuotationDocData({ quotation, prospect = {}, company = BOQ_COMPANY }) {
  const items = quotation.boqItems || [];
  const charges = quotation.additionalCharges || [];

  const materials = items.reduce(
    (acc, it) => {
      const amount = round2(it.qty * it.rate);
      const labour = round2(it.qty * (it.labourRate || 0));
      acc.amount += amount;
      acc.gst += round2((amount * (it.gstPct || 0)) / 100);
      acc.labour += labour;
      acc.labourGst += round2((labour * (it.labourGstPct || 0)) / 100);
      return acc;
    },
    { amount: 0, gst: 0, labour: 0, labourGst: 0 }
  );
  const extra = charges.reduce(
    (acc, c) => {
      acc.amount += Number(c.amount) || 0;
      acc.gst += round2(((Number(c.amount) || 0) * (c.gstPct || 0)) / 100);
      return acc;
    },
    { amount: 0, gst: 0 }
  );

  // Same as the backend (quotationController snapshotFromLines) and the details page:
  // grand total = equipment + GST + labour + labour GST + charges + their GST, less the discount.
  // The discount comes off the total after GST, so GST is not reduced by it.
  const subtotal = round2(materials.amount + materials.labour + extra.amount);
  const gst = round2(materials.gst + materials.labourGst + extra.gst);
  const beforeDiscount = round2(subtotal + gst);
  const discount = round2(quotation.discount || 0);
  const grandTotal = round2(beforeDiscount - discount);

  // One GST rate shown as "GST (18%)"; mixed rates show as plain "GST".
  const rates = new Set(
    [
      ...items.map((i) => i.gstPct),
      ...items.filter((i) => i.labourRate).map((i) => i.labourGstPct),
      ...charges.filter((c) => c.amount).map((c) => c.gstPct),
    ].filter((r) => r)
  );
  const gstLabel = rates.size === 1 ? `GST (${[...rates][0]}%)` : 'GST';

  // Item-wise rows: material supply, then its installation (with its own GST) below it.
  const itemRows = items.map((it, index) => {
    const qty = Number(it.qty) || 0;
    const amount = round2(qty * (Number(it.rate) || 0));
    const gstAmt = round2((amount * (it.gstPct || 0)) / 100);
    const labour = round2(qty * (Number(it.labourRate) || 0));
    const labourGstPct = Number(it.labourGstPct) || 0;
    const labourGst = round2((labour * labourGstPct) / 100);
    return {
      no: index + 1,
      material: it.material || it.name || `Item ${index + 1}`,
      detail: [it.brand && it.brand !== '—' ? it.brand : '', it.model].filter(Boolean).join(' / '),
      hsn: it.hsn && it.hsn !== '—' ? it.hsn : '—',
      qty,
      unit: it.unit || 'Nos',
      rate: Number(it.rate) || 0,
      amount,
      gstPct: Number(it.gstPct) || 0,
      gst: gstAmt,
      materialTotal: round2(amount + gstAmt),
      labourRate: Number(it.labourRate) || 0,
      labour,
      labourGstPct,
      labourGst,
      labourTotal: round2(labour + labourGst),
      total: round2(amount + gstAmt + labour + labourGst),
    };
  });
  const chargeRows = charges.map((c, index) => {
    const amount = round2(c.amount);
    const gstAmt = round2((amount * (c.gstPct || 0)) / 100);
    return {
      no: itemRows.length + index + 1,
      name: c.name || 'Additional charge',
      amount,
      gstPct: Number(c.gstPct) || 0,
      gst: gstAmt,
      total: round2(amount + gstAmt),
    };
  });
  const sumOf = (rows, key) => round2(rows.reduce((total, row) => total + (row[key] || 0), 0));
  const itemTotals = {
    amount: sumOf(itemRows, 'amount'),
    gst: sumOf(itemRows, 'gst'),
    labour: sumOf(itemRows, 'labour'),
    labourGst: sumOf(itemRows, 'labourGst'),
    total: sumOf(itemRows, 'total'),
  };
  const chargeTotals = { amount: sumOf(chargeRows, 'amount'), gst: sumOf(chargeRows, 'gst'), total: sumOf(chargeRows, 'total') };

  // Totals of the line table (taxable, GST, total), before any discount.
  const tableTotals = {
    taxable: round2(itemTotals.amount + itemTotals.labour + chargeTotals.amount),
    gst: round2(itemTotals.gst + itemTotals.labourGst + chargeTotals.gst),
    total: round2(itemTotals.total + chargeTotals.total),
  };

  // Commercial & tax summary: one row per category.
  const summaryRows = [
    { label: 'Material supply', taxable: itemTotals.amount, gst: itemTotals.gst },
    ...(itemTotals.labour ? [{ label: 'Labour & installation', taxable: itemTotals.labour, gst: itemTotals.labourGst }] : []),
    // all additional charges in one row (they are listed one by one in the line table)
    ...(chargeRows.length ? [{ label: 'Additional charges', taxable: chargeTotals.amount, gst: chargeTotals.gst }] : []),
  ].map((row) => ({ ...row, total: round2(row.taxable + row.gst) }));

  // GST breakup by rate, split equally into CGST + SGST (intra-state assumed).
  const byRate = new Map();
  const addRate = (rate, taxable, gstAmt) => {
    if (!taxable && !gstAmt) return;
    const entry = byRate.get(rate) || { rate, taxable: 0, gst: 0 };
    entry.taxable = round2(entry.taxable + taxable);
    entry.gst = round2(entry.gst + gstAmt);
    byRate.set(rate, entry);
  };
  itemRows.forEach((row) => {
    addRate(row.gstPct, row.amount, row.gst);
    addRate(row.labourGstPct, row.labour, row.labourGst);
  });
  chargeRows.forEach((row) => addRate(row.gstPct, row.amount, row.gst));
  const gstBreakup = [...byRate.values()]
    .sort((a, b) => a.rate - b.rate)
    .map((row) => {
      const cgst = round2(row.gst / 2);
      return { ...row, cgst, sgst: round2(row.gst - cgst) };
    });
  const gstBreakupTotals = {
    taxable: sumOf(gstBreakup, 'taxable'),
    cgst: sumOf(gstBreakup, 'cgst'),
    sgst: sumOf(gstBreakup, 'sgst'),
    gst: sumOf(gstBreakup, 'gst'),
  };

  const lines = [
    { label: 'Fire Safety Equipment', note: `${items.length} item${items.length === 1 ? '' : 's'} as per ${quotation.boqRef || 'BOQ'}`, amount: materials.amount },
    { label: 'Installation & Labour', note: 'Installation, testing & commissioning', amount: materials.labour },
    ...(charges.length ? [{ label: 'Additional Charges', note: charges.map((c) => c.name).join(', '), amount: extra.amount }] : []),
  ];

  const d = quotation.delivery || {};
  const conditions = [
    d.warrantyMonths ? `Warranty: ${d.warrantyMonths} months from the ${String(d.warrantyStartsFrom || 'date of handover').toLowerCase()}.` : null,
    d.defectLiabilityMonths ? `Defect liability period: ${d.defectLiabilityMonths} months.` : null,
    d.deliveryPeriod ? `Delivery: ${d.deliveryPeriod} from the purchase order${d.deliveryLocation ? `, at ${d.deliveryLocation}` : ''}.` : null,
    d.mobilisationPeriod ? `Mobilisation: ${d.mobilisationPeriod} after site handover.` : null,
    d.executionPeriod ? `Execution: ${d.executionPeriod}, subject to site readiness.` : null,
    `Validity: this offer is valid until ${dateText(quotation.validUntil)}.`,
  ].filter(Boolean);

  const code = `${quotation.quotationCode || ''}${quotation.revision != null ? `/R${String(quotation.revision).padStart(2, '0')}` : ''}`;

  return {
    company,
    code,
    towerName: quotation.towerName,
    status: quotation.status,
    title: quotation.title || 'Supply & Installation of Fire Safety Systems',
    client: {
      name: prospect.clientName || prospect.legalEntity?.name || prospect.name || 'Client',
      project: prospect.projectName || prospect.name,
      lines: prospect.legalEntity?.addressLines || (prospect.location ? [prospect.location] : []),
      gstin: prospect.legalEntity?.gstin,
    },
    reference: [
      ['Quotation no.', code],
      ['Date', dateText(quotation.quotationDate || quotation.createdAt)],
      ['Tower', quotation.towerName],
      ['BOQ', quotation.boqRef],
      ['Valid until', dateText(quotation.validUntil)],
    ].filter(([, v]) => v),
    lines,
    itemRows,
    itemTotals,
    chargeRows,
    chargeTotals,
    tableTotals,
    summaryRows,
    gstBreakup,
    gstBreakupTotals,
    totals: { subtotal, gst, gstLabel, beforeDiscount, discount, grandTotal, words: amountInWords(grandTotal) },
    paymentTerms: paymentRows(quotation.paymentTerms || [], grandTotal),
    conditions,
    inclusions: quotation.scopeInclusions || [],
    exclusions: quotation.scopeExclusions || [],
    terms: quotation.termsAndConditions || [],
  };
}

export const quotationFileName = (doc, ext = 'pdf') =>
  `Quotation_${(doc.code || 'draft').replace(/[^\w-]+/g, '_')}_${(doc.client.name || '').replace(/[^\w-]+/g, '_')}.${ext}`;

/* ======================================================================
   PDF styles (A4 portrait)
   ====================================================================== */
const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 48, paddingHorizontal: 34, fontFamily: 'Inter', fontSize: 8.5, color: C.text },

  header: { flexDirection: 'row', alignItems: 'center' },
  logo: { width: 36, height: 36, marginRight: 10 },
  companyName: { fontSize: 15, fontWeight: 600, color: C.ink, letterSpacing: 0.4 },
  tagline: { fontSize: 7.5, color: C.muted, marginTop: 2 },
  contact: { fontSize: 6.8, color: C.muted, marginTop: 2 },
  rule: { height: 2.5, backgroundColor: C.navy, marginTop: 12 },
  docTitle: { fontSize: 18, fontWeight: 700, color: C.ink, textAlign: 'center', marginTop: 14, letterSpacing: 1 },

  parties: { flexDirection: 'row', marginTop: 14, paddingBottom: 12, borderBottomWidth: 0.75, borderBottomColor: C.border },
  party: { flex: 1 },
  kicker: { fontSize: 8, color: C.muted, letterSpacing: 0.6, marginBottom: 4 },
  clientName: { fontSize: 11.5, fontWeight: 700, color: C.ink, marginBottom: 3 },
  small: { fontSize: 8, color: C.text, lineHeight: 1.45 },
  refRow: { flexDirection: 'row', fontSize: 8, lineHeight: 1.5 },
  refKey: { width: 70, color: C.muted },
  refVal: { flex: 1, color: C.text, fontWeight: 600 },

  subject: { fontSize: 10, fontWeight: 700, color: C.ink, marginTop: 14 },
  intro: { fontSize: 8.2, color: C.text, marginTop: 6, lineHeight: 1.5 },

  thRow: { flexDirection: 'row', backgroundColor: C.navy, marginTop: 12, paddingVertical: 7, paddingHorizontal: 8 },
  th: { color: '#FFFFFF', fontSize: 8.5, fontWeight: 700 },
  tr: { flexDirection: 'row', paddingVertical: 9, paddingHorizontal: 8, borderBottomWidth: 0.75, borderBottomColor: C.border },
  descCol: { flex: 1 },
  amountCol: { width: 120, textAlign: 'right' },
  lineLabel: { fontSize: 8.6, color: C.ink },
  lineNote: { fontSize: 6.8, color: C.muted, marginTop: 2 },

  // Item-wise tables (materials, additional charges)
  tableTitle: { fontSize: 10, fontWeight: 700, color: C.ink, marginTop: 16 },
  tableSub: { fontSize: 7, color: C.muted, marginTop: 2 },
  itHead: { flexDirection: 'row', backgroundColor: C.navy, marginTop: 6, paddingVertical: 5, paddingHorizontal: 4 },
  itTh: { color: '#FFFFFF', fontSize: 6.8, fontWeight: 700 },
  itRow: { flexDirection: 'row', paddingVertical: 4.5, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: C.border },
  itRowAlt: { backgroundColor: C.soft },
  itTotal: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 4, backgroundColor: C.highlight },
  itTd: { fontSize: 7, color: C.text },
  itTdBold: { fontSize: 7, color: C.ink, fontWeight: 700 },
  itSub: { fontSize: 6, color: C.muted, marginTop: 1.5 },
  cNo: { width: 16 },
  cDesc: { flex: 1, paddingRight: 4 },
  cQty: { width: 42, textAlign: 'right' },
  cRate: { width: 54, textAlign: 'right' },
  cAmt: { width: 58, textAlign: 'right' },
  cGst: { width: 56, textAlign: 'right' },
  cLab: { width: 60, textAlign: 'right' },
  cTot: { width: 62, textAlign: 'right' },

  // Line table (material row + installation row per item) and summary tables
  gHead: { flexDirection: 'row', backgroundColor: C.navy, marginTop: 10 },
  gTh: { color: '#FFFFFF', fontSize: 7, fontWeight: 700, paddingVertical: 6, paddingHorizontal: 5 },
  gRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: C.border },
  gGroup: { flexDirection: 'row', backgroundColor: C.highlight, borderBottomWidth: 0.5, borderBottomColor: C.border },
  gTotal: { flexDirection: 'row', backgroundColor: C.highlight },
  gTd: { fontSize: 7, color: C.text, paddingVertical: 5, paddingHorizontal: 5 },
  gTdBold: { fontSize: 7, color: C.ink, fontWeight: 700, paddingVertical: 5, paddingHorizontal: 5 },
  gGroupText: { fontSize: 7.2, color: C.ink, fontWeight: 700, paddingVertical: 5, paddingHorizontal: 5 },
  gGroupSub: { fontSize: 6.8, color: C.muted, fontWeight: 400 },
  gCell: { borderRightWidth: 0.5, borderRightColor: C.border },
  right: { textAlign: 'right' },
  lDesc: { flex: 1 },
  lHsn: { width: 46 },
  lQty: { width: 44, textAlign: 'right' },
  lRate: { width: 56, textAlign: 'right' },
  lTax: { width: 64, textAlign: 'right' },
  lPct: { width: 34, textAlign: 'right' },
  lGst: { width: 56, textAlign: 'right' },
  lTot: { width: 64, textAlign: 'right' },
  grandLine: { fontSize: 10, fontWeight: 700, color: C.ink, marginTop: 10 },
  wordsLine: { fontSize: 7, color: C.muted, marginTop: 2 },
  pageTitle: { fontSize: 18, fontWeight: 700, color: C.ink },
  pageSub: { fontSize: 8, color: C.muted, marginTop: 2 },
  blockTitle: { fontSize: 9, fontWeight: 700, color: C.ink, marginTop: 12 },
  sCat: { flex: 1 },
  sNum: { width: 92, textAlign: 'right' },
  bRate: { flex: 1 },
  bNum: { width: 84, textAlign: 'right' },
  pName: { flex: 1 },
  pPct: { width: 70, textAlign: 'right' },
  pAmt: { width: 110, textAlign: 'right' },

  totals: { marginTop: 6 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 8 },
  totalKey: { fontSize: 8.2, color: C.text },
  totalVal: { fontSize: 8.2, color: C.text },
  grand: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.highlight, paddingVertical: 9, paddingHorizontal: 10, marginTop: 6 },
  grandKey: { fontSize: 11, fontWeight: 700, color: C.ink },
  grandVal: { fontSize: 13, fontWeight: 700, color: C.navy },
  words: { fontSize: 7, color: C.muted, marginTop: 4, paddingHorizontal: 8 },

  sectionTitle: { fontSize: 10, fontWeight: 700, color: C.ink, marginBottom: 6 },
  section: { marginTop: 16, paddingTop: 12, borderTopWidth: 0.75, borderTopColor: C.border },
  payRow: { flexDirection: 'row', paddingVertical: 3.5 },
  payName: { flex: 1, fontSize: 8.2 },
  payPct: { width: 50, textAlign: 'right', fontSize: 8.2 },
  payAmt: { width: 100, textAlign: 'right', fontSize: 8.2, color: C.muted },
  para: { fontSize: 8.2, lineHeight: 1.45, marginBottom: 4 },

  scopeRow: { flexDirection: 'row', gap: 14 },
  scopeCol: { flex: 1 },
  bulletRow: { flexDirection: 'row', marginBottom: 3 },
  bullet: { width: 10, fontSize: 8.2 },
  bulletText: { flex: 1, fontSize: 8, lineHeight: 1.4 },

  signRow: { flexDirection: 'row', gap: 14, marginTop: 40 },
  signBox: { flex: 1, borderTopWidth: 0.75, borderTopColor: C.border, paddingTop: 8 },
  signTitle: { fontSize: 8.4, fontWeight: 700, color: C.ink },
  signSub: { fontSize: 8, color: C.muted, marginTop: 3 },

  footer: { position: 'absolute', bottom: 20, left: 34, right: 34, flexDirection: 'row', justifyContent: 'space-between', fontSize: 6.8, color: C.muted },
});

function LogoMark({ company }) {
  if (company.logoUrl) return <Image src={company.logoUrl} style={s.logo} />;
  const initials = (company.name || 'MV').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={[s.logo, { backgroundColor: C.ink, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 700 }}>{initials}</Text>
    </View>
  );
}

function Bullets({ items, mark = '•' }) {
  return items.map((item, i) => (
    <View key={`${i}-${item}`} style={s.bulletRow} wrap={false}>
      <Text style={s.bullet}>{mark === 'n' ? `${i + 1}.` : mark}</Text>
      <Text style={s.bulletText}>{item}</Text>
    </View>
  ));
}

/* ======================================================================
   The PDF document. `doc` comes from buildQuotationDocData().
   ====================================================================== */
export function QuotationPdfDocument({ doc }) {
  const { company, client, totals } = doc;
  const contact = [company.address, company.phone, company.email, company.gstin && `GSTIN ${company.gstin}`].filter(Boolean).join('  ·  ');

  return (
    <Document title={`Quotation ${doc.code}`} author={company.name}>
      <Page size="A4" style={s.page}>
        {/* Header */}
        <View style={s.header}>
          <LogoMark company={company} />
          <View style={{ flex: 1 }}>
            <Text style={s.companyName}>{company.name}</Text>
            {company.tagline ? <Text style={s.tagline}>{company.tagline}</Text> : null}
            {contact ? <Text style={s.contact}>{contact}</Text> : null}
          </View>
        </View>
        <View style={s.rule} />
        <Text style={s.docTitle}>QUOTATION</Text>

        {/* Quotation to | Reference */}
        <View style={s.parties} wrap={false}>
          <View style={[s.party, { paddingRight: 16 }]}>
            <Text style={s.kicker}>QUOTATION TO</Text>
            <Text style={s.clientName}>{client.name}</Text>
            {client.project ? <Text style={s.small}>{client.project}</Text> : null}
            {client.lines.map((line) => (
              <Text key={line} style={s.small}>{line}</Text>
            ))}
            {client.gstin ? <Text style={[s.small, { color: C.muted }]}>GSTIN {client.gstin}</Text> : null}
          </View>
          <View style={s.party}>
            <Text style={s.kicker}>QUOTATION REFERENCE</Text>
            {doc.reference.map(([k, v]) => (
              <View key={k} style={s.refRow}>
                <Text style={s.refKey}>{k}</Text>
                <Text style={s.refVal}>{v}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Subject */}
        <Text style={s.subject}>Subject: {doc.title}</Text>
        <Text style={s.intro}>
          We are pleased to submit our commercial offer for the proposed fire safety works as per the referenced BOQ.
        </Text>

        {/* Line table: each item's material supply, with its installation (and GST) below it */}
        {(doc.itemRows.length > 0 || doc.chargeRows.length > 0) && (
          <View>
            <View style={s.gHead} wrap={false}>
              <Text style={[s.gTh, s.lDesc]}>Description</Text>
              <Text style={[s.gTh, s.lHsn]}>HSN</Text>
              <Text style={[s.gTh, s.lQty]}>Qty</Text>
              <Text style={[s.gTh, s.lRate]}>Rate</Text>
              <Text style={[s.gTh, s.lTax]}>Taxable</Text>
              <Text style={[s.gTh, s.lPct]}>GST %</Text>
              <Text style={[s.gTh, s.lGst]}>GST amt.</Text>
              <Text style={[s.gTh, s.lTot]}>Total</Text>
            </View>

            {doc.itemRows.map((row) => (
              <View key={`item-${row.no}`} wrap={false}>
                <View style={s.gGroup}>
                  <Text style={[s.gGroupText, s.lDesc]}>
                    {row.no}. {row.material}
                    {row.detail ? <Text style={s.gGroupSub}>{`  ·  ${row.detail}`}</Text> : null}
                  </Text>
                </View>
                <View style={s.gRow}>
                  <Text style={[s.gTd, s.lDesc, s.gCell]}>Material supply</Text>
                  <Text style={[s.gTd, s.lHsn, s.gCell]}>{row.hsn}</Text>
                  <Text style={[s.gTd, s.lQty, s.gCell]}>{qtyText(row.qty)} {row.unit}</Text>
                  <Text style={[s.gTd, s.lRate, s.gCell]}>{amt(row.rate)}</Text>
                  <Text style={[s.gTd, s.lTax, s.gCell]}>{amt(row.amount)}</Text>
                  <Text style={[s.gTd, s.lPct, s.gCell]}>{pct(row.gstPct)}</Text>
                  <Text style={[s.gTd, s.lGst, s.gCell]}>{amt(row.gst)}</Text>
                  <Text style={[s.gTd, s.lTot]}>{amt(row.materialTotal)}</Text>
                </View>
                {row.labourRate > 0 && (
                  <View style={s.gRow}>
                    <Text style={[s.gTd, s.lDesc, s.gCell]}>Installation</Text>
                    <Text style={[s.gTd, s.lHsn, s.gCell]}>—</Text>
                    <Text style={[s.gTd, s.lQty, s.gCell]}>{qtyText(row.qty)} {row.unit}</Text>
                    <Text style={[s.gTd, s.lRate, s.gCell]}>{amt(row.labourRate)}</Text>
                    <Text style={[s.gTd, s.lTax, s.gCell]}>{amt(row.labour)}</Text>
                    <Text style={[s.gTd, s.lPct, s.gCell]}>{pct(row.labourGstPct)}</Text>
                    <Text style={[s.gTd, s.lGst, s.gCell]}>{amt(row.labourGst)}</Text>
                    <Text style={[s.gTd, s.lTot]}>{amt(row.labourTotal)}</Text>
                  </View>
                )}
              </View>
            ))}

            {doc.chargeRows.map((row) => (
              <View key={`charge-${row.no}`} style={s.gRow} wrap={false}>
                <Text style={[s.gTd, s.lDesc, s.gCell]}>{row.no}. {row.name}</Text>
                <Text style={[s.gTd, s.lHsn, s.gCell]}>—</Text>
                <Text style={[s.gTd, s.lQty, s.gCell]}>1 Lot</Text>
                <Text style={[s.gTd, s.lRate, s.gCell]}>{amt(row.amount)}</Text>
                <Text style={[s.gTd, s.lTax, s.gCell]}>{amt(row.amount)}</Text>
                <Text style={[s.gTd, s.lPct, s.gCell]}>{pct(row.gstPct)}</Text>
                <Text style={[s.gTd, s.lGst, s.gCell]}>{amt(row.gst)}</Text>
                <Text style={[s.gTd, s.lTot]}>{amt(row.total)}</Text>
              </View>
            ))}

            <View style={s.gTotal} wrap={false}>
              <Text style={[s.gTdBold, s.lDesc]}>TOTAL</Text>
              <Text style={[s.gTdBold, s.lHsn]} />
              <Text style={[s.gTdBold, s.lQty]} />
              <Text style={[s.gTdBold, s.lRate]} />
              <Text style={[s.gTdBold, s.lTax]}>{amt(doc.tableTotals.taxable)}</Text>
              <Text style={[s.gTdBold, s.lPct]} />
              <Text style={[s.gTdBold, s.lGst]}>{amt(doc.tableTotals.gst)}</Text>
              <Text style={[s.gTdBold, s.lTot]}>{amt(doc.tableTotals.total)}</Text>
            </View>
          </View>
        )}

        <View wrap={false}>
          {totals.discount > 0 && (
            <Text style={[s.wordsLine, { marginTop: 8 }]}>
              Total {money(totals.beforeDiscount)} less commercial discount {money(totals.discount)}
            </Text>
          )}
          <Text style={s.grandLine}>Grand total: INR {amt(totals.grandTotal)}</Text>
          <Text style={s.wordsLine}>Amount in words: {totals.words}</Text>
        </View>

        {/* Commercial & tax summary (new page) */}
        <View break>
          <Text style={s.pageTitle}>Commercial & tax summary</Text>
          <Text style={s.pageSub}>{[doc.code, client.name, doc.towerName].filter(Boolean).join(' · ')}</Text>

          <View wrap={false}>
            <View style={s.gHead}>
              <Text style={[s.gTh, s.sCat]}>Category</Text>
              <Text style={[s.gTh, s.sNum]}>Taxable (INR)</Text>
              <Text style={[s.gTh, s.sNum]}>GST (INR)</Text>
              <Text style={[s.gTh, s.sNum]}>Total (INR)</Text>
            </View>
            {doc.summaryRows.map((row) => (
              <View key={row.label} style={s.gRow}>
                <Text style={[s.gTd, s.sCat, s.gCell]}>{row.label}</Text>
                <Text style={[s.gTd, s.sNum, s.gCell]}>{amt(row.taxable)}</Text>
                <Text style={[s.gTd, s.sNum, s.gCell]}>{amt(row.gst)}</Text>
                <Text style={[s.gTd, s.sNum]}>{amt(row.total)}</Text>
              </View>
            ))}
            {totals.discount > 0 && (
              <View style={s.gRow}>
                <Text style={[s.gTd, s.sCat, s.gCell]}>Commercial discount</Text>
                <Text style={[s.gTd, s.sNum, s.gCell]} />
                <Text style={[s.gTd, s.sNum, s.gCell]} />
                <Text style={[s.gTd, s.sNum]}>– {amt(totals.discount)}</Text>
              </View>
            )}
            <View style={s.gTotal}>
              <Text style={[s.gTdBold, s.sCat]}>TOTAL</Text>
              <Text style={[s.gTdBold, s.sNum]}>{amt(totals.subtotal)}</Text>
              <Text style={[s.gTdBold, s.sNum]}>{amt(totals.gst)}</Text>
              <Text style={[s.gTdBold, s.sNum]}>{amt(totals.grandTotal)}</Text>
            </View>
          </View>

          {doc.gstBreakup.length > 0 && (
            <View wrap={false}>
              <Text style={s.blockTitle}>GST breakup (assumed intra-state)</Text>
              <View style={[s.gHead, { marginTop: 4 }]}>
                <Text style={[s.gTh, s.bRate]}>GST rate</Text>
                <Text style={[s.gTh, s.bNum]}>Taxable</Text>
                <Text style={[s.gTh, s.bNum]}>CGST</Text>
                <Text style={[s.gTh, s.bNum]}>SGST</Text>
                <Text style={[s.gTh, s.bNum]}>Total GST</Text>
              </View>
              {doc.gstBreakup.map((row) => (
                <View key={row.rate} style={s.gRow}>
                  <Text style={[s.gTd, s.bRate, s.gCell]}>
                    {pct(row.rate)} ({pct(row.rate / 2)} + {pct(row.rate / 2)})
                  </Text>
                  <Text style={[s.gTd, s.bNum, s.gCell]}>{amt(row.taxable)}</Text>
                  <Text style={[s.gTd, s.bNum, s.gCell]}>{amt(row.cgst)}</Text>
                  <Text style={[s.gTd, s.bNum, s.gCell]}>{amt(row.sgst)}</Text>
                  <Text style={[s.gTd, s.bNum]}>{amt(row.gst)}</Text>
                </View>
              ))}
              <View style={s.gTotal}>
                <Text style={[s.gTdBold, s.bRate]}>TOTAL</Text>
                <Text style={[s.gTdBold, s.bNum]}>{amt(doc.gstBreakupTotals.taxable)}</Text>
                <Text style={[s.gTdBold, s.bNum]}>{amt(doc.gstBreakupTotals.cgst)}</Text>
                <Text style={[s.gTdBold, s.bNum]}>{amt(doc.gstBreakupTotals.sgst)}</Text>
                <Text style={[s.gTdBold, s.bNum]}>{amt(doc.gstBreakupTotals.gst)}</Text>
              </View>
            </View>
          )}

          {doc.paymentTerms.length > 0 && (
            <View wrap={false}>
              <Text style={s.blockTitle}>Payment terms</Text>
              <View style={[s.gHead, { marginTop: 4 }]}>
                <Text style={[s.gTh, s.pName]}>Milestone</Text>
                <Text style={[s.gTh, s.pPct]}>Share</Text>
                <Text style={[s.gTh, s.pAmt]}>Amount (INR)</Text>
              </View>
              {doc.paymentTerms.map((t) => (
                <View key={t.milestone} style={s.gRow}>
                  <Text style={[s.gTd, s.pName, s.gCell]}>{t.milestone}</Text>
                  <Text style={[s.gTd, s.pPct, s.gCell]}>{pct(t.percent)}</Text>
                  <Text style={[s.gTd, s.pAmt]}>{amt(t.amount)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Commercial conditions */}
        <View style={s.section} wrap={false}>
          <Text style={s.sectionTitle}>Commercial Conditions</Text>
          {doc.conditions.map((c) => (
            <Text key={c} style={s.para}>{c}</Text>
          ))}
        </View>

        {/* Scope */}
        {(doc.inclusions.length > 0 || doc.exclusions.length > 0) && (
          <View style={s.section} wrap={false}>
            <View style={s.scopeRow}>
              <View style={s.scopeCol}>
                <Text style={s.sectionTitle}>Scope Inclusions</Text>
                {doc.inclusions.length ? <Bullets items={doc.inclusions} mark="✓" /> : <Text style={s.para}>—</Text>}
              </View>
              <View style={s.scopeCol}>
                <Text style={s.sectionTitle}>Scope Exclusions</Text>
                {doc.exclusions.length ? <Bullets items={doc.exclusions} mark="✗" /> : <Text style={s.para}>—</Text>}
              </View>
            </View>
          </View>
        )}

        {/* Terms & conditions */}
        {doc.terms.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Terms & Conditions</Text>
            <Bullets items={doc.terms} mark="n" />
          </View>
        )}

        {/* Signatures */}
        <View style={s.signRow} wrap={false}>
          <View style={s.signBox}>
            <Text style={s.signTitle}>Accepted By</Text>
            <Text style={s.signSub}>Signature & Date</Text>
          </View>
          <View style={s.signBox}>
            <Text style={s.signTitle}>For {company.name}</Text>
            <Text style={s.signSub}>Authorized Signatory</Text>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>{[doc.code, client.name].filter(Boolean).join(' · ')}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/* ======================================================================
   Preview modal: same bar as the BOQ preview. "Submit for approval"
   shows only when you pass onSubmit (e.g. for drafts).
   ====================================================================== */
export default function QuotationInvoice({ open, onClose, doc, onSubmit, submitting = false }) {
  const [busy, setBusy] = useState(null); // 'print' | 'download' | null
  const [error, setError] = useState('');
  const pdfElement = useMemo(() => (doc ? <QuotationPdfDocument doc={doc} /> : null), [doc]);

  if (!open || !doc) return null;

  const makeBlob = () => pdf(pdfElement).toBlob();

  const handleDownload = async () => {
    setBusy('download');
    setError('');
    try {
      const url = URL.createObjectURL(await makeBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = quotationFileName(doc);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      console.error('Quotation PDF download failed', e);
      setError('Could not create the PDF. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  // Print the generated PDF (not the web page) through a hidden iframe.
  const handlePrint = async () => {
    setBusy('print');
    setError('');
    try {
      const url = URL.createObjectURL(await makeBlob());
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      frame.src = url;
      frame.onload = () => {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        setTimeout(() => {
          frame.remove();
          URL.revokeObjectURL(url);
        }, 60000);
      };
      document.body.appendChild(frame);
    } catch (e) {
      console.error('Quotation print failed', e);
      setError('Could not prepare the document for printing. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Quotation preview">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 overflow-hidden">
        <div className="flex flex-col gap-3 rounded-xl bg-[#0F2942] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">Quotation preview</h2>
            <p className="truncate text-xs text-slate-300">
              {doc.code} · {doc.client.name} · {money(doc.totals.grandTotal)} · Review before printing
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <X size={14} /> Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!!busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/30 px-3 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-60"
            >
              {busy === 'download' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!!busy}
              className={
                onSubmit
                  ? 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/30 px-3 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-60'
                  : 'inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60'
              }
            >
              {busy === 'print' ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
              Print
            </button>
            {onSubmit && (
              <button
                type="button"
                onClick={onSubmit}
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Submit for approval
              </button>
            )}
          </div>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="min-h-0 flex-1 overflow-hidden rounded-xl bg-white">
          <PDFViewer width="100%" height="100%" showToolbar={false} style={{ border: 0 }}>
            {pdfElement}
          </PDFViewer>
        </div>
      </div>
    </div>
  );
}
