import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, CalendarDays, ExternalLink, FileText } from 'lucide-react';

import ClientDetailsTabs from '@/components/feature/clients/ClientDetailsTabs';
import { ClientStatusBadge } from '@/components/feature/clients/ClientList';
import { ROUTES } from '@/constants/routePaths';
import { showToast } from '@/store/slices/uiSlice';
import { formatDate, formatINR } from '@/data/clientsData';
import ClientService, { toClientView } from '@/services/clientService';

function InfoTile({ icon: Icon, label, children, className = '' }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${className}`}>
      {Icon && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm">
          <Icon size={17} />
        </div>
      )}
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <div className="mt-1 break-words text-sm font-semibold text-slate-800">{children}</div>
      </div>
    </div>
  );
}

// Same layout as ProspectDetailsPage; only the tabs differ.
export default function ClientDetailsPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { id } = useParams();

  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrentRequest = true;
    setLoading(true);
    setError('');
    ClientService.getClientById(id)
      .then((data) => {
        if (isCurrentRequest) setClient(toClientView(data));
      })
      .catch((requestError) => {
        if (!isCurrentRequest) return;
        setClient(null);
        setError(requestError.response?.data?.message || requestError.message || 'Unable to load client details.');
      })
      .finally(() => {
        if (isCurrentRequest) setLoading(false);
      });
    return () => {
      isCurrentRequest = false;
    };
  }, [id]);

  // Documents live here so additions survive switching tabs.
  const [documents, setDocuments] = useState([]);
  useEffect(() => {
    setDocuments(client?.documents || []);
  }, [client]);

  const notify = (message, type = 'success') => dispatch(showToast({ type, message }));
  const handleBack = () => navigate(ROUTES.CLIENTS);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-2 pb-5">
        <div className="mx-auto max-w-[1500px] animate-pulse space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="h-4 w-32 rounded bg-slate-200" />
          <div className="h-7 w-72 rounded bg-slate-200" />
          <div className="h-16 rounded bg-slate-100" />
          <div className="h-64 rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 pt-3 pb-6 sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Client details not available</h2>
          <p className="mt-2 text-sm text-slate-500">{error || `No client data was found for ID: ${id || '—'}.`}</p>
          <button
            type="button"
            onClick={handleBack}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <ArrowLeft size={16} />
            Back to Clients
          </button>
        </div>
      </div>
    );
  }

  const source = client.source || {};

  return (
    <div className="min-h-screen bg-slate-50 p-2 pb-5">
      <div className="mx-auto max-w-[1500px] space-y-3">
        {/* Back Button */}
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 pb-1 text-sm font-semibold text-brand-700 transition hover:text-brand-800"
        >
          <ArrowLeft size={18} />
          Back to clients
        </button>

        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="p-3 sm:p-3 lg:p-4">
            <div className="flex flex-col gap-5">
              {/* Client Information */}
              <div className="flex min-w-0 flex-col items-start gap-3 md:flex-row md:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-brand-700">{client.clientCode}</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-xs font-medium text-slate-500">{client.clientType || '—'}</span>
                  </div>

                  <h1 className="break-words text-lg font-bold leading-snug text-slate-900 sm:text-2xl">{client.name}</h1>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                    {source.projectName && <span className="break-words font-medium text-slate-600">{source.projectName}</span>}
                    {source.projectName && source.projectLocation && <span className="text-slate-300">•</span>}
                    {source.projectLocation && <span className="break-words">{source.projectLocation}</span>}
                  </div>
                </div>

                {source.prospectId && (
                  <button
                    type="button"
                    onClick={() => navigate(ROUTES.PROSPECTSDETAILS.replace(':id', encodeURIComponent(source.prospectId)))}
                    className="inline-flex w-auto items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 md:px-4"
                  >
                    <ExternalLink size={16} />
                    View source prospect
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 px-4 sm:grid-cols-2 lg:grid-cols-4">
                <InfoTile icon={CalendarDays} label="Converted On">
                  {formatDate(client.convertedOn)}
                </InfoTile>
                <InfoTile icon={FileText} label="Approved Quotations" className="lg:border-l lg:border-slate-200 lg:pl-4">
                  <span className="text-brand-600">{source.quotationCode || '—'}</span>
                </InfoTile>
                <InfoTile icon={BadgeCheck} label="Total Contract Value" className="lg:border-l lg:border-slate-200 lg:pl-4">
                  {formatINR(source.approvedValue)}
                </InfoTile>
                <InfoTile label="Client Status" className="lg:border-l lg:border-slate-200 lg:pl-4">
                  <ClientStatusBadge status={client.status} />
                </InfoTile>
              </div>
            </div>
          </div>

          {/* Details Tabs */}
          <div className="border-t border-slate-200">
            <ClientDetailsTabs
              client={client}
              salesOrders={client.salesOrders || []}
              documents={documents}
              onDocumentsChange={setDocuments}
              notify={notify}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
