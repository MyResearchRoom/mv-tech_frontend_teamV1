import { useEffect, useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';

import QuotationService, { getQuotationErrorMessage } from '@/services/quotationService';
import ProspectEstimationService from '@/services/prospectEstimationService';
import CompanyService from '@/services/companyService';
import QuotationInvoice from '@/pdf/Prospect/Quotations/QuotationInvoice';
import { toBOQCompany } from '../prospectBOQ/boqData';
import { fromQuotationItems, toQuotationBoq } from './ProspectQuotationDetails';
import { buildQuotationPdf } from './quotationPdfData';

/**
 * Print / download one quotation from the list without opening its details:
 * loads the quotation, its BOQ lines (its own lines, or its reference BOQ's for an
 * older quotation) and the company block, then shows the same QuotationInvoice
 * preview as the details page (Download PDF, Print).
 */
export default function QuotationPdfPreview({ quotationId, prospect, onClose }) {
  const [state, setState] = useState({ loading: true, error: '', quotation: null, boq: null });
  const [company, setCompany] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ loading: true, error: '', quotation: null, boq: null });

    (async () => {
      const quotation = await QuotationService.getById(quotationId);
      const towerName = quotation.tower?.name || '';
      const boq = quotation.items?.length
        ? fromQuotationItems(quotation.items, towerName)
        : quotation.estimation?.id
          ? toQuotationBoq(await ProspectEstimationService.getItems(quotation.estimation.id), towerName)
          : { lines: [], charges: [] };
      if (!boq.lines.length && !boq.charges.length) {
        throw new Error(`${quotation.quotationCode} has no BOQ items to print.`);
      }
      return { quotation, boq };
    })()
      .then(({ quotation, boq }) => active && setState({ loading: false, error: '', quotation, boq }))
      .catch(
        (error) =>
          active && setState({ loading: false, error: getQuotationErrorMessage(error, 'Unable to prepare the quotation.'), quotation: null, boq: null })
      );

    return () => {
      active = false;
    };
  }, [quotationId, retry]);

  // Company details for the PDF header; a failure keeps the name-only block.
  const companyId = prospect?.companyId ?? prospect?.company?.id ?? null;
  useEffect(() => {
    if (!companyId) return undefined;
    let active = true;
    CompanyService.getCompanyDetailsById(companyId)
      .then((record) => active && setCompany(record))
      .catch((error) => console.error('Quotation PDF company details error:', error));
    return () => {
      active = false;
    };
  }, [companyId]);

  const doc = useMemo(
    () =>
      state.quotation
        ? buildQuotationPdf({ quotation: state.quotation, boq: state.boq, prospect, company: toBOQCompany(company) })
        : null,
    [state.quotation, state.boq, prospect, company]
  );

  if (doc) return <QuotationInvoice open onClose={onClose} doc={doc} />;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true" aria-label="Preparing quotation">
      <div className="w-full max-w-sm rounded-xl bg-white p-5 text-center shadow-xl">
        {state.loading ? (
          <>
            <Loader2 size={22} className="mx-auto animate-spin text-brand-600" />
            <p className="mt-3 text-sm font-semibold text-slate-800">Preparing the quotation…</p>
            <p className="mt-1 text-xs text-slate-500">Loading its items for the PDF.</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X size={13} /> Cancel
            </button>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-slate-800">Can't print this quotation</p>
            <p className="mt-1 text-xs text-red-600">{state.error}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setRetry((n) => n + 1)}
                className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
