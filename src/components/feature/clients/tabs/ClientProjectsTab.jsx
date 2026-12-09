import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';

import TableComponent from '@/components/common/tableComponent';
import ProspectProspectTab from '@/components/feature/prospects/prospectProjectTab';
import ProspectService from '@/services/prospectService';

const ORDER_STATUS_STYLES = {
  Ordered: 'border-blue-200 bg-blue-50 text-blue-700',
  Completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'Quotation pending': 'border-amber-200 bg-amber-50 text-amber-700',
};

function ClientProjectSummary({ projects, source, error }) {
  const columns = [
    {
      label: 'TOWER / BLOCK',
      width: '28%',
      className: 'text-left',
      headerClassName: 'text-left',
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
            <Building2 size={15} />
          </span>
          <span className="truncate text-xs font-semibold text-slate-800">{row.towerName}</span>
        </div>
      ),
    },
    { label: 'FLOORS', width: '14%', render: (row) => <span className="text-xs text-slate-700">{row.floors ?? '—'}</span> },
    {
      label: 'FLATS / UNITS',
      width: '16%',
      render: (row) => <span className="text-xs text-slate-700">{row.flats || '—'}</span>,
    },
    { label: 'OCCUPANCY', width: '18%', render: (row) => <span className="text-xs text-slate-700">{row.occupancy || '—'}</span> },
    {
      label: 'ORDER STATUS',
      width: '24%',
      render: (row) => (
        <span
          className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            ORDER_STATUS_STYLES[row.orderStatus] || 'border-slate-200 bg-slate-100 text-slate-600'
          }`}
        >
          {row.orderStatus || '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Full prospect project details could not be loaded: {error}
        </p>
      )}
      <div>
        <h3 className="text-sm font-semibold text-slate-800">{source.projectName || 'Project'} · towers</h3>
        <p className="text-[11px] text-slate-500">{source.projectLocation || '—'} · {projects.length} tower{projects.length === 1 ? '' : 's'}.</p>
      </div>
      <TableComponent columns={columns} data={projects} />
    </div>
  );
}

export default function ClientProjectsTab({ client = {} }) {
  const source = client.source || {};
  const prospectId = source.prospectId;
  const [prospect, setProspect] = useState(null);
  const [loading, setLoading] = useState(Boolean(prospectId));
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!prospectId) {
      setProspect(null);
      setLoading(false);
      setError('');
      return undefined;
    }

    let isCurrentRequest = true;
    setProspect(null);
    setLoading(true);
    setError('');

    ProspectService.getProspectById(prospectId)
      .then((result) => {
        if (isCurrentRequest) setProspect(result);
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setError(
            requestError.response?.data?.message ||
              requestError.message ||
              'Unable to load prospect project details.'
          );
        }
      })
      .finally(() => {
        if (isCurrentRequest) setLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [prospectId, retryCount]);

  if (loading) {
    return (
      <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-5">
        <div className="h-4 w-48 rounded bg-slate-200" />
        <div className="mt-4 h-20 rounded bg-slate-100" />
      </div>
    );
  }

  if (prospect) return <ProspectProspectTab prospect={prospect} readOnly />;

  if (error && !client.projects?.length) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p role="alert" className="text-sm text-amber-800">Unable to load project details: {error}</p>
        <button
          type="button"
          onClick={() => setRetryCount((count) => count + 1)}
          className="mt-3 text-xs font-semibold text-amber-900 underline underline-offset-2"
        >
          Retry
        </button>
      </div>
    );
  }

  return <ClientProjectSummary projects={client.projects || []} source={source} error={error} />;
}
