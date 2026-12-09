import { useMemo, useState } from 'react';
import { Printer, FileSpreadsheet, Loader2 } from 'lucide-react';
import BOQInvoice from './BOQInvoice';
import { buildBOQDocData } from '../../../utils/boqDocUtils';
import { exportBOQExcel } from './boqExcelExport';

/**
 * Preview & Print + Download Excel for the active scope (one tower or all towers, tower by tower)
 * and active filters.
 *   priced = true  (Internal View): rate, amount, GST, labour & installation, totals.
 *   priced = false (Client View):   technical BOQ only — quantities, no pricing.
 */
export default function BOQExportActions({ prospect, company, towerSections = [], scopeName, isConsolidated, priced = false }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [error, setError] = useState('');

  const boqDoc = useMemo(
    () => buildBOQDocData({ prospect, company, towerSections, scopeName, isConsolidated, priced }),
    [prospect, company, towerSections, scopeName, isConsolidated, priced],
  );
  const empty = boqDoc.lineCount === 0 && boqDoc.chargeCount === 0;
  const kind = priced ? 'internal BOQ (with pricing, GST and labour)' : 'client BOQ (quantities only, no pricing)';

  const handleExcel = async () => {
    setExcelBusy(true);
    setError('');
    try {
      await exportBOQExcel(boqDoc);
    } catch (e) {
      console.error('BOQ Excel export failed', e);
      setError('Could not create the Excel file. Please try again.');
    } finally {
      setExcelBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          disabled={empty}
          title={`Opens the ${kind}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <Printer className="h-4 w-4" />
          Preview & Print
        </button>
        <button
          type="button"
          onClick={handleExcel}
          disabled={excelBusy || empty}
          title={`Downloads the ${kind}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {excelBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
          Download Excel
        </button>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
            priced ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
          }`}
        >
          {priced ? 'Exports with pricing' : 'Exports quantities only'}
        </span>
      </div>
      {error && <p className="w-full text-xs text-red-700">{error}</p>}

      <BOQInvoice open={previewOpen} onClose={() => setPreviewOpen(false)} doc={boqDoc} />
    </>
  );
}
