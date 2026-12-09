import { useMemo, useState } from 'react';
import { Building2, Eye, FileText } from 'lucide-react';

import { formatProjectDate, formatProjectINR } from '@/data/projectsData';
import { toPdfParty } from '@/components/feature/clients/tabs/ClientQuotationTab';
import { QuotationDetailsView } from '@/components/feature/prospects/ProspectQuotation/ProspectQuotationTab';

const periodText = (value, unit) =>
  value && unit ? `${value} ${String(unit).toLowerCase()}` : '—';

function Detail({ label, value }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 break-words text-xs font-semibold text-slate-800">{value || '—'}</p>
    </div>
  );
}

// The project's approved (accepted) quotation, viewed read-only here in the tab.
export default function ProjectQuotationTab({ project }) {
  const quotation = project?.sourceQuotation;
  const [viewingId, setViewingId] = useState(null);
  const pdfParty = useMemo(
    () => toPdfParty(project?.clientRecord || {}, { project: { name: project?.name } }),
    [project]
  );

  if (viewingId) {
    return (
      <QuotationDetailsView
        quotationId={viewingId}
        prospect={pdfParty}
        onOpenRevision={setViewingId}
        onBack={() => setViewingId(null)}
      />
    );
  }

  if (!quotation?.id) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
        <FileText size={28} className="mx-auto text-slate-300" />
        <p className="mt-3 text-sm font-semibold text-slate-700">No approved quotation</p>
        <p className="mt-1 text-xs text-slate-500">This project was not created from an accepted quotation.</p>
      </div>
    );
  }

  const openQuotation = () => setViewingId(quotation.id);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-800">Approved quotation</h2>
          <p className="mt-1 text-xs text-slate-500">The accepted quotation this project was created from.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {project.sourceTower?.towerName && (
            <span className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              <Building2 size={14} /> {project.sourceTower.towerName}
            </span>
          )}
          <button
            type="button"
            onClick={openQuotation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            <Eye size={14} /> View quotation
          </button>
        </div>
      </div>

      <div className="p-4">
        <button type="button" onClick={openQuotation} className="text-sm font-semibold text-brand-600 hover:underline">
          {quotation.quotationCode}
        </button>
        {quotation.title && <p className="mt-0.5 text-xs text-slate-500">{quotation.title}</p>}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Detail label="Approved value" value={formatProjectINR(quotation.grandTotal)} />
          <Detail label="Quotation date" value={formatProjectDate(quotation.quotationDate)} />
          <Detail label="Approved on" value={formatProjectDate(quotation.acceptedAt)} />
          <Detail label="Delivery" value={periodText(quotation.deliveryPeriodValue, quotation.deliveryPeriodUnit)} />
          <Detail label="Execution" value={periodText(quotation.executionPeriodValue, quotation.executionPeriodUnit)} />
        </div>
      </div>
    </section>
  );
}
