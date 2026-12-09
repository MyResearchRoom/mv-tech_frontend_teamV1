import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useDispatch } from 'react-redux';

import { showToast } from '@/store/slices/uiSlice';
import { cn } from '@/utils/helpers';
import { downloadItemMasterExcel } from '@/utils/downloadItemMasterExcel';
import {
  ITEM_MASTER_UPLOAD_ACCEPT,
  MAX_UPLOAD_ROWS,
  MAX_UPLOAD_SIZE_MB,
  parseItemMasterExcel,
} from '@/utils/parseItemMasterExcel';

const formatGstRate = (rate) =>
  rate === '' || rate === null || rate === undefined ? '—' : `${Number(rate)}%`;

const formatFileSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function Section({ number, title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-semibold text-white">
          {number}
        </span>

        <div>
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
      </div>

      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

function SummaryCard({ label, value, tone = 'slate' }) {
  const tones = {
    slate: 'border-slate-200 bg-slate-50 text-slate-700',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    red: 'border-rose-200 bg-rose-50 text-rose-700',
  };

  return (
    <div className={cn('rounded-lg border px-3 py-2.5', tones[tone])}>
      <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}

/**
 * Bulk upload of Item Master records from the Excel template.
 *
 * Choosing a file only reads it and shows a preview. Nothing is saved until the
 * user clicks Submit, which passes the file to onSubmit (bulk-add API).
 * The API saves all rows or none, so Submit is disabled while any row has errors.
 *
 * Props
 *  open      default true (the parent mounts it only when needed)
 *  onSubmit  (file, rows) => Promise; the parent uploads the file
 *  onClose   () => void
 */
export default function UploadExcelModal({ open = true, onSubmit, onClose }) {
  const dispatch = useDispatch();
  const fileInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null); // { rows, errors }
  const [isReading, setIsReading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setResult(null);
    setIsReading(false);
    setIsSubmitting(false);
    setIsDragging(false);
  }, [open]);

  if (!open) return null;

  const notifyError = (message) => dispatch(showToast({ type: 'error', message }));

  const busy = isReading || isSubmitting;
  const rows = result?.rows || [];
  const errors = result?.errors || [];
  const canSubmit = rows.length > 0 && errors.length === 0 && !busy;

  // Reads the chosen file straight away so the user sees a preview before submitting.
  const handleFile = async (selectedFile) => {
    if (!selectedFile || busy) return;

    setFile(selectedFile);
    setResult(null);

    try {
      setIsReading(true);
      setResult(await parseItemMasterExcel(selectedFile));
    } catch (readError) {
      setFile(null);
      notifyError(readError?.message || 'Unable to read the Excel file.');
    } finally {
      setIsReading(false);
    }
  };

  const handleInputChange = (event) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = ''; // allow choosing the same file again
    handleFile(selectedFile);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    handleFile(event.dataTransfer.files?.[0]);
  };

  const clearFile = () => {
    setFile(null);
    setResult(null);
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadItemMasterExcel();
    } catch (downloadError) {
      notifyError(downloadError?.message || 'Unable to download the template.');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!file) {
      notifyError('Please choose an Excel file to upload.');
      return;
    }

    if (errors.length) {
      notifyError('Fix the rows with errors in the Excel file and upload it again.');
      return;
    }

    if (!rows.length) {
      notifyError('There are no valid rows to submit. Please fix the errors and upload again.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit?.(file, rows);
      onClose?.();
    } catch (submitError) {
      // Row errors from the API: [{ row, errors: [...] }]
      const apiErrors = submitError?.response?.data?.errors;
      if (Array.isArray(apiErrors) && apiErrors.length) {
        const failedRows = new Set(apiErrors.map((rowError) => rowError.row));
        setResult({
          rows: rows.filter((row) => !failedRows.has(row.rowNumber)),
          errors: apiErrors.map((rowError) => ({
            rowNumber: rowError.row,
            messages: Array.isArray(rowError.errors) ? rowError.errors : [String(rowError.errors)],
          })),
        });
      }

      notifyError(
        submitError?.response?.data?.message ||
          submitError?.message ||
          'Unable to upload item master records.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-excel-modal-title"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">
              ITEM MASTER
            </p>

            <h1
              id="upload-excel-modal-title"
              className="mt-1 text-xl font-semibold text-slate-900"
            >
              Upload Excel
            </h1>

            <p className="mt-1 text-xs text-slate-500">
              Add multiple items at once from the Item Master Excel template.
            </p>
          </div>

          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Section 1 */}
            <Section
              number="1"
              title="Excel File"
              subtitle="Fill the downloaded template and upload it here."
            >
              {!file ? (
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={cn(
                    'rounded-xl border border-dashed p-6 transition',
                    isDragging
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-slate-300 bg-slate-50'
                  )}
                >
                  <div className="flex flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <UploadCloud size={24} />
                    </div>

                    <h3 className="text-sm font-semibold text-slate-800">
                      Drag and drop your Excel file here
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Supported format: .xlsx (up to {MAX_UPLOAD_SIZE_MB} MB,{' '}
                      {MAX_UPLOAD_ROWS} rows)
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-700"
                      >
                        <FileUp size={15} />
                        Choose File
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadTemplate}
                        className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 bg-white px-4 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
                      >
                        <Download size={15} />
                        Download Template
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <FileSpreadsheet size={20} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatFileSize(file.size)}
                        {isReading && ' · Reading file...'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={busy}
                      title="Choose another file"
                      className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
                    >
                      <RefreshCw size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={clearFile}
                      disabled={busy}
                      title="Remove file"
                      className="rounded-md p-1.5 text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept={ITEM_MASTER_UPLOAD_ACCEPT}
                onChange={handleInputChange}
                className="hidden"
              />
            </Section>

            {/* Section 2 */}
            {result && (
              <Section
                number="2"
                title="Preview"
                subtitle="Check the rows before submitting. All rows must be valid to upload."
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <SummaryCard label="Rows in file" value={rows.length + errors.length} />
                  <SummaryCard label="Ready to add" value={rows.length} tone="green" />
                  <SummaryCard
                    label="With errors"
                    value={errors.length}
                    tone={errors.length ? 'red' : 'slate'}
                  />
                </div>

                {errors.length > 0 && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
                      <AlertTriangle size={16} />
                      {errors.length} row(s) have errors. Fix them in the file and upload it again.
                    </div>

                    <ul className="thin-scroll mt-2 max-h-36 space-y-1 overflow-y-auto pl-6 text-xs text-rose-700">
                      {errors.map((rowError) => (
                        <li key={rowError.rowNumber}>
                          <span className="font-semibold">Row {rowError.rowNumber}:</span>{' '}
                          {rowError.messages.join(' ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {rows.length > 0 ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <div className="flex items-center gap-2 border-b border-slate-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 size={15} />
                      {rows.length} row(s) ready to add
                    </div>

                    <div className="thin-scroll max-h-72 overflow-auto">
                      <table className="w-full min-w-[720px] text-left">
                        <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="w-14 px-3 py-2.5">Row</th>
                            <th className="px-3 py-2.5">Product Name</th>
                            <th className="px-3 py-2.5">HSN Code</th>
                            <th className="px-3 py-2.5">Category</th>
                            <th className="px-3 py-2.5">GST Rate</th>
                            <th className="px-3 py-2.5">Unit</th>
                            <th className="px-3 py-2.5">Brand</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                          {rows.map((row) => (
                            <tr key={row.rowNumber} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-slate-400">{row.rowNumber}</td>
                              <td className="max-w-[220px] truncate px-3 py-2 font-medium text-slate-800">
                                {row.productName}
                              </td>
                              <td className="px-3 py-2">{row.hsnCode}</td>
                              <td className="max-w-[160px] truncate px-3 py-2">
                                {row.productCategory || '—'}
                              </td>
                              <td className="px-3 py-2">{formatGstRate(row.gstRate)}</td>
                              <td className="px-3 py-2">{row.unit}</td>
                              <td className="px-3 py-2">{row.brand || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-500">
                    No valid rows found. Fix the errors in the Excel file and upload it again.
                  </div>
                )}
              </Section>
            )}
          </div>

          {/* Footer */}
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            <p className="text-[11px] text-slate-500">
              {!result
                ? 'Nothing is saved until you click Submit.'
                : errors.length
                  ? 'Nothing will be saved until every row is valid.'
                  : `${rows.length} item(s) will be added when you submit.`}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={!canSubmit}
                className="flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <FileUp size={16} />
                {isSubmitting
                  ? 'Submitting...'
                  : rows.length
                    ? `Submit ${rows.length} Item${rows.length > 1 ? 's' : ''}`
                    : 'Submit'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}