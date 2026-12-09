import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Eye, FileText } from 'lucide-react';

import { ROUTES } from '@/constants/routePaths';
import { formatDate, formatINR } from '@/data/clientsData';
import ClientService from '@/services/clientService';
import { QuotationDetailsView } from '@/components/feature/prospects/ProspectQuotation/ProspectQuotationTab';

const periodText = (value, unit) =>
  value && unit ? `${value} ${String(unit).toLowerCase()}` : '—';

// Client → the prospect-shaped record the quotation PDF reads ("Quotation to" block, company header).
// Also used by a project's Quotation tab.
export const toPdfParty = (client = {}, quotation) => ({
  companyName: client.name,
  companyId: client.companyId,
  registeredAddress: client.location,
  city: client.city,
  state: client.state,
  pinCode: client.pinCode,
  project: {
    projectName: quotation?.project?.name || client.source?.projectName || '',
    projectLocation: client.location || client.city || '',
    gstin: client.gstin || '',
  },
});

function SummaryTile({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-bold text-slate-800">{value}</p>
    </div>
  );
}

function ViewButton({ onClick, compact = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="View quotation"
      className={`inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 font-semibold text-blue-700 transition hover:bg-blue-100 ${
        compact ? 'h-8 w-8 justify-center' : 'px-3 py-1.5 text-xs'
      }`}
    >
      <Eye size={compact ? 15 : 14} />
      {!compact && 'View quotation'}
    </button>
  );
}

// The approved (accepted) quotation of each of the client's projects.
export default function ClientQuotationTab({ client = {} }) {
  const navigate = useNavigate();
  const [quotations, setQuotations] = useState([]);
  const [summary, setSummary] = useState({ count: 0, totalValue: 0 });
  const [loading, setLoading] = useState(Boolean(client.id));
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!client.id) return undefined;
    let isCurrent = true;
    setLoading(true);
    setError('');
    ClientService.getClientQuotations(client.id)
      .then((result) => {
        if (!isCurrent) return;
        setQuotations(result.quotations);
        setSummary(result.summary);
      })
      .catch((requestError) => {
        if (!isCurrent) return;
        setQuotations([]);
        setError(requestError.response?.data?.message || requestError.message || 'Unable to load the approved quotations.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [client.id, retry]);

  // The quotation opened with View: shown here in the tab, read-only.
  const [viewingId, setViewingId] = useState(null);
  const openQuotation = useCallback((quotation) => setViewingId(quotation.id), []);
  const viewing = quotations.find((quotation) => quotation.id === viewingId);
  const pdfParty = useMemo(() => toPdfParty(client, viewing), [client, viewing]);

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

  if (loading) {
    return (
      <div className="animate-pulse space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="h-4 w-48 rounded bg-slate-200" />
        <div className="h-24 rounded bg-slate-100" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p role="alert" className="text-sm text-amber-800">{error}</p>
        <button
          type="button"
          onClick={() => setRetry((count) => count + 1)}
          className="mt-3 text-xs font-semibold text-amber-900 underline underline-offset-2"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!quotations.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
        <FileText size={28} className="mx-auto text-slate-300" />
        <p className="mt-3 text-sm font-semibold text-slate-700">No approved quotations</p>
        <p className="mt-1 text-xs text-slate-500">
          A project&apos;s approved quotation appears here once its tower is converted.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryTile label="Approved quotations" value={summary.count} />
        <SummaryTile label="Total approved value" value={formatINR(summary.totalValue)} />
        <SummaryTile label="Latest approval" value={formatDate(quotations[0]?.acceptedAt)} />
      </div>

      {/* Desktop: table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block">
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Quotation</th>
              <th className="px-4 py-3 font-semibold">Project / Tower</th>
              <th className="px-4 py-3 font-semibold">Approved On</th>
              <th className="px-4 py-3 font-semibold">Delivery</th>
              <th className="px-4 py-3 font-semibold">BOQ</th>
              <th className="px-4 py-3 text-right font-semibold">Approved Value</th>
              <th className="px-4 py-3 text-center font-semibold">View</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {quotations.map((quotation) => (
              <tr key={quotation.id} className="text-slate-700">
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => openQuotation(quotation)}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    {quotation.quotationCode}
                  </button>
                  <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-slate-500" title={quotation.title}>
                    {quotation.title}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => navigate(ROUTES.PROJECT_DETAILS.replace(':id', encodeURIComponent(quotation.project.id)))}
                    className="font-medium text-slate-800 hover:text-brand-700 hover:underline"
                  >
                    {quotation.project?.code}
                  </button>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                    <Building2 size={11} /> {quotation.tower?.towerName || '—'}
                  </p>
                </td>
                <td className="px-4 py-3">
                  {formatDate(quotation.acceptedAt)}
                  {quotation.accepter?.name && (
                    <p className="mt-0.5 text-[11px] text-slate-400">by {quotation.accepter.name}</p>
                  )}
                </td>
                <td className="px-4 py-3">{periodText(quotation.deliveryPeriodValue, quotation.deliveryPeriodUnit)}</td>
                <td className="px-4 py-3 text-slate-500">{quotation.estimationCode || '—'}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatINR(quotation.grandTotal)}</td>
                <td className="px-4 py-3 text-center">
                  <ViewButton compact onClick={() => openQuotation(quotation)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile and tablet: cards */}
      <div className="space-y-3 lg:hidden">
        {quotations.map((quotation) => (
          <article key={quotation.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-brand-600">{quotation.quotationCode}</p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{quotation.title}</p>
              </div>
              <p className="whitespace-nowrap text-sm font-bold text-slate-900">{formatINR(quotation.grandTotal)}</p>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Project</dt>
                <dd className="mt-0.5 font-medium text-slate-700">{quotation.project?.code}</dd>
                <dd className="text-[11px] text-slate-400">{quotation.tower?.towerName || '—'}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Approved on</dt>
                <dd className="mt-0.5 text-slate-700">{formatDate(quotation.acceptedAt)}</dd>
                <dd className="text-[11px] text-slate-400">
                  Delivery {periodText(quotation.deliveryPeriodValue, quotation.deliveryPeriodUnit)}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
              <ViewButton onClick={() => openQuotation(quotation)} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
