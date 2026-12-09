import { useMemo, useState } from 'react';
import { Document, Page, View, Text, Image, Svg, Path, Rect, StyleSheet, Font, PDFViewer, pdf } from '@react-pdf/renderer';
import { X, Printer, FileDown, Loader2 } from 'lucide-react';
import {
  BOQ_COLORS as C,
  qty,
  plural,
  qtyByUnitText,
  boqFileName,
  estimationLabel,
  companyContactParts,
  amount,
  money,
  summaryLines,
  gstPctText,
  labourGstPctText,
} from '../../../utils/boqDocUtils';

const dash = (value) => (value === undefined || value === null || value === '' ? '—' : value);

/* ======================================================================
   Fonts. Inter has the ₹ glyph (react-pdf's built-in Helvetica does not).
   Put Inter-Regular.ttf, Inter-SemiBold.ttf and Inter-Bold.ttf in /public/fonts.
   ====================================================================== */
Font.register({
  family: 'Inter',
  fonts: [
    { src: '/fonts/Inter-Regular.ttf', fontWeight: 400 },
    { src: '/fonts/Inter-SemiBold.ttf', fontWeight: 600 },
    { src: '/fonts/Inter-Bold.ttf', fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word) => [word]); // no mid-word hyphenation

/* ======================================================================
   Columns. Client View: A4 portrait, no money (GST % of material and of
   labour & installation only). Internal View (doc.priced):
   A4 landscape with rate, amount, GST, labour & installation and final.
   ====================================================================== */
const CLIENT_COLS = [
  { key: 'sr', label: '#', width: '4%', align: 'center' },
  { key: 'material', label: 'Material', width: '25%', align: 'left' },
  { key: 'brand', label: 'Brand', width: '12%', align: 'left' },
  { key: 'hsnCode', label: 'HSN Code', width: '9%', align: 'left' },
  { key: 'modelNo', label: 'Model No.', width: '14%', align: 'left' },
  { key: 'gstPct', label: 'GST %', width: '8%', align: 'right' },
  { key: 'labourGstPct', label: 'Labour & Inst. GST %', width: '11%', align: 'right' },
  { key: 'qty', label: 'Quantity', width: '9%', align: 'right' },
  { key: 'unit', label: 'Unit', width: '8%', align: 'left' },
];

const PRICED_COLS = [
  { key: 'sr', label: '#', width: '3%', align: 'center' },
  { key: 'material', label: 'Material', width: '21%', align: 'left' },
  { key: 'qty', label: 'Qty', width: '6%', align: 'right' },
  { key: 'unit', label: 'Unit', width: '5%', align: 'left' },
  { key: 'rate', label: 'Rate (₹)', width: '8%', align: 'right' },
  { key: 'taxable', label: 'Amount (₹)', width: '9%', align: 'right' },
  { key: 'gstPct', label: 'GST %', width: '5%', align: 'right' },
  { key: 'gstAmount', label: 'GST (₹)', width: '8%', align: 'right' },
  { key: 'labour', label: 'Labour & inst. (₹)', width: '9%', align: 'right' },
  { key: 'labourGstPct', label: 'Labour GST %', width: '6%', align: 'right' },
  { key: 'labourGst', label: 'Labour GST (₹)', width: '8%', align: 'right' },
  { key: 'finalAmount', label: 'Final (₹)', width: '12%', align: 'right' },
];
// Width of the columns before Amount (label cell of total / charge rows): # … Rate = 43%.
const PRICED_LABEL_WIDTH = '43%';

const colsFor = (doc) => (doc.priced ? PRICED_COLS : CLIENT_COLS);

const s = StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 44, paddingHorizontal: 28, fontFamily: 'Inter', fontSize: 8, color: C.text },

  /* Header */
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { flexDirection: 'row', alignItems: 'center' },
  logo: { width: 34, height: 34, marginRight: 10 },
  companyName: { fontSize: 17, letterSpacing: 1, color: C.navy },
  tagline: { fontSize: 7, color: C.muted, marginTop: 3 },
  docKicker: { fontSize: 6.5, letterSpacing: 1, color: C.muted, textAlign: 'right' },
  docTitle: { fontSize: 15, color: C.navy, marginTop: 4, textAlign: 'right', letterSpacing: 0.5 },
  ruleThick: { height: 2, backgroundColor: C.navy, marginTop: 14 },
  contactStrip: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: C.border },
  contactText: { fontSize: 6.5, color: C.muted },

  /* 3-box info row */
  infoRow: { flexDirection: 'row', borderWidth: 0.75, borderColor: C.border, marginTop: 12 },
  infoCell: { flex: 1, padding: 10 },
  infoCellDivider: { borderLeftWidth: 0.75, borderLeftColor: C.border },
  infoLabel: { fontSize: 6.5, letterSpacing: 0.8, color: C.muted, fontWeight: 600, marginBottom: 6 },
  infoName: { fontSize: 9.5, fontWeight: 700, marginBottom: 4 },
  infoText: { fontSize: 7, color: '#475569', lineHeight: 1.45 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5, borderBottomWidth: 0.5, borderBottomColor: '#E2E8F0' },
  kvKey: { fontSize: 7, color: C.muted },
  kvVal: { fontSize: 7, fontWeight: 600, textAlign: 'right', maxWidth: '62%' },
  towerLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5 },

  /* Tower section */
  section: { marginTop: 16 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 5 },
  sectionTitle: { fontSize: 10.5, fontWeight: 700, color: C.navy },
  sectionMeta: { fontSize: 6.5, color: C.muted },
  thRow: { flexDirection: 'row', backgroundColor: C.tableHead },
  th: { color: '#FFFFFF', fontSize: 7, fontWeight: 600, paddingVertical: 6, paddingHorizontal: 5 },
  tr: { flexDirection: 'row', borderLeftWidth: 0.5, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: C.border },
  td: { paddingVertical: 6, paddingHorizontal: 5, fontSize: 7.6 },
  tdBorder: { borderLeftWidth: 0.5, borderLeftColor: C.border },
  matName: { fontSize: 7.8, fontWeight: 600 },
  matSub: { fontSize: 6.4, fontWeight: 400, color: C.muted },
  summaryBox: { marginTop: 18, marginLeft: 'auto', width: 260, borderWidth: 0.75, borderColor: C.border },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 8, borderBottomWidth: 0.5, borderBottomColor: '#E2E8F0' },
  summaryGrand: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, paddingHorizontal: 8, backgroundColor: C.navy },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: C.soft, borderWidth: 0.5, borderTopWidth: 0, borderColor: C.border, paddingVertical: 6, paddingHorizontal: 6 },
  totalLabel: { fontSize: 7.8, fontWeight: 700 },
  totalVal: { fontSize: 7.6, fontWeight: 600 },
  chargesBox: { borderWidth: 0.5, borderTopWidth: 0, borderColor: C.border, paddingVertical: 5, paddingHorizontal: 6 },
  chargesTitle: { fontSize: 7, fontWeight: 700, color: C.muted, letterSpacing: 0.6, marginBottom: 3 },
  chargeLine: { fontSize: 7.4, paddingVertical: 1.5 },
  chargeNote: { fontSize: 6.6, color: C.muted },

  /* Sign-off + footer */
  signOff: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 },
  notes: { fontSize: 6.8, color: '#475569', lineHeight: 1.5 },
  signBox: { width: 150, alignItems: 'flex-end' },
  signLine: { borderTopWidth: 0.75, borderTopColor: C.text, width: 130, marginTop: 34, marginBottom: 4 },
  footer: { position: 'absolute', bottom: 18, left: 28, right: 28, flexDirection: 'row', justifyContent: 'space-between', fontSize: 6.5, color: C.muted },
});

const cell = (col, extra) => [s.td, { width: col.width, textAlign: col.align }, extra];

/* Blue rounded square with a flame, like the quotation header. */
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

function TowerRow({ r, i, cols }) {
  if (cols === PRICED_COLS) {
    const sub = [r.brand, r.modelNo, r.hsnCode && `HSN ${r.hsnCode}`].filter(Boolean).join(' · ');
    const value = {
      rate: amount(r.rate),
      taxable: amount(r.taxable),
      gstPct: `${r.gstPct}%`,
      gstAmount: amount(r.gstAmount),
      labour: r.labour ? amount(r.labour) : '—',
      labourGstPct: labourGstPctText(r),
      labourGst: r.labour ? amount(r.labourGst) : '—',
      finalAmount: amount(r.finalAmount),
    };
    return (
      <View style={s.tr} wrap={false}>
        {cols.map((c, ci) => {
          const extra = ci === 0 ? undefined : s.tdBorder;
          if (c.key === 'sr') return <Text key={c.key} style={cell(c)}>{i + 1}</Text>;
          if (c.key === 'material') {
            return (
              <Text key={c.key} style={cell(c, extra)}>
                <Text style={s.matName}>{r.material}</Text>
                {sub ? <Text style={s.matSub}>{`\n${sub}`}</Text> : null}
              </Text>
            );
          }
          if (c.key === 'qty') return <Text key={c.key} style={cell(c, [extra, { fontWeight: 600 }])}>{qty(r.qty)}</Text>;
          if (c.key === 'unit') return <Text key={c.key} style={cell(c, extra)}>{r.unit}</Text>;
          if (c.key === 'labour') {
            return (
              <Text key={c.key} style={cell(c, extra)}>
                {value.labour}
                {r.labour ? <Text style={s.matSub}>{`\n@ ${amount(r.labourRate)}/${r.unit || 'unit'}`}</Text> : null}
              </Text>
            );
          }
          return (
            <Text key={c.key} style={cell(c, [extra, c.key === 'finalAmount' ? { fontWeight: 700 } : null])}>
              {value[c.key]}
            </Text>
          );
        })}
      </View>
    );
  }
  return (
    <View style={s.tr} wrap={false}>
      <Text style={cell(cols[0])}>{i + 1}</Text>
      <Text style={cell(cols[1], [s.tdBorder, s.matName])}>{r.material}</Text>
      <Text style={cell(cols[2], s.tdBorder)}>{r.brand}</Text>
      <Text style={cell(cols[3], s.tdBorder)}>{r.hsnCode}</Text>
      <Text style={cell(cols[4], s.tdBorder)}>{r.modelNo}</Text>
      <Text style={cell(cols[5], s.tdBorder)}>{gstPctText(r)}</Text>
      <Text style={cell(cols[6], s.tdBorder)}>{labourGstPctText(r)}</Text>
      <Text style={cell(cols[7], [s.tdBorder, { fontWeight: 600 }])}>{qty(r.qty)}</Text>
      <Text style={cell(cols[8], s.tdBorder)}>{r.unit}</Text>
    </View>
  );
}

/* Priced row on the column grid: label over # … Rate, then Amount / GST % / GST /
   Labour / Labour GST % / Labour GST / Final. */
function MoneyRow({ label, values, bold = false, shade = false }) {
  const col = (key) => PRICED_COLS.find((c) => c.key === key);
  const style = (key, extra) => [s.td, s.tdBorder, { width: col(key).width, textAlign: 'right' }, bold ? { fontWeight: 700 } : null, extra];
  return (
    <View style={[s.tr, shade ? { backgroundColor: C.soft } : null]} wrap={false}>
      <Text style={[s.td, { width: PRICED_LABEL_WIDTH }, bold ? { fontWeight: 700 } : null]}>{label}</Text>
      <Text style={style('taxable')}>{values.taxable}</Text>
      <Text style={style('gstPct')}>{values.gstPct ?? ''}</Text>
      <Text style={style('gstAmount')}>{values.gstAmount}</Text>
      <Text style={style('labour')}>{values.labour ?? '—'}</Text>
      <Text style={style('labourGstPct')}>{values.labourGstPct ?? ''}</Text>
      <Text style={style('labourGst')}>{values.labourGst ?? '—'}</Text>
      <Text style={style('finalAmount')}>{values.finalAmount}</Text>
    </View>
  );
}

function TowerTable({ section, cols }) {
  const priced = cols === PRICED_COLS;
  const [first, ...rest] = section.rows;
  const meta = [estimationLabel(section), plural(section.rows.length, 'line item')].filter(Boolean).join(' · ');
  return (
    <View style={s.section} wrap>
      {/* Heading + table header + first row never split, so a heading is never left alone at a page end */}
      <View wrap={false}>
        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>{section.towerName}</Text>
          <Text style={s.sectionMeta}>{meta}</Text>
        </View>
        <View style={s.thRow}>
          {cols.map((c) => (
            <Text key={c.key} style={[s.th, { width: c.width, textAlign: c.align }]}>
              {c.label}
            </Text>
          ))}
        </View>
        {first && <TowerRow r={first} i={0} cols={cols} />}
      </View>

      {rest.map((r, i) => (
        <TowerRow key={r.key} r={r} i={i + 1} cols={cols} />
      ))}

      {priced ? (
        <>
          <MoneyRow
            shade
            bold
            label={`${section.towerName} materials · ${plural(section.rows.length, 'line item')}`}
            values={{
              taxable: amount(section.totals.materialTaxable),
              gstAmount: amount(section.totals.materialGst),
              labour: amount(section.totals.labour),
              labourGst: amount(section.totals.labourGst),
              finalAmount: amount(section.totals.materialFinal),
            }}
          />
          {section.charges.length > 0 && (
            <View wrap={false}>
              <View style={[s.tr, { paddingVertical: 3, paddingHorizontal: 5 }]}>
                <Text style={s.chargesTitle}>ADDITIONAL CHARGES</Text>
              </View>
              {section.charges.map((c, i) => (
                <MoneyRow
                  key={c.key}
                  label={`${i + 1}. ${c.name}${c.remarks ? ` (${c.remarks})` : ''}`}
                  values={{
                    taxable: amount(c.taxable),
                    gstPct: `${c.gstPct}%`,
                    gstAmount: amount(c.gstAmount),
                    finalAmount: amount(c.finalAmount),
                  }}
                />
              ))}
            </View>
          )}
          <MoneyRow
            shade
            bold
            label={`${section.towerName} total${section.charges.length ? ' (incl. additional charges)' : ''}`}
            values={{
              taxable: amount(section.totals.materialTaxable + section.totals.chargesTaxable),
              gstAmount: amount(section.totals.materialGst + section.totals.chargesGst),
              labour: amount(section.totals.labour),
              labourGst: amount(section.totals.labourGst),
              finalAmount: amount(section.totals.final),
            }}
          />
        </>
      ) : (
        <>
      {/* Tower total: line count and quantity by unit (no money) */}
      <View style={s.totalRow} wrap={false}>
        <Text style={s.totalLabel}>
          {section.towerName} total · {plural(section.rows.length, 'line item')}
        </Text>
        <Text style={s.totalVal}>{qtyByUnitText(section.rows) || '—'}</Text>
      </View>

      {/* Additional charges of the tower: names only (client BOQ has no amounts) */}
      {section.charges.length > 0 && (
        <View style={s.chargesBox} wrap={false}>
          <Text style={s.chargesTitle}>ADDITIONAL CHARGES</Text>
          {section.charges.map((c, i) => (
            <Text key={c.key} style={s.chargeLine}>
              {i + 1}. {c.name}
              {c.remarks ? <Text style={s.chargeNote}>  ({c.remarks})</Text> : null}
            </Text>
          ))}
        </View>
      )}
        </>
      )}
    </View>
  );
}

/* Grand summary of a priced BOQ (all sections in scope). */
function GrandSummary({ doc }) {
  const t = doc.totals;
  return (
    <View style={s.summaryBox} wrap={false}>
      {summaryLines(t).map(([label, value]) => (
        <View key={label} style={s.summaryLine}>
          <Text style={{ fontSize: 7.4, color: '#475569' }}>{label}</Text>
          <Text style={{ fontSize: 7.6, fontWeight: 600 }}>{money(value)}</Text>
        </View>
      ))}
      <View style={s.summaryGrand}>
        <Text style={{ fontSize: 8, fontWeight: 700, color: '#FFFFFF' }}>
          {doc.isConsolidated ? 'Grand total (all towers)' : `${doc.scopeName} grand total`}
        </Text>
        <Text style={{ fontSize: 9, fontWeight: 700, color: '#FFFFFF' }}>{money(t.final)}</Text>
      </View>
    </View>
  );
}

/* Master project / legal entity box: { title, subtitle, lines, details: [[label, value]] } (boqData.js). */
function InfoBox({ label, box = {}, divider = false }) {
  return (
    <View style={divider ? [s.infoCell, s.infoCellDivider] : s.infoCell}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoName}>{dash(box.title)}</Text>
      {box.subtitle ? <Text style={[s.infoText, { fontWeight: 600 }]}>{box.subtitle}</Text> : null}
      {(box.lines || []).map((line) => (
        <Text key={line} style={s.infoText}>{line}</Text>
      ))}
      {(box.details || []).length > 0 && (
        <View style={{ marginTop: 4 }}>
          {box.details.map(([k, v]) => (
            <View key={k} style={s.kv}>
              <Text style={s.kvKey}>{k}</Text>
              <Text style={s.kvVal}>{v}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/* ======================================================================
   The PDF document (Client View only). `doc` comes from buildBOQDocData().
   ====================================================================== */
export function BOQPdfDocument({ doc }) {
  const { company, prospect, sections } = doc;
  const refNo = prospect.boqRefNo || prospect.code || '';
  const contact = companyContactParts(company);
  const cols = colsFor(doc);

  return (
    <Document title={`BOQ ${refNo}${doc.priced ? ' (Internal)' : ''}`.trim()} author={company.name}>
      <Page size="A4" orientation={doc.priced ? 'landscape' : 'portrait'} style={s.page}>
        {/* 1. Header */}
        <View style={s.header}>
          <View style={s.brand}>
            <LogoMark url={company.logoUrl} />
            <View>
              <Text style={s.companyName}>{company.name}</Text>
              {company.tagline ? <Text style={s.tagline}>{company.tagline}</Text> : null}
            </View>
          </View>
          <View>
            <Text style={s.docKicker}>{doc.priced ? 'INTERNAL · PRICED · CONFIDENTIAL' : 'TECHNICAL · UNPRICED'}</Text>
            <Text style={s.docTitle}>BILL OF QUANTITIES (BOQ)</Text>
          </View>
        </View>
        <View style={s.ruleThick} />
        {contact.length > 0 && (
          <View style={s.contactStrip}>
            {contact.map((part) => (
              <Text key={part} style={s.contactText}>{part}</Text>
            ))}
          </View>
        )}

        {/* 2. Three info boxes: Master project (prospect) | Legal entity (prospect project) | Tower details */}
        <View style={s.infoRow} wrap={false}>
          {/* <InfoBox label="MASTER PROJECT" box={prospect.masterProject} /> */}
          <InfoBox label="PARTY DETAILS" box={prospect.legalEntity} divider />

          <View style={[s.infoCell, s.infoCellDivider]}>
            <Text style={s.infoLabel}>TOWER DETAILS</Text>
            <Text style={[s.infoName, { fontSize: 8.5 }]}>
              {doc.isConsolidated ? `All Towers (${sections.length})` : doc.scopeName}
            </Text>
            {sections.map((sec) => (
              <View key={sec.towerId} style={s.towerLine}>
                <Text style={s.kvKey}>{sec.towerName}</Text>
                <Text style={[s.kvVal, { fontWeight: 400 }]}>
                  {[estimationLabel(sec), plural(sec.rows.length, 'item')].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ))}
            <View style={{ marginTop: 4 }}>
              {[
                ['BOQ ref. no.', refNo],
                ['Date', doc.date],
                
              ].map(([k, v]) => (
                <View key={k} style={s.kv}>
                  <Text style={s.kvKey}>{k}</Text>
                  <Text style={s.kvVal}>{dash(v)}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* 3. One table per tower */}
        {sections.map((sec) => (
          <TowerTable key={sec.towerId} section={sec} cols={cols} />
        ))}

        {/* Internal BOQ: grand summary of every tower in scope */}
        {doc.priced && <GrandSummary doc={doc} />}

        {/* 4. Notes + signatory */}
        <View style={s.signOff} wrap={false}>
          <View style={{ maxWidth: '60%' }}>
            <Text style={[s.infoLabel, { marginBottom: 4 }]}>NOTES</Text>
            <Text style={s.notes}>Quantities are as per the approved drawings and floor mapping.</Text>
            {doc.priced ? (
              <>
                <Text style={s.notes}>Final = Amount + GST + Labour & installation + GST on labour & installation.</Text>
                <Text style={s.notes}>Internal costing document. Not to be shared with the client.</Text>
              </>
            ) : (
              <>
                <Text style={s.notes}>Makes and models are indicative; equivalents may be proposed for approval.</Text>
                <Text style={s.notes}>Commercial terms and pricing are shared separately in the quotation.</Text>
              </>
            )}
          </View>
          <View style={s.signBox}>
            <Text style={{ fontSize: 7.5, color: '#475569' }}>For {company.name}</Text>
            <View style={s.signLine} />
            <Text style={{ fontSize: 7.5, fontWeight: 700 }}>Authorized Signatory</Text>
          </View>
        </View>

        {/* Page footer on every page */}
        <View style={s.footer} fixed>
          <Text>{[refNo, prospect.name].filter(Boolean).join(' · ')}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/* ======================================================================
   Preview modal: navy bar with Close / Download PDF / Print document,
   then the live A4 preview.
   ====================================================================== */
export default function BOQInvoice({ open, onClose, doc }) {
  const [busy, setBusy] = useState(null); // 'print' | 'download' | null
  const [error, setError] = useState('');
  // Re-create the document only when the data changes.
  const pdfElement = useMemo(() => (doc ? <BOQPdfDocument doc={doc} /> : null), [doc]);

  if (!open || !doc) return null;

  const makeBlob = () => pdf(pdfElement).toBlob();

  const handleDownload = async () => {
    setBusy('download');
    setError('');
    try {
      const url = URL.createObjectURL(await makeBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = boqFileName(doc, 'pdf');
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      console.error('BOQ PDF download failed', e);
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
      console.error('BOQ print failed', e);
      setError('Could not prepare the document for printing. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="BOQ preview">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 overflow-hidden">
        {/* Navy preview bar */}
        <div className="flex flex-col gap-3 rounded-xl bg-[#0F2942] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">BOQ preview</h2>
            <p className="text-xs text-slate-300">
              {doc.priced ? 'Internal BOQ (with pricing, GST and labour)' : 'Client BOQ (unpriced)'} · {doc.scopeName} · {doc.lineCount} line items · Review before printing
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

        {/* Live A4 preview */}
        <div className="min-h-0 flex-1 overflow-hidden rounded-xl bg-white">
          <PDFViewer width="100%" height="100%" showToolbar={false} style={{ border: 0 }}>
            {pdfElement}
          </PDFViewer>
        </div>
      </div>
    </div>
  );
}
