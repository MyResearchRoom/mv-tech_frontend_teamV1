import * as XLSX from 'xlsx';

import { ITEM_MASTER_EXCEL_COLUMNS } from '@/utils/downloadItemMasterExcel';

// The backend import only reads .xlsx files.
export const ITEM_MASTER_UPLOAD_ACCEPT = '.xlsx';
export const MAX_UPLOAD_SIZE_MB = 5;
export const MAX_UPLOAD_ROWS = 1000;

const SHEET_NAME = 'Item Master';

// "Product Name *" and "product name" both match "Product Name".
const normalizeHeader = (value) =>
  String(value ?? '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const toText = (value) => String(value ?? '').trim();

/**
 * Reads an uploaded Item Master Excel file (the downloaded template, filled in).
 *
 * Returns { rows, errors }
 *  rows    valid records: { rowNumber, productName, hsnCode, productCategory,
 *          gstRate, unit, brand, itemGroup, itemType, modelNumber,
 *          labourAndInstallationCharges, gstForLabourAndInstallationCharges }
 *  errors  [{ rowNumber, messages: [...] }] for rows that need fixing
 *
 * Throws an Error for problems with the whole file (wrong type, too big,
 * missing columns, no data).
 */
export const parseItemMasterExcel = async (file) => {
  if (!file) throw new Error('Please choose an Excel file.');

  if (!/\.xlsx$/i.test(file.name)) {
    throw new Error('Please upload an Excel file in .xlsx format.');
  }

  if (file.size > MAX_UPLOAD_SIZE_MB * 1024 * 1024) {
    throw new Error(`The Excel file must be ${MAX_UPLOAD_SIZE_MB} MB or smaller.`);
  }

  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheetName = workbook.SheetNames.includes(SHEET_NAME)
    ? SHEET_NAME
    : workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  if (!sheet) throw new Error('The Excel file has no sheets.');

  // Each row as an array of cell values; the first row is the header.
  const [headerRow = [], ...dataRows] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  // Find the column index for every template column.
  const headers = headerRow.map(normalizeHeader);
  const columnIndex = {};
  const missingColumns = [];

  ITEM_MASTER_EXCEL_COLUMNS.forEach(({ header, key, optional }) => {
    const index = headers.indexOf(normalizeHeader(header));
    if (index === -1) {
      if (!optional) missingColumns.push(header.replace(/\s*\*$/, ''));
    } else columnIndex[key] = index;
  });

  if (missingColumns.length) {
    throw new Error(
      `These columns are missing: ${missingColumns.join(', ')}. Please use the downloaded template.`
    );
  }

  const filledRows = dataRows
    .map((cells, index) => ({ cells, rowNumber: index + 2 })) // row 1 is the header
    .filter(({ cells }) => cells.some((cell) => toText(cell) !== ''));

  if (!filledRows.length) {
    throw new Error('The Excel file has no data rows.');
  }

  if (filledRows.length > MAX_UPLOAD_ROWS) {
    throw new Error(`You can upload at most ${MAX_UPLOAD_ROWS} rows at a time.`);
  }

  const rows = [];
  const errors = [];

  filledRows.forEach(({ cells, rowNumber }) => {
    const cell = (key) => (columnIndex[key] === undefined ? '' : cells[columnIndex[key]]);
    const gstText = toText(cell('gstRate')).replace('%', '');
    // labour & installation: empty -> 0
    const numberOrZero = (key, strip) => {
      const text = toText(cell(key)).replace(strip, '');
      return text === '' ? 0 : Number(text);
    };

    const record = {
      rowNumber,
      productName: toText(cell('productName')),
      hsnCode: toText(cell('hsnCode')),
      productCategory: toText(cell('productCategory')),
      gstRate: gstText === '' ? '' : Number(gstText),
      unit: toText(cell('unit')),
      brand: toText(cell('brand')),
      itemGroup: toText(cell('itemGroup')),
      itemType: toText(cell('itemType')),
      modelNumber: toText(cell('modelNumber')),
      labourAndInstallationCharges: numberOrZero('labourAndInstallationCharges', /[₹,\s]/g),
      gstForLabourAndInstallationCharges: numberOrZero('gstForLabourAndInstallationCharges', '%'),
    };

    const messages = [];

    if (record.productName.length < 2) {
      messages.push('Product Name must contain at least 2 characters.');
    }
    if (!/^[0-9]{4,8}$/.test(record.hsnCode)) {
      messages.push('HSN Code must be 4 to 8 digits.');
    }
    if (
      record.gstRate === '' ||
      !Number.isFinite(record.gstRate) ||
      record.gstRate < 0 ||
      record.gstRate > 100
    ) {
      messages.push('GST Rate must be a number from 0 to 100.');
    }
    if (!record.unit) {
      messages.push('Unit is required.');
    }
    if (
      !Number.isFinite(record.labourAndInstallationCharges) ||
      record.labourAndInstallationCharges < 0
    ) {
      messages.push('Labour & Installation Charges must be 0 or more.');
    }
    if (
      !Number.isFinite(record.gstForLabourAndInstallationCharges) ||
      record.gstForLabourAndInstallationCharges < 0 ||
      record.gstForLabourAndInstallationCharges > 100
    ) {
      messages.push('GST for Labour & Installation must be a number from 0 to 100.');
    }
    if (!record.brand) {
      messages.push('Brand is required.');
    }

    if (messages.length) errors.push({ rowNumber, messages });
    else rows.push(record);
  });

  return { rows, errors };
};

export default parseItemMasterExcel;