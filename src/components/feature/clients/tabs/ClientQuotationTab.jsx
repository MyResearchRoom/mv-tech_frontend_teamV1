import { FileText } from 'lucide-react';

import ProspectQuotationDetails from '@/components/feature/prospects/ProspectQuotation/ProspectQuotationDetails';
import { formatDate, formatINR, getMockApprovedQuotation } from '@/data/clientsData';

// The quotation the client approved: the same view as the prospect's Quotation details page.
export default function ClientQuotationTab({ client = {} }) {
  const quotation = getMockApprovedQuotation(client);
  const source = client.source || {};

  if (quotation) return <ProspectQuotationDetails quotation={quotation} />;

  // Demo clients without full quotation data: show the reference only.
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
          <FileText size={17} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{source.quotationCode || '—'}</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Approved on {formatDate(source.quotationApprovedOn)} · {formatINR(source.approvedValue)} · {source.boqRef || '—'}
          </p>
          <p className="mt-2 text-[11px] text-slate-400">The full quotation will load here once the quotation API is connected.</p>
        </div>
      </div>
    </div>
  );
}
