// Shared by the BOQ print document (BOQInvoice.jsx) and the Excel export (boqExcelExport.js).
// Client View exports: buildBOQDocData() copies just the client fields of each row (incl. the
// GST % of the material and of labour & installation), so no rate or amount can reach the
// PDF / Excel. Internal View exports pass priced = true.

/* Default company block: only name + tagline are used as a fallback (boqData.js → toBOQCompany).
   The real address, GSTIN and contact come from the prospect's company record. */
export const BOQ_COMPANY = {
  name: 'MV TECH PRODUCTS',
  tagline: 'Fire Safety Systems · Equipment · Projects',
  address: 'Office 402, Meridian Trade Centre, Andheri East, Mumbai — 400069',
  gstin: '27AAMFM4821F1ZK',
  state: 'Maharashtra',
  email: 'accounts@mvtechproducts.in',
  phone: '+91 22 4012 8800',
  logoUrl: null, // e.g. '/logo.png'. When null, a blue flame mark is drawn instead.
};

/* Brand colours from the quotation preview. */
export const BOQ_COLORS = {
  navy: '#0F2942',
  tableHead: '#1E3A8A',
  blue: '#2563EB',
  text: '#0F172A',
  muted: '#64748B',
  border: '#CBD5E1',
  soft: '#F1F5F9',
};

/* The only columns allowed in the PDF and Excel (Client View). */
export const CLIENT_COLUMNS = [
  { key: 'sr', label: '#' },
  { key: 'material', label: 'Material' },
  { key: 'brand', label: 'Brand' },
  { key: 'hsnCode', label: 'HSN Code' },
  { key: 'modelNo', label: 'Model No.' },
  { key: 'gstPct', label: 'GST %' },
  { key: 'labourGstPct', label: 'Labour & Inst. GST %' },
  { key: 'qty', label: 'Quantity' },
  { key: 'unit', label: 'Unit' },
];

const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const qty = (n) => qtyFmt.format(Number(n) || 0);
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function formatDate(d = new Date()) {
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); // 03 Dec 2026
}

/** Quantity totals by unit, e.g. [{ unit: 'Meter', qty: 36 }, { unit: 'Nos', qty: 116 }]. */
export function qtyByUnit(rows) {
  const map = new Map();
  rows.forEach((r) => map.set(r.unit, (map.get(r.unit) || 0) + r.qty));
  return [...map.entries()].map(([unit, q]) => ({ unit, qty: q })).sort((a, b) => a.unit.localeCompare(b.unit));
}
export const qtyByUnitText = (rows) => qtyByUnit(rows).map((t) => `${qty(t.qty)} ${t.unit}`).join(' · ');

/** 18 → "18%" */
export const pctText = (p) => `${qty(p)}%`;

/** Material GST % of a BOQ row (master list GST rate). */
export const gstPctText = (r) => pctText(r.gstPct);

/**
 * Labour & installation GST % of a BOQ row.
 * "—" when the line has no labour, "Mixed" when towers use different rates (labourGstPct = null).
 */
export const labourGstPctText = (r) => {
  if (!r.hasLabour) return '—';
  return r.labourGstPct == null ? 'Mixed' : pctText(r.labourGstPct);
};

/** Whitelist: only Client View fields survive (GST rates yes, amounts never). */
const toClientRow = (r) => ({
  key: r.key,
  material: r.material,
  brand: r.brand,
  hsnCode: r.hsnCode,
  modelNo: r.modelNo,
  gstPct: Number(r.gstPct) || 0,
  labourGstPct: r.labourGstPct == null ? null : Number(r.labourGstPct) || 0,
  hasLabour: Number(r.labour) > 0,
  qty: r.qty,
  unit: r.unit,
});

/** Whitelist for additional charges: the name only, never an amount. */
const toClientCharge = (c) => ({ key: c.key, name: c.name, remarks: c.remarks || '' });

/** "EST-P1-T2-V3 · v3" style label of the estimation a tower section comes from. */
export const estimationLabel = (s) => [s.estimationCode, s.version != null ? `v${s.version}` : ''].filter(Boolean).join(' · ');

/** Company contact strip parts, skipping empty values. */
export const companyContactParts = (company) => [
  company.address,
  [company.gstin && `GSTIN: ${company.gstin}`, company.state].filter(Boolean).join(' · '),
  [company.email, company.phone].filter(Boolean).join(' · '),
].filter(Boolean);

/* ---------- Internal (priced) export: only used when the Internal View asks for it ---------- */

const n2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
const inrFmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 1,23,456.00 (no symbol; table cells) */
export const amount = (n) => inrFmt.format(Number(n) || 0);
/** ₹1,23,456.00 (totals) */
export const money = (n) => `₹${amount(n)}`;

const toPricedRow = (r) => ({
  ...toClientRow(r),
  rate: n2(r.rate),
  taxable: n2(r.taxable),
  gstPct: Number(r.gstPct) || 0,
  gstAmount: n2(r.gstAmount),
  labourRate: n2(r.labourRate),
  labour: n2(r.labour),
  // labourGstPct (number, or null = towers use different rates) comes from toClientRow.
  labourGst: n2(r.labourGst),
  finalAmount: n2(r.finalAmount), // amount + GST + labour + labour GST
});

const toPricedCharge = (c) => ({
  ...toClientCharge(c),
  taxable: n2(c.taxable),
  gstPct: Number(c.gstPct) || 0,
  gstAmount: n2(c.gstAmount),
  finalAmount: n2(c.finalAmount),
});

const sum = (list, key) => n2(list.reduce((a, x) => a + (Number(x[key]) || 0), 0));

/**
 * Money totals of priced rows + charges.
 * final = material amount + material GST + labour & installation + its GST + charges (incl. GST).
 */
export function pricedTotals(rows, charges) {
  const t = {
    materialTaxable: sum(rows, 'taxable'),
    materialGst: sum(rows, 'gstAmount'),
    labour: sum(rows, 'labour'),
    labourGst: sum(rows, 'labourGst'),
    materialFinal: sum(rows, 'finalAmount'),
    chargesTaxable: sum(charges, 'taxable'),
    chargesGst: sum(charges, 'gstAmount'),
    chargesFinal: sum(charges, 'finalAmount'),
  };
  // All GST: on materials, on labour & installation and on additional charges.
  t.gst = n2(t.materialGst + t.labourGst + t.chargesGst);
  t.final = n2(t.materialFinal + t.chargesFinal);
  return t;
}

/** [label, value] lines of the grand summary (Materials … Grand total). */
export const summaryLines = (t, { withCharges = true } = {}) => [
  ['Materials amount', t.materialTaxable],
  ['GST on materials', t.materialGst],
  ['Labour & installation', t.labour],
  ['GST on labour & installation', t.labourGst],
  ...(withCharges && (t.chargesTaxable || t.chargesGst)
    ? [
        ['Additional charges', t.chargesTaxable],
        ['GST on additional charges', t.chargesGst],
      ]
    : []),
];

/**
 * Build the document data used by both the PDF and the Excel export.
 * Client View (default): whitelisted client fields only — no rate, GST, labour or amount.
 * Internal View (priced = true): rates, amounts, GST, labour & installation and totals.
 * @param {object} p
 * @param {object} p.prospect       prospect incl. legalEntity and boqRefNo (boqData.js → toBOQProspect)
 * @param {object} [p.company]      company block (boqData.js → toBOQCompany); defaults to BOQ_COMPANY
 * @param {Array}  p.towerSections  from buildTowerSections() in ProspectBOQTab (respects scope + filters)
 * @param {string} p.scopeName      'Tower A' | 'All Towers (Consolidated)'
 * @param {boolean} p.isConsolidated
 * @param {boolean} [p.priced]      true only from the Internal View
 */
export function buildBOQDocData({ prospect, company, towerSections, scopeName, isConsolidated, priced = false }) {
  const sections = towerSections.map((s) => {
    const rows = s.rows.map(priced ? toPricedRow : toClientRow);
    const charges = (s.charges || []).map(priced ? toPricedCharge : toClientCharge);
    return {
      towerId: s.towerId,
      towerName: s.towerName,
      estimationCode: s.estimationCode || '',
      version: s.version,
      rows,
      charges,
      ...(priced ? { totals: pricedTotals(rows, charges) } : {}),
    };
  });

  return {
    company: company || BOQ_COMPANY,
    prospect,
    scopeName,
    isConsolidated,
    priced,
    date: formatDate(),
    sections,
    lineCount: sections.reduce((a, s) => a + s.rows.length, 0),
    chargeCount: sections.reduce((a, s) => a + s.charges.length, 0),
    ...(priced
      ? {
          totals: pricedTotals(
            sections.flatMap((s) => s.rows),
            sections.flatMap((s) => s.charges)
          ),
        }
      : {}),
  };
}

export function boqFileName(doc, ext) {
  const part = (s) => String(s).replace(/[^a-z0-9-]+/gi, '_').replace(/^_|_$/g, '');
  const scope = doc.isConsolidated ? 'All_Towers' : part(doc.scopeName);
  const kind = doc.priced ? 'Internal' : 'Client';
  return `BOQ_${kind}_${part(doc.prospect.code || doc.prospect.name || 'Prospect')}_${scope}_${new Date().toISOString().slice(0, 10)}.${ext}`;
}
