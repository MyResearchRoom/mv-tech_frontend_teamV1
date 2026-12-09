import { useMemo, useState } from 'react';
import { Document, Page, View, Text, Image, Svg, Path, Rect, StyleSheet, Font, PDFViewer, pdf } from '@react-pdf/renderer';
import { X, Printer, FileDown, Loader2 } from 'lucide-react';

import { BOQ_COLORS as C, companyContactParts, money } from '../../../utils/boqDocUtils';
import { salesOrderFileName } from '../../../components/feature/clients/salesOrder/salesOrderDoc';

const dash = (value) => (value === undefined || value === null || value === '' ? '—' : value);

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

const qtyText = (value) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(value) || 0);

/* Same fonts as the BOQ PDF (Inter has the ₹ glyph). Files are in /public/fonts. */
Font.register({
  family: 'Inter',
  fonts: [
    { src: '/fonts/Inter-Regular.ttf', fontWeight: 400 },
    { src: '/fonts/Inter-SemiBold.ttf', fontWeight: 600 },
    { src: '/fonts/Inter-Bold.ttf', fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

/* Item table columns (A4 portrait). */
const COLS = [
  { key: 'sr', label: '#', width: '4%', align: 'center' },
  { key: 'material', label: 'Description', width: '28%', align: 'left' },
  { key: 'hsn', label: 'HSN', width: '9%', align: 'left' },
  { key: 'qty', label: 'Qty', width: '9%', align: 'right' },
  { key: 'rate', label: 'Rate (₹)', width: '10%', align: 'right' },
  { key: 'amount', label: 'Amount (₹)', width: '11%', align: 'right' },
  { key: 'gst', label: 'GST (₹)', width: '10%', align: 'right' },
  { key: 'labour', label: 'Labour (₹)', width: '9%', align: 'right' },
  { key: 'final', label: 'Total (₹)', width: '10%', align: 'right' },
];
// # … Rate = label width for charge and total rows.
const LABEL_WIDTH = '60%';

const s = StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 44, paddingHorizontal: 28, fontFamily: 'Inter', fontSize: 8, color: C.text },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: '62%' },
  logo: { width: 36, height: 36, marginRight: 10, objectFit: 'contain' },
  companyName: { fontSize: 16, fontWeight: 700, letterSpacing: 0.6, color: C.navy },
  tagline: { fontSize: 7, color: C.muted, marginTop: 3 },
  docKicker: { fontSize: 6.5, letterSpacing: 1, color: C.muted, textAlign: 'right' },
  docTitle: { fontSize: 16, fontWeight: 700, color: C.navy, marginTop: 4, textAlign: 'right', letterSpacing: 1 },
  docNo: { fontSize: 7.5, color: C.text, marginTop: 3, textAlign: 'right' },
  ruleThick: { height: 2, backgroundColor: C.navy, marginTop: 12 },
  contactStrip: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: C.border },
  contactText: { fontSize: 6.5, color: C.muted },

  infoRow: { flexDirection: 'row', borderWidth: 0.75, borderColor: C.border, marginTop: 12 },
  infoCell: { flex: 1, padding: 9 },
  infoCellDivider: { borderLeftWidth: 0.75, borderLeftColor: C.border },
  infoLabel: { fontSize: 6.5, letterSpacing: 0.8, color: C.muted, fontWeight: 600, marginBottom: 5 },
  infoName: { fontSize: 9, fontWeight: 700, marginBottom: 3 },
  infoText: { fontSize: 7, color: '#475569', lineHeight: 1.45 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.2, borderBottomWidth: 0.5, borderBottomColor: '#E2E8F0' },
  kvKey: { fontSize: 6.8, color: C.muted },
  kvVal: { fontSize: 6.8, fontWeight: 600, textAlign: 'right', maxWidth: '62%' },

  subject: { marginTop: 12, fontSize: 7.6, lineHeight: 1.5, color: '#334155' },

  section: { marginTop: 14 },
  sectionTitle: { fontSize: 9.5, fontWeight: 700, color: C.navy, marginBottom: 5 },
  thRow: { flexDirection: 'row', backgroundColor: C.tableHead },
  th: { color: '#FFFFFF', fontSize: 6.8, fontWeight: 600, paddingVertical: 5.5, paddingHorizontal: 4 },
  tr: { flexDirection: 'row', borderLeftWidth: 0.5, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: C.border },
  td: { paddingVertical: 5, paddingHorizontal: 4, fontSize: 7.2 },
  tdBorder: { borderLeftWidth: 0.5, borderLeftColor: C.border },
  matName: { fontSize: 7.4, fontWeight: 600 },
  matSub: { fontSize: 6.2, color: C.muted, marginTop: 1 },
  tdSub: { fontSize: 6, color: C.muted, marginTop: 1 },
  totalRow: { flexDirection: 'row', backgroundColor: C.soft, borderLeftWidth: 0.5, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: C.border },

  totalsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  wordsBox: { width: '52%', borderWidth: 0.75, borderColor: C.border, padding: 8, backgroundColor: C.soft },
  summaryBox: { width: '44%', borderWidth: 0.75, borderColor: C.border },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3.5, paddingHorizontal: 7, borderBottomWidth: 0.5, borderBottomColor: '#E2E8F0' },
  summaryGrand: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, paddingHorizontal: 7, backgroundColor: C.navy },

  twoCol: { flexDirection: 'row', justifyContent: 'space-between' },
  half: { width: '48.5%' },
  box: { borderWidth: 0.75, borderColor: C.border, padding: 8 },
  bullet: { flexDirection: 'row', marginBottom: 2.5 },
  bulletDot: { width: 8, fontSize: 7 },
  bulletText: { flex: 1, fontSize: 7, color: '#334155', lineHeight: 1.4 },

  signRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  signBox: { width: '46%', borderWidth: 0.75, borderColor: C.border, padding: 9 },
  signLine: { borderTopWidth: 0.75, borderTopColor: C.text, marginTop: 30, marginBottom: 3 },
  footer: { position: 'absolute', bottom: 18, left: 28, right: 28, flexDirection: 'row', justifyContent: 'space-between', fontSize: 6.5, color: C.muted },
});

const cell = (col, extra) => [s.td, { width: col.width, textAlign: col.align }, extra];

/* Company logo; without one, the same blue flame mark as the BOQ. */
function LogoMark({ url }) {
  if (url) return <Image src={url} style={s.logo} />;
  return (
    <Svg viewBox="0 0 34 34" style={s.logo}>
      <Rect x="0" y="0" width="34" height="34" rx="8" fill={C.blue} />
      <Path
        d="M14.9 19.4a2.4 2.4 0 0 0 2.4-2.4c0-1.3-.5-1.9-1-2.9-1-2-.2-3.9 1.9-5.8.5 2.4 1.9 4.7 3.8 6.2 1.9 1.5 2.9 3.4 2.9 5.3a6.7 6.7 0 1 1-13.4 0c0-1.1.4-2.2 1-2.9a2.4 2.4 0 0 0 2.4 2.5z"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        fill="none"
      />
    </Svg>
  );
}

function KV({ k, v }) {
  return (
    <View style={s.kv}>
      <Text style={s.kvKey}>{k}</Text>
      <Text style={s.kvVal}>{dash(v)}</Text>
    </View>
  );
}

function Bullets({ items }) {
  return items.map((item, index) => (
    <View key={`${index}-${item}`} style={s.bullet}>
      <Text style={s.bulletDot}>•</Text>
      <Text style={s.bulletText}>{item}</Text>
    </View>
  ));
}

function SummaryLine({ label, value }) {
  return (
    <View style={s.summaryLine}>
      <Text style={{ fontSize: 7.2, color: '#475569' }}>{label}</Text>
      <Text style={{ fontSize: 7.2, fontWeight: 600 }}>{value}</Text>
    </View>
  );
}

/* ======================================================================
   The sales order PDF. `doc` comes from buildSalesOrderDoc().
   ====================================================================== */
export function SalesOrderPdfDocument({ doc }) {
  const { company, customer, shipTo, references: ref, totals, delivery } = doc;
  const contact = companyContactParts(company);

  return (
    <Document title={`Sales Order ${doc.soNumber}`} author={company.name}>
      <Page size="A4" style={s.page}>
        {/* 1. Header: our logo and name */}
        <View style={s.header}>
          <View style={s.brand}>
            <LogoMark url={company.logoUrl} />
            <View>
              <Text style={s.companyName}>{company.name}</Text>
              {company.tagline ? <Text style={s.tagline}>{company.tagline}</Text> : null}
            </View>
          </View>
          <View>
            <Text style={s.docKicker}>ORDER ACKNOWLEDGEMENT</Text>
            <Text style={s.docTitle}>SALES ORDER</Text>
            <Text style={s.docNo}>
              {doc.soNumber} · {formatDate(doc.soDate)}
            </Text>
          </View>
        </View>
        <View style={s.ruleThick} />
        {contact.filter(Boolean).length > 0 && (
          <View style={s.contactStrip}>
            {contact.filter(Boolean).map((part) => (
              <Text key={part} style={s.contactText}>
                {part}
              </Text>
            ))}
          </View>
        )}

        {/* 2. Bill to | Ship to | Order details */}
        <View style={s.infoRow} wrap={false}>
          <View style={s.infoCell}>
            <Text style={s.infoLabel}>BILL TO (CUSTOMER)</Text>
            <Text style={s.infoName}>{customer.name}</Text>
            <Text style={s.infoText}>{dash(customer.billingAddress)}</Text>
            <View style={{ marginTop: 4 }}>
              <KV k="GSTIN" v={customer.gstin} />
              <KV k="PAN" v={customer.pan} />
              <KV k="Contact" v={[customer.contactPerson, customer.phone].filter(Boolean).join(' · ')} />
            </View>
          </View>
          <View style={[s.infoCell, s.infoCellDivider]}>
            <Text style={s.infoLabel}>SHIP TO (SITE)</Text>
            <Text style={s.infoName}>{dash(shipTo.name)}</Text>
            <Text style={s.infoText}>{dash(shipTo.address)}</Text>
            <View style={{ marginTop: 4 }}>
              <KV k="Tower / area" v={doc.towerName} />
              <KV k="Site contact" v={shipTo.contact} />
              <KV k="Place of supply" v={doc.placeOfSupply} />
            </View>
          </View>
          <View style={[s.infoCell, s.infoCellDivider]}>
            <Text style={s.infoLabel}>ORDER DETAILS</Text>
            <KV k="SO number" v={doc.soNumber} />
            <KV k="SO date" v={formatDate(doc.soDate)} />
            <KV k="Customer PO no." v={ref.poNumber} />
            <KV k="Customer PO date" v={formatDate(ref.poDate)} />
            <KV k="Quotation ref." v={ref.quotationCode} />
            <KV k="BOQ ref." v={ref.boqRef} />
            <KV k="Delivery period" v={delivery.deliveryPeriod} />
          </View>
        </View>

        <Text style={s.subject}>
          <Text style={{ fontWeight: 700 }}>Subject: </Text>
          {doc.title || 'Supply and installation'}
          {doc.towerName ? ` – ${doc.towerName}` : ''}. We thank you for your purchase order no. {dash(ref.poNumber)} dated{' '}
          {formatDate(ref.poDate)} against our quotation {dash(ref.quotationCode)}, and confirm the order as below.
        </Text>

        {/* 3. Items */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Order items</Text>
          <View style={s.thRow}>
            {COLS.map((col, i) => (
              <Text key={col.key} style={[s.th, { width: col.width, textAlign: col.align }, i > 0 && { borderLeftWidth: 0.5, borderLeftColor: '#3B5BAE' }]}>
                {col.label}
              </Text>
            ))}
          </View>
          {doc.lines.map((line, index) => (
            <View key={line.id} style={s.tr} wrap={false}>
              <Text style={cell(COLS[0], { color: C.muted })}>{index + 1}</Text>
              <View style={cell(COLS[1], s.tdBorder)}>
                <Text style={s.matName}>{line.material}</Text>
                <Text style={s.matSub}>
                  {[line.itemCode, line.brand && `Make: ${line.brand}`, line.model && `Model: ${line.model}`].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={cell(COLS[2], s.tdBorder)}>{dash(line.hsn)}</Text>
              <Text style={cell(COLS[3], s.tdBorder)}>
                {qtyText(line.qty)} {line.unit}
              </Text>
              <Text style={cell(COLS[4], s.tdBorder)}>{money(line.rate).replace('₹', '')}</Text>
              <Text style={cell(COLS[5], s.tdBorder)}>{money(line.amount).replace('₹', '')}</Text>
              <View style={cell(COLS[6], s.tdBorder)}>
                <Text>{money(line.gst).replace('₹', '')}</Text>
                <Text style={s.tdSub}>@ {line.gstPct}%</Text>
              </View>
              <View style={cell(COLS[7], s.tdBorder)}>
                <Text>{money(line.labour).replace('₹', '')}</Text>
                <Text style={s.tdSub}>@ {money(line.labourRate)}</Text>
              </View>
              <Text style={cell(COLS[8], [s.tdBorder, { fontWeight: 600 }])}>{money(line.final).replace('₹', '')}</Text>
            </View>
          ))}
          {doc.chargeRows.map((charge) => (
            <View key={charge.id ?? charge.name} style={[s.tr, { backgroundColor: '#FAFAF5' }]} wrap={false}>
              <Text style={[s.td, { width: LABEL_WIDTH }]}>
                <Text style={{ fontWeight: 600 }}>{charge.name}</Text>
                <Text style={{ color: C.muted }}>  (additional charge)</Text>
              </Text>
              <Text style={cell(COLS[5], s.tdBorder)}>{money(charge.amount).replace('₹', '')}</Text>
              <View style={cell(COLS[6], s.tdBorder)}>
                <Text>{money(charge.gst).replace('₹', '')}</Text>
                <Text style={s.tdSub}>@ {charge.gstPct}%</Text>
              </View>
              <Text style={cell(COLS[7], [s.tdBorder, { color: C.muted }])}>—</Text>
              <Text style={cell(COLS[8], [s.tdBorder, { fontWeight: 600 }])}>{money(charge.final).replace('₹', '')}</Text>
            </View>
          ))}
          <View style={s.totalRow} wrap={false}>
            <Text style={[s.td, { width: LABEL_WIDTH, fontWeight: 700 }]}>Total</Text>
            <Text style={cell(COLS[5], [s.tdBorder, { fontWeight: 700 }])}>{money(totals.taxableValue).replace('₹', '')}</Text>
            <Text style={cell(COLS[6], [s.tdBorder, { fontWeight: 700 }])}>{money(totals.totalGst).replace('₹', '')}</Text>
            <Text style={cell(COLS[7], [s.tdBorder, { fontWeight: 700 }])}>{money(totals.materials.labour).replace('₹', '')}</Text>
            <Text style={cell(COLS[8], [s.tdBorder, { fontWeight: 700 }])}>{money(totals.grandTotal).replace('₹', '')}</Text>
          </View>

          {/* Amount in words + tax summary */}
          <View style={s.totalsRow} wrap={false}>
            <View style={s.wordsBox}>
              <Text style={s.infoLabel}>ORDER VALUE IN WORDS</Text>
              <Text style={{ fontSize: 7.6, fontWeight: 700 }}>{doc.amountInWords}</Text>
              <Text style={[s.infoText, { marginTop: 6 }]}>
                GST on material and additional charges ({totals.intraState ? 'CGST + SGST' : 'IGST'}). Labour & installation carry no GST.
              </Text>
            </View>
            <View style={s.summaryBox}>
              <SummaryLine label="Material amount" value={money(totals.materials.amount)} />
              <SummaryLine label="Labour & installation" value={money(totals.materials.labour)} />
              <SummaryLine label="Additional charges" value={money(totals.extra.amount)} />
              <SummaryLine label="Total before GST" value={money(totals.beforeGst)} />
              {totals.intraState ? (
                <>
                  <SummaryLine label="CGST" value={money(totals.cgst)} />
                  <SummaryLine label="SGST" value={money(totals.sgst)} />
                </>
              ) : (
                <SummaryLine label="IGST" value={money(totals.igst)} />
              )}
              <View style={s.summaryGrand}>
                <Text style={{ fontSize: 8, fontWeight: 700, color: '#FFFFFF' }}>Order value</Text>
                <Text style={{ fontSize: 8.5, fontWeight: 700, color: '#FFFFFF' }}>{money(totals.grandTotal)}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 4. Payment terms + delivery */}
        <View style={[s.section, s.twoCol]} wrap={false}>
          <View style={s.half}>
            <Text style={s.sectionTitle}>Payment terms</Text>
            <View style={s.thRow}>
              <Text style={[s.th, { width: '60%' }]}>Milestone</Text>
              <Text style={[s.th, { width: '14%', textAlign: 'right' }]}>%</Text>
              <Text style={[s.th, { width: '26%', textAlign: 'right' }]}>Amount (₹)</Text>
            </View>
            {doc.paymentTerms.map((term, index) => (
              <View key={`${term.milestone}-${index}`} style={s.tr}>
                <Text style={[s.td, { width: '60%' }]}>{term.milestone}</Text>
                <Text style={[s.td, s.tdBorder, { width: '14%', textAlign: 'right' }]}>{term.percent}%</Text>
                <Text style={[s.td, s.tdBorder, { width: '26%', textAlign: 'right', fontWeight: 600 }]}>{money(term.amount).replace('₹', '')}</Text>
              </View>
            ))}
          </View>
          <View style={s.half}>
            <Text style={s.sectionTitle}>Delivery & warranty</Text>
            <View style={s.box}>
              <KV k="Delivery period" v={delivery.deliveryPeriod} />
              <KV k="Delivery location" v={delivery.deliveryLocation} />
              <KV k="Mobilisation" v={delivery.mobilisationPeriod} />
              <KV k="Execution period" v={delivery.executionPeriod} />
              <KV k="Warranty" v={delivery.warrantyMonths ? `${delivery.warrantyMonths} months from ${String(delivery.warrantyStartsFrom || '').toLowerCase()}` : ''} />
              <KV k="Defect liability" v={delivery.defectLiabilityMonths ? `${delivery.defectLiabilityMonths} months` : ''} />
            </View>
          </View>
        </View>

        {/* 5. Scope */}
        {(doc.scopeInclusions.length > 0 || doc.scopeExclusions.length > 0) && (
          <View style={[s.section, s.twoCol]} wrap={false}>
            <View style={[s.half, s.box]}>
              <Text style={[s.infoLabel, { color: '#047857' }]}>SCOPE INCLUDED</Text>
              <Bullets items={doc.scopeInclusions} />
            </View>
            <View style={[s.half, s.box]}>
              <Text style={[s.infoLabel, { color: '#BE123C' }]}>SCOPE EXCLUDED (CUSTOMER’S SCOPE)</Text>
              <Bullets items={doc.scopeExclusions} />
            </View>
          </View>
        )}

        {/* 6. Terms */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Terms & conditions</Text>
          {doc.conditions.map((condition, index) => (
            <View key={`${index}-${condition}`} style={s.bullet} wrap={false}>
              <Text style={[s.bulletDot, { width: 12 }]}>{index + 1}.</Text>
              <Text style={s.bulletText}>{condition}</Text>
            </View>
          ))}
        </View>

        {/* 7. Signatures */}
        <View style={s.signRow} wrap={false}>
          <View style={s.signBox}>
            <Text style={{ fontSize: 7.5, fontWeight: 600 }}>For {company.name}</Text>
            <View style={s.signLine} />
            <Text style={{ fontSize: 7.2, fontWeight: 700 }}>Authorised Signatory</Text>
          </View>
          <View style={s.signBox}>
            <Text style={{ fontSize: 7.5, fontWeight: 600 }}>Customer acceptance – {customer.name}</Text>
            <View style={s.signLine} />
            <Text style={{ fontSize: 7.2, fontWeight: 700 }}>Signature, name & seal</Text>
          </View>
        </View>

        {/* Footer on every page */}
        <View style={s.footer} fixed>
          <Text>{[doc.soNumber, customer.name].filter(Boolean).join(' · ')}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/* ======================================================================
   Preview with Download PDF and Print, same as the BOQ preview.
   ====================================================================== */
export default function SalesOrderPdfPreview({ open, onClose, doc }) {
  const [busy, setBusy] = useState(null); // 'print' | 'download' | null
  const [error, setError] = useState('');
  const pdfElement = useMemo(() => (doc ? <SalesOrderPdfDocument doc={doc} /> : null), [doc]);

  if (!open || !doc) return null;

  const makeBlob = () => pdf(pdfElement).toBlob();

  const handleDownload = async () => {
    setBusy('download');
    setError('');
    try {
      const url = URL.createObjectURL(await makeBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = salesOrderFileName(doc);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      console.error('Sales order PDF download failed', e);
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
      console.error('Sales order print failed', e);
      setError('Could not prepare the document for printing. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Sales order preview">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 overflow-hidden">
        <div className="flex flex-col gap-3 rounded-xl bg-[#0F2942] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Sales order preview</h2>
            <p className="text-xs text-slate-300">
              {doc.soNumber} · {doc.customer?.name} · {doc.lines.length} line items · Review before printing
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100"
            >
              <X className="h-4 w-4" /> Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!!busy}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/30 px-4 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-60"
            >
              {busy === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!!busy}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {busy === 'print' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Print document
            </button>
          </div>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="min-h-0 flex-1 overflow-hidden rounded-xl bg-white">
          <PDFViewer width="100%" height="100%" showToolbar={false} style={{ border: 0 }}>
            {pdfElement}
          </PDFViewer>
        </div>
      </div>
    </div>
  );
}
