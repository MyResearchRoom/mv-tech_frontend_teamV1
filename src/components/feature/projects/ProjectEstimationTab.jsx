import { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, ClipboardList, Eye } from 'lucide-react';

import EstimationDetailsView from '@/components/feature/prospects/ProspectEstimation/EstimationDetailsView';
import { formatProjectDate, formatProjectINR } from '@/data/projectsData';
import ProjectService from '@/services/projectService';

const STATUS_STYLES = {
  DRAFT: 'border-slate-200 bg-slate-100 text-slate-600',
  SENT: 'border-blue-200 bg-blue-50 text-blue-700',
  APPROVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  REJECTED: 'border-rose-200 bg-rose-50 text-rose-700',
  SUPERSEDED: 'border-amber-200 bg-amber-50 text-amber-700',
};

const statusLabel = (status) =>
  String(status || '—').charAt(0) + String(status || '').slice(1).toLowerCase();

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        STATUS_STYLES[status] || STATUS_STYLES.DRAFT
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {statusLabel(status)}
    </span>
  );
}

function Tags({ version }) {
  return (
    <span className="flex flex-wrap gap-1">
      {version.usedInQuotation && (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          <CheckCircle2 size={11} /> Used in quotation
        </span>
      )}
      {version.isLatest && (
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
          Latest
        </span>
      )}
    </span>
  );
}

// BOQ / estimation versions of the project's tower (newest first), each viewable read-only.
export default function ProjectEstimationTab({ project }) {
  const projectId = project?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [viewingId, setViewingId] = useState(null);

  useEffect(() => {
    if (!projectId) return undefined;
    let isCurrent = true;
    setLoading(true);
    setError('');
    ProjectService.getProjectEstimations(projectId)
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (!isCurrent) return;
        setData(null);
        setError(requestError.response?.data?.message || requestError.message || 'Unable to load the project estimations.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [projectId, retry]);

  // Details are loaded through the project endpoint, so Projects / Clients access is enough.
  const loadEstimation = useCallback(
    (estimationId) => ProjectService.getProjectEstimationById(projectId, estimationId),
    [projectId]
  );

  if (viewingId) {
    return (
      <EstimationDetailsView
        estimationId={viewingId}
        loadEstimation={loadEstimation}
        readOnly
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

  const versions = data?.versions || [];
  const quotationVersion = versions.find((version) => version.usedInQuotation);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">BOQ / Estimation</h2>
          <p className="mt-1 text-xs text-slate-500">
            Estimation versions of this project&apos;s tower. View one for its floors, quantities and costing.
          </p>
        </div>
        {data?.tower && (
          <span className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
            <Building2 size={14} /> {data.tower.towerName}
          </span>
        )}
      </div>

      {quotationVersion && (
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Quoted BOQ</p>
            <p className="mt-1 text-xs font-semibold text-slate-800">{quotationVersion.estimationCode}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Accepted quotation</p>
            <p className="mt-1 text-xs font-semibold text-slate-800">{data.project?.quotation?.quotationCode || '—'}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Estimated total</p>
            <p className="mt-1 text-xs font-semibold text-slate-800">{formatProjectINR(quotationVersion.grandTotal)}</p>
          </div>
        </div>
      )}

      <div className="p-4">
        {!versions.length ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <ClipboardList size={26} className="mx-auto text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No estimations</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              {data?.tower ? 'No estimation was made for this tower.' : 'This project was not created from a prospect tower.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="px-3 py-2 font-semibold">Estimation</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Created</th>
                    <th className="px-3 py-2 font-semibold">Approved</th>
                    <th className="px-3 py-2 text-right font-semibold">Material + GST</th>
                    <th className="px-3 py-2 text-right font-semibold">Labour</th>
                    <th className="px-3 py-2 text-right font-semibold">Grand total</th>
                    <th className="px-3 py-2 text-center font-semibold">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {versions.map((version) => (
                    <tr key={version.id} className={`text-slate-700 ${version.usedInQuotation ? 'bg-emerald-50/40' : ''}`}>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setViewingId(version.id)}
                          className="font-semibold text-brand-600 hover:underline"
                        >
                          {version.estimationCode}
                        </button>
                        <p className="mt-0.5 text-[11px] text-slate-400">Version {version.version}</p>
                        <div className="mt-1"><Tags version={version} /></div>
                      </td>
                      <td className="px-3 py-3"><StatusBadge status={version.status} /></td>
                      <td className="px-3 py-3">
                        {formatProjectDate(version.createdAt)}
                        {version.creator?.name && <p className="mt-0.5 text-[11px] text-slate-400">by {version.creator.name}</p>}
                      </td>
                      <td className="px-3 py-3">{formatProjectDate(version.approvedAt)}</td>
                      <td className="px-3 py-3 text-right">
                        {formatProjectINR(Number(version.subTotal || 0) + Number(version.gstTotal || 0))}
                      </td>
                      <td className="px-3 py-3 text-right">{formatProjectINR(version.labourTotal)}</td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-900">{formatProjectINR(version.grandTotal)}</td>
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setViewingId(version.id)}
                          title="View estimation"
                          aria-label={`View ${version.estimationCode}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: cards */}
            <div className="space-y-3 md:hidden">
              {versions.map((version) => (
                <article key={version.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-600">{version.estimationCode}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">Version {version.version} · {formatProjectDate(version.createdAt)}</p>
                    </div>
                    <StatusBadge status={version.status} />
                  </div>
                  <div className="mt-2"><Tags version={version} /></div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-sm font-bold text-slate-900">{formatProjectINR(version.grandTotal)}</span>
                    <button
                      type="button"
                      onClick={() => setViewingId(version.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <Eye size={14} /> View details
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
