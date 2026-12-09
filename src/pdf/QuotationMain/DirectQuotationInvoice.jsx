import { useMemo, useState } from 'react';
import { Document, Page, View, Text, Image, StyleSheet, Font, PDFViewer, pdf } from '@react-pdf/renderer';
import { FileDown, Loader2, Printer, Send, X } from 'lucide-react';

import { BOQ_COMPANY } from '@/utils/boqDocUtils';
import { formatDate, fullCode } from '../../pages/quotations-po/DirectQuotationShared';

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
};

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => `₹${inr.format(Math.round((Number(v) || 0) * 100) / 100)}`;

/* ======================================================================
   Data: a hydrated direct quotation (hydrateQuotation()) → what prints.
   ====================================================================== */
export function buildDirectQuotationDocData(q, company = BOQ_COMPANY) {
  const { client, totals, deliveryText: dt = {} } = q;
  const taxRows = q.isInterState
    ? [['IGST', totals.igst]]
    : [['CGST', totals.cgst], ['SGST', totals.sgst]];
  return {
    company,
    code: fullCode(q),
    status: q.status,
    title: q.title,
    client: {
      name: client.name,
      contact: [client.contactPerson, client.phone].filter(Boolean).join(' · '),
      email: client.email,
      billing: client.billingAddress,
      site: q.siteAddress && q.siteAddress !== client.billingAddress ? q.siteAddress : null,
      gstin: client.gstin,
      legalName: client.legalName && client.legalName !== client.name ? client.legalName : '',
      state: client.stateName,
    },
    reference: [
      ['Quotation no.', fullCode(q)],
      ['Date', formatDate(q.quotationDate)],
      ['Valid until', formatDate(q.validUntil)],
    ].filter(([, v]) => v),
    lines: q.lines,
    totals,
    taxRows,
    milestones: q.milestones || [],
    commercial: [
      ['Delivery', dt.delivery],
      ['Mobilisation', dt.mobilisation],
      ['Execution', dt.execution],
      ['Location', dt.location],
      ['Warranty', dt.warranty],
      ['Defect liability', dt.defectLiability],
      ['Validity', `This offer is valid until ${formatDate(q.validUntil)}.`],
    ].filter(([, v]) => v),
    inclusions: q.inclusionNames || [],
    exclusions: q.exclusionNames || [],
    terms: q.terms || [],
    remarks: q.remarks,
  };
}

export const directQuotationFileName = (doc, ext = 'pdf') =>
  `Quotation_${(doc.code || 'draft').replace(/[^\w-]+/g, '_')}_${(doc.client.name || '').replace(/[^\w-]+/g, '_')}.${ext}`;

/* ======================================================================
   PDF styles (A4 portrait). Header, rule and totals match QuotationInvoice.
   ====================================================================== */
const COLS = { no: 20, qty: 56, rate: 66, amount: 72, gst: 66, final: 76 };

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

  thRow: { flexDirection: 'row', backgroundColor: C.navy, marginTop: 12, paddingVertical: 6, paddingHorizontal: 6 },
  th: { color: '#FFFFFF', fontSize: 7.6, fontWeight: 700 },
  tr: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 6, borderBottomWidth: 0.75, borderBottomColor: C.border },
  trAlt: { backgroundColor: C.soft },
  td: { fontSize: 8, color: C.text },
  desc: { flex: 1, paddingRight: 6 },
  itemName: { fontSize: 8.2, color: C.ink, fontWeight: 600 },
  itemMeta: { fontSize: 6.6, color: C.muted, marginTop: 1.5 },
  r: { textAlign: 'right' },

  tag: { fontSize: 6.4, color: '#B45309', fontWeight: 600 },
  sub: { fontSize: 6.4, color: C.muted, marginTop: 1 },
  msRow: { flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: C.border },
  scopeCols: { flexDirection: 'row', gap: 16 },

  totalsWrap: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 },
  totals: { width: 250 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3.5, paddingHorizontal: 8 },
  totalKey: { fontSize: 8.2, color: C.text },
  totalVal: { fontSize: 8.2, color: C.text },
  grand: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.highlight, paddingVertical: 9, paddingHorizontal: 10, marginTop: 6 },
  grandKey: { fontSize: 11, fontWeight: 700, color: C.ink },
  grandVal: { fontSize: 13, fontWeight: 700, color: C.navy },
  words: { fontSize: 7.4, color: C.muted, marginTop: 6 },

  section: { marginTop: 16, paddingTop: 12, borderTopWidth: 0.75, borderTopColor: C.border },
  sectionTitle: { fontSize: 10, fontWeight: 700, color: C.ink, marginBottom: 6 },
  kvRow: { flexDirection: 'row', marginBottom: 3 },
  kvKey: { width: 90, fontSize: 8.2, color: C.muted },
  kvVal: { flex: 1, fontSize: 8.2 },
  bulletRow: { flexDirection: 'row', marginBottom: 3 },
  bullet: { width: 12, fontSize: 8.2 },
  bulletText: { flex: 1, fontSize: 8, lineHeight: 1.4 },
  para: { fontSize: 8.2, lineHeight: 1.45 },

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

function ScopeColumn({ title, items }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[s.kicker, { marginBottom: 3 }]}>{title.toUpperCase()}</Text>
      {items.length ? items.map((name) => (
        <View key={name} style={s.bulletRow}>
          <Text style={s.bullet}>•</Text>
          <Text style={s.bulletText}>{name}</Text>
        </View>
      )) : <Text style={s.bulletText}>None</Text>}
    </View>
  );
}

/* ======================================================================
   The PDF document. `doc` comes from buildDirectQuotationDocData().
   ====================================================================== */
export function DirectQuotationPdfDocument({ doc }) {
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
            {client.legalName ? <Text style={[s.small, { color: C.muted }]}>{client.legalName}</Text> : null}
            {client.contact ? <Text style={s.small}>Attn: {client.contact}</Text> : null}
            {client.email ? <Text style={s.small}>{client.email}</Text> : null}
            {client.billing ? <Text style={s.small}>{client.billing}</Text> : null}
            {client.site ? <Text style={s.small}>Site: {client.site}</Text> : null}
            {client.gstin ? <Text style={[s.small, { color: C.muted }]}>GSTIN {client.gstin}</Text> : <Text style={[s.small, { color: C.muted }]}>GSTIN: Unregistered{client.state ? ` · ${client.state}` : ''}</Text>}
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
          We are pleased to quote as below for your consideration.
        </Text>

        {/* Items table: amount, GST on amount, total */}
        <View style={s.thRow}>
          <Text style={[s.th, { width: COLS.no }]}>#</Text>
          <Text style={[s.th, s.desc]}>Description</Text>
          <Text style={[s.th, s.r, { width: COLS.qty }]}>Qty</Text>
          <Text style={[s.th, s.r, { width: COLS.rate }]}>Rate</Text>
          <Text style={[s.th, s.r, { width: COLS.amount }]}>Amount</Text>
          <Text style={[s.th, s.r, { width: COLS.gst }]}>GST</Text>
          <Text style={[s.th, s.r, { width: COLS.final }]}>Total</Text>
        </View>
        {doc.lines.map((l, i) => {
          const isCharge = l.lineType === 'OTHER_CHARGE';
          const meta = isCharge ? null : [l.itemCode, l.brand, l.modelNumber, l.hsnCode && `HSN ${l.hsnCode}`].filter(Boolean).join(' · ');
          return (
            <View key={l.rowId} style={[s.tr, i % 2 === 1 && s.trAlt]} wrap={false}>
              <Text style={[s.td, { width: COLS.no }]}>{i + 1}</Text>
              <View style={s.desc}>
                <Text style={s.itemName}>{l.name}</Text>
                {isCharge ? <Text style={s.tag}>Other charge</Text> : meta ? <Text style={s.itemMeta}>{meta}</Text> : null}
              </View>
              <Text style={[s.td, s.r, { width: COLS.qty }]}>{l.quantity} {l.unit}</Text>
              <Text style={[s.td, s.r, { width: COLS.rate }]}>{money(l.unitPrice)}</Text>
              <Text style={[s.td, s.r, { width: COLS.amount }]}>{money(l.figures.amount)}</Text>
              <View style={{ width: COLS.gst }}>
                <Text style={[s.td, s.r]}>{money(l.figures.gst)}</Text>
                <Text style={[s.sub, s.r]}>@ {l.gstRate}%</Text>
              </View>
              <Text style={[s.td, s.r, { width: COLS.final, fontWeight: 600 }]}>{money(l.figures.final)}</Text>
            </View>
          );
        })}

        {/* Totals */}
        <View style={s.totalsWrap} wrap={false}>
          <View style={s.totals}>
            <View style={s.totalRow}><Text style={s.totalKey}>Material & charges</Text><Text style={s.totalVal}>{money(totals.amount)}</Text></View>
            {doc.taxRows.map(([k, v]) => (
              <View key={k} style={s.totalRow}><Text style={s.totalKey}>{k}</Text><Text style={s.totalVal}>{money(v)}</Text></View>
            ))}
            <View style={s.grand}>
              <Text style={s.grandKey}>Grand Total</Text>
              <Text style={s.grandVal}>{money(totals.grandTotal)}</Text>
            </View>
          </View>
        </View>
        <Text style={s.words}>Amount in words: {totals.inWords}</Text>

        {/* Payment terms */}
        {doc.milestones.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.sectionTitle}>Payment Terms</Text>
            {doc.milestones.map((m, i) => (
              <View key={m.id || i} style={s.msRow}>
                <Text style={[s.td, { width: COLS.no }]}>{i + 1}.</Text>
                <Text style={[s.td, { flex: 1 }]}>{m.name}</Text>
                <Text style={[s.td, s.r, { width: 50 }]}>{m.percent}%</Text>
                <Text style={[s.td, s.r, { width: 80, fontWeight: 600 }]}>{money(m.amount)}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Delivery, execution & warranty */}
        <View style={s.section} wrap={false}>
          <Text style={s.sectionTitle}>Delivery, Execution & Warranty</Text>
          {doc.commercial.map(([k, v]) => (
            <View key={k} style={s.kvRow}>
              <Text style={s.kvKey}>{k}</Text>
              <Text style={s.kvVal}>{v}</Text>
            </View>
          ))}
        </View>

        {/* Scope */}
        {(doc.inclusions.length > 0 || doc.exclusions.length > 0) && (
          <View style={s.section} wrap={false}>
            <Text style={s.sectionTitle}>Scope of Work</Text>
            <View style={s.scopeCols}>
              <ScopeColumn title="Included" items={doc.inclusions} />
              <ScopeColumn title="Not included" items={doc.exclusions} />
            </View>
          </View>
        )}

        {/* Terms & conditions */}
        {doc.terms.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Terms & Conditions</Text>
            {doc.terms.map((t, i) => (
              <View key={`${i}-${t}`} style={s.bulletRow} wrap={false}>
                <Text style={s.bullet}>{i + 1}.</Text>
                <Text style={s.bulletText}>{t}</Text>
              </View>
            ))}
          </View>
        )}

        {doc.remarks ? (
          <View style={s.section} wrap={false}>
            <Text style={s.sectionTitle}>Remarks</Text>
            <Text style={s.para}>{doc.remarks}</Text>
          </View>
        ) : null}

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
   Preview modal: same bar as the BOQ and prospect quotation previews.
   "Send to client" shows only when you pass onSend (drafts).
   ====================================================================== */
export default function DirectQuotationInvoice({ open, onClose, doc, onSend, sending = false }) {
  const [busy, setBusy] = useState(null); // 'print' | 'download' | null
  const [error, setError] = useState('');
  const pdfElement = useMemo(() => (doc ? <DirectQuotationPdfDocument doc={doc} /> : null), [doc]);

  if (!open || !doc) return null;

  const makeBlob = () => pdf(pdfElement).toBlob();

  const handleDownload = async () => {
    setBusy('download');
    setError('');
    try {
      const url = URL.createObjectURL(await makeBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = directQuotationFileName(doc);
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

  const ghost = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/30 px-3 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-60';
  const primary = 'inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60';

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
            <button type="button" onClick={onClose} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100">
              <X size={14} /> Close
            </button>
            <button type="button" onClick={handleDownload} disabled={!!busy} className={ghost}>
              {busy === 'download' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              Download PDF
            </button>
            <button type="button" onClick={handlePrint} disabled={!!busy} className={onSend ? ghost : primary}>
              {busy === 'print' ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
              Print
            </button>
            {onSend && (
              <button type="button" onClick={onSend} disabled={sending} className={primary}>
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Send to client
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
