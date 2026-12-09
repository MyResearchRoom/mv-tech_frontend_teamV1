// Excel export with the same layout as the BOQ print document:
// header -> 3 info boxes -> one table per tower (with tower total) -> (Internal) grand summary.
//   Client View  (doc.priced = false): technical BOQ — quantities and GST % only, no prices or amounts.
//   Internal View (doc.priced = true): rate, amount, GST, labour & installation with its own
//   GST % and GST amount, final and totals.
// Uses exceljs (loaded on demand) because SheetJS community edition cannot style cells.

import {
  CLIENT_COLUMNS,
  boqFileName,
  plural,
  qtyByUnitText,
  estimationLabel,
  companyContactParts,
  money,
  summaryLines,
  labourGstPctText,
} from '../../../utils/boqDocUtils';

const dash = (value) => (value === undefined || value === null || value === '' ? '—' : value);

const NAVY = 'FF0F2942';
const TABLE_HEAD = 'FF1E3A8A';
const SOFT = 'FFF1F5F9';
const BORDER = 'FFCBD5E1';
const MUTED = 'FF64748B';
const MONEY_FMT = '#,##0.00';

const thin = { style: 'thin', color: { argb: BORDER } };
const boxBorder = { top: thin, left: thin, bottom: thin, right: thin };
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

// Client columns (same as the PDF): #, Material, Brand, HSN Code, Model No., GST %, Labour & Inst. GST %, Quantity, Unit.
const CLIENT_WIDTHS = { sr: 5, material: 36, brand: 16, hsnCode: 12, modelNo: 20, gstPct: 9, labourGstPct: 14, qty: 12, unit: 10 };
const CLIENT_LAYOUT = {
  columns: CLIENT_COLUMNS.map((c) => ({ ...c, width: CLIENT_WIDTHS[c.key] })),
  boxes: [[1, 2], [3, 5], [6, 9]],
};

// Internal columns: client columns + money.
const PRICED_LAYOUT = {
  columns: [
    { key: 'sr', label: '#', width: 5 },
    { key: 'material', label: 'Material', width: 34 },
    { key: 'brand', label: 'Brand', width: 14 },
    { key: 'hsnCode', label: 'HSN Code', width: 11 },
    { key: 'modelNo', label: 'Model No.', width: 16 },
    { key: 'qty', label: 'Quantity', width: 10 },
    { key: 'unit', label: 'Unit', width: 8 },
    { key: 'rate', label: 'Rate (₹)', width: 12, money: true },
    { key: 'taxable', label: 'Amount (₹)', width: 14, money: true },
    { key: 'gstPct', label: 'GST %', width: 8 },
    { key: 'gstAmount', label: 'GST (₹)', width: 12, money: true },
    { key: 'labourRate', label: 'Labour / unit (₹)', width: 14, money: true },
    { key: 'labour', label: 'Labour & inst. (₹)', width: 15, money: true },
    { key: 'labourGstPct', label: 'Labour & inst. GST %', width: 11 },
    { key: 'labourGst', label: 'Labour & inst. GST (₹)', width: 15, money: true },
    { key: 'finalAmount', label: 'Final (₹)', width: 15, money: true },
  ],
  boxes: [[1, 3], [4, 8], [9, 16]],
};

const NUMERIC = new Set(['qty', 'rate', 'taxable', 'gstPct', 'labourGstPct', 'gstAmount', 'labourRate', 'labour', 'labourGst', 'finalAmount']);

/**
 * @param {object} doc result of buildBOQDocData() (same object the PDF uses)
 */
export async function exportBOQExcel(doc) {
  const { default: ExcelJS } = await import('exceljs');
  const { company, prospect, sections } = doc;
  const refNo = prospect.boqRefNo || prospect.code || '';
  const layout = doc.priced ? PRICED_LAYOUT : CLIENT_LAYOUT;
  const COLS = layout.columns;
  const LAST_COL = COLS.length;
  const colIndex = (key) => COLS.findIndex((c) => c.key === key) + 1;

  const wb = new ExcelJS.Workbook();
  wb.creator = company.name;
  const ws = wb.addWorksheet(doc.priced ? 'BOQ (Internal)' : 'BOQ', {
    pageSetup: { paperSize: 9, orientation: doc.priced ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ showGridLines: false }],
  });
  ws.columns = COLS.map((c) => ({ width: c.width }));

  let r = 1;
  const merge = (row, c1, c2) => {
    if (c2 > c1) ws.mergeCells(row, c1, row, c2);
  };
  const headSplit = Math.ceil(LAST_COL / 2);

  /* ---------- 1. Header ---------- */
  merge(r, 1, headSplit - 1);
  Object.assign(ws.getCell(r, 1), { value: company.name, font: { bold: true, size: 16, color: { argb: NAVY } } });
  merge(r, headSplit, LAST_COL);
  Object.assign(ws.getCell(r, headSplit), {
    value: doc.priced ? 'BILL OF QUANTITIES (BOQ) — INTERNAL' : 'BILL OF QUANTITIES (BOQ)',
    font: { bold: true, size: 14, color: { argb: NAVY } },
    alignment: { horizontal: 'right' },
  });
  ws.getRow(r).height = 24;
  r++;
  merge(r, 1, headSplit - 1);
  Object.assign(ws.getCell(r, 1), { value: company.tagline || '', font: { size: 9, color: { argb: MUTED } } });
  merge(r, headSplit, LAST_COL);
  Object.assign(ws.getCell(r, headSplit), {
    value: doc.priced ? 'INTERNAL · PRICED · CONFIDENTIAL' : 'TECHNICAL · UNPRICED',
    font: { size: 8, bold: doc.priced, color: { argb: doc.priced ? 'FFBE123C' : MUTED } },
    alignment: { horizontal: 'right' },
  });
  r++;
  merge(r, 1, LAST_COL);
  Object.assign(ws.getCell(r, 1), {
    value: companyContactParts(company).join('   |   '),
    font: { size: 8, color: { argb: MUTED } },
    alignment: { wrapText: true },
    border: { top: { style: 'medium', color: { argb: NAVY } }, bottom: thin },
  });
  ws.getRow(r).height = 26;
  r += 2;

  /* ---------- 2. Three info boxes ---------- */
  const boxText = (box = {}) =>
    [box.title || '—', box.subtitle, ...(box.lines || []), ...(box.details || []).map(([k, v]) => `${k}: ${v}`)]
      .filter(Boolean)
      .join('\n');

  const [b1, b2, b3] = layout.boxes;
  const boxes = [
    // { title: 'MASTER PROJECT', cols: b1, text: boxText(prospect.masterProject) },
    { title: 'PARTY DETAILS', cols: b2, text: boxText(prospect.legalEntity) },
    {
      title: 'TOWER DETAILS',
      cols: b3,
      text: [
        doc.isConsolidated ? `All Towers (${sections.length})` : doc.scopeName,
        ...sections.map((s) => `${s.towerName}: ${[estimationLabel(s), plural(s.rows.length, 'item')].filter(Boolean).join(' · ')}`),
        `BOQ ref. no.: ${dash(refNo)}`,
        `Date: ${doc.date}`,
       
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];
  boxes.forEach((b) => {
    merge(r, b.cols[0], b.cols[1]);
    Object.assign(ws.getCell(r, b.cols[0]), { value: b.title, font: { bold: true, size: 8, color: { argb: MUTED } }, fill: fill(SOFT), border: boxBorder });
    merge(r + 1, b.cols[0], b.cols[1]);
    Object.assign(ws.getCell(r + 1, b.cols[0]), {
      value: b.text,
      font: { size: 9 },
      alignment: { wrapText: true, vertical: 'top' },
      border: boxBorder,
    });
  });
  ws.getRow(r + 1).height = 15 * Math.max(...boxes.map((b) => b.text.split('\n').length)) + 6;
  r += 3;

  // A totals / charge row on the column grid: label over the columns before Amount, money in its columns.
  const labelEnd = doc.priced ? colIndex('taxable') - 1 : 0;
  const moneyRow = (label, values, { bold = false, shade = false } = {}) => {
    merge(r, 1, labelEnd);
    const row = ws.getRow(r);
    Object.assign(row.getCell(1), { value: label, font: { bold, size: 9 }, alignment: { wrapText: true, vertical: 'middle' } });
    Object.entries(values).forEach(([key, value]) => {
      const c = colIndex(key);
      if (!c) return;
      Object.assign(row.getCell(c), {
        value,
        numFmt: typeof value === 'number' && key !== 'gstPct' ? MONEY_FMT : undefined,
        font: { bold, size: 9 },
        alignment: { horizontal: 'right' },
      });
    });
    for (let c = 1; c <= LAST_COL; c++) {
      row.getCell(c).border = boxBorder;
      if (shade) row.getCell(c).fill = fill(SOFT);
    }
    r++;
  };

  /* ---------- 3. One table per tower ---------- */
  sections.forEach((sec) => {
    merge(r, 1, LAST_COL);
    Object.assign(ws.getCell(r, 1), {
      value: [sec.towerName, estimationLabel(sec), plural(sec.rows.length, 'line item')].filter(Boolean).join('   ·   '),
      font: { bold: true, size: 11, color: { argb: NAVY } },
    });
    ws.getRow(r).height = 20;
    r++;

    const head = ws.getRow(r);
    COLS.forEach((c, i) => {
      Object.assign(head.getCell(i + 1), {
        value: c.label,
        font: { bold: true, size: 9, color: { argb: 'FFFFFFFF' } },
        fill: fill(TABLE_HEAD),
        alignment: { horizontal: NUMERIC.has(c.key) ? 'right' : 'left', vertical: 'middle', wrapText: true },
        border: boxBorder,
      });
    });
    head.height = doc.priced ? 28 : 18;
    r++;

    sec.rows.forEach((row, i) => {
      const excelRow = ws.getRow(r);
      COLS.forEach((c, ci) => {
        const cell = excelRow.getCell(ci + 1);
        let value = c.key === 'sr' ? i + 1 : row[c.key];
        if (c.key === 'gstPct') value = Number(row.gstPct) || 0;
        // text: "18%", "—" (no labour) or "Mixed" (towers use different rates)
        if (c.key === 'labourGstPct') value = labourGstPctText(row);
        cell.value = value ?? '';
        if (c.money) cell.numFmt = MONEY_FMT;
        if (c.key === 'gstPct') cell.numFmt = '0.##"%"';
        cell.border = boxBorder;
        cell.font = { size: 9, bold: c.key === 'material' || c.key === 'qty' || c.key === 'finalAmount' };
        if (NUMERIC.has(c.key)) cell.alignment = { horizontal: 'right' };
      });
      r++;
    });

    if (doc.priced) {
      const t = sec.totals;
      moneyRow(
        `${sec.towerName} materials · ${plural(sec.rows.length, 'line item')} · ${qtyByUnitText(sec.rows) || '—'}`,
        { taxable: t.materialTaxable, gstAmount: t.materialGst, labour: t.labour, labourGst: t.labourGst, finalAmount: t.materialFinal },
        { bold: true, shade: true }
      );
      if (sec.charges.length) {
        merge(r, 1, LAST_COL);
        Object.assign(ws.getCell(r, 1), { value: 'ADDITIONAL CHARGES', font: { bold: true, size: 8, color: { argb: MUTED } }, border: boxBorder });
        r++;
        sec.charges.forEach((charge, i) =>
          moneyRow(`${i + 1}. ${charge.remarks ? `${charge.name} (${charge.remarks})` : charge.name}`, {
            taxable: charge.taxable,
            gstPct: `${charge.gstPct}%`,
            gstAmount: charge.gstAmount,
            finalAmount: charge.finalAmount,
          })
        );
      }
      moneyRow(
        `${sec.towerName} total${sec.charges.length ? ' (incl. additional charges)' : ''}`,
        {
          taxable: t.materialTaxable + t.chargesTaxable,
          gstAmount: t.materialGst + t.chargesGst,
          labour: t.labour,
          labourGst: t.labourGst,
          finalAmount: t.final,
        },
        { bold: true, shade: true }
      );
    } else {
      // Tower total row: line count + quantity by unit
      merge(r, 1, 5);
      merge(r, 6, LAST_COL);
      const tot = ws.getRow(r);
      Object.assign(tot.getCell(1), { value: `${sec.towerName} total · ${plural(sec.rows.length, 'line item')}`, font: { bold: true, size: 9 } });
      Object.assign(tot.getCell(6), { value: qtyByUnitText(sec.rows) || '—', font: { bold: true, size: 9 }, alignment: { horizontal: 'right' } });
      for (let c = 1; c <= LAST_COL; c++) {
        tot.getCell(c).fill = fill(SOFT);
        tot.getCell(c).border = boxBorder;
      }
      r++;

      // Additional charges of the tower: names only (client BOQ has no amounts)
      if (sec.charges.length) {
        merge(r, 1, LAST_COL);
        Object.assign(ws.getCell(r, 1), { value: 'ADDITIONAL CHARGES', font: { bold: true, size: 8, color: { argb: MUTED } }, border: boxBorder });
        r++;
        sec.charges.forEach((charge, i) => {
          merge(r, 2, LAST_COL);
          Object.assign(ws.getCell(r, 1), { value: i + 1, font: { size: 9 }, border: boxBorder });
          Object.assign(ws.getCell(r, 2), {
            value: charge.remarks ? `${charge.name} (${charge.remarks})` : charge.name,
            font: { size: 9 },
            border: boxBorder,
          });
          r++;
        });
      }
    }
    r++;
  });

  /* ---------- 4. Internal: grand summary ---------- */
  if (doc.priced) {
    const valueCol = LAST_COL;
    const labelStart = LAST_COL - 4;
    summaryLines(doc.totals).forEach(([label, value]) => {
      merge(r, labelStart, valueCol - 1);
      Object.assign(ws.getCell(r, labelStart), { value: label, font: { size: 9 }, border: boxBorder });
      Object.assign(ws.getCell(r, valueCol), { value, numFmt: MONEY_FMT, font: { size: 9 }, alignment: { horizontal: 'right' }, border: boxBorder });
      r++;
    });
    merge(r, labelStart, valueCol - 1);
    const grandLabel = doc.isConsolidated ? 'Grand total (all towers)' : `${doc.scopeName} grand total`;
    Object.assign(ws.getCell(r, labelStart), { value: grandLabel, font: { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }, fill: fill(NAVY) });
    Object.assign(ws.getCell(r, valueCol), {
      value: doc.totals.final,
      numFmt: MONEY_FMT,
      font: { bold: true, size: 10, color: { argb: 'FFFFFFFF' } },
      fill: fill(NAVY),
      alignment: { horizontal: 'right' },
    });
    r += 2;
  }

  /* ---------- 5. Notes + signatory ---------- */
  const notes = doc.priced
    ? [
        'Quantities are as per the approved drawings and floor mapping.',
        'Final = Amount + GST + Labour & installation + GST on labour & installation.',
        'Internal costing document. Not to be shared with the client.',
      ]
    : ['Quantities are as per the approved drawings and floor mapping.'];
  const noteEnd = Math.max(4, LAST_COL - 4);
  notes.forEach((note) => {
    merge(r, 1, noteEnd);
    Object.assign(ws.getCell(r, 1), { value: note, font: { size: 8, italic: true, color: { argb: MUTED } } });
    r++;
  });
  r++;
  const signStart = noteEnd + 1;
  merge(r, signStart, LAST_COL);
  Object.assign(ws.getCell(r, signStart), { value: `For ${company.name}`, font: { size: 9 }, alignment: { horizontal: 'right' } });
  r += 2;
  merge(r, signStart, LAST_COL);
  Object.assign(ws.getCell(r, signStart), { value: 'Authorized Signatory', font: { bold: true, size: 9 }, alignment: { horizontal: 'right' }, border: { top: thin } });

  /* ---------- Download ---------- */
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = boqFileName(doc, 'xlsx');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
