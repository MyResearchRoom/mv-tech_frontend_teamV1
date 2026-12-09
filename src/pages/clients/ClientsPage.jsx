import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import ClientList from '@/components/feature/clients/ClientList';
import { ROUTES } from '@/constants/routePaths';
import useActiveCompany from '@/hooks/useActiveCompany';
import ClientService, { toClientView } from '@/services/clientService';

export default function ClientsPage() {
  const navigate = useNavigate();
  const { activeCompany } = useActiveCompany();
  const companyId = activeCompany?.id;

  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ClientList filters and pages on the client side, so load every client of the company.
  const loadClients = useCallback(async () => {
    if (!companyId) {
      setClients([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await ClientService.getAllClients({ companyId, limit: 'all' });
      setClients((result.data || []).map(toClientView));
    } catch (requestError) {
      setClients([]);
      setError(requestError.response?.data?.message || requestError.message || 'Unable to load clients.');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const handleViewClient = (client) => {
    navigate(ROUTES.CLIENT_DETAILS.replace(':id', encodeURIComponent(client.id)));
  };

  return (
    <section className="w-full space-y-5 pb-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Client Management</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Converted clients with their approved quotations, purchase orders and sales orders.
          </p>
        </div>
      </header>

      <div className="border-b border-slate-200">
        <span className="inline-block border-b-2 border-blue-600 px-1 pb-2 text-sm font-semibold text-blue-600">
          All Clients
        </span>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>{error}</span>
          <button type="button" onClick={loadClients} className="font-semibold underline underline-offset-2">
            Retry
          </button>
        </div>
      )}

      <ClientList clients={clients} loading={loading} onView={handleViewClient} />
    </section>
  );
}
