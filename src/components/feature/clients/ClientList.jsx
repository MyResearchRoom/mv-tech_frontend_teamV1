import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Building2, CalendarDays, Eye, MapPin, UserRound, Users } from 'lucide-react';

import TableComponent from '@/components/common/tableComponent';
import Pagination from '@/components/common/Pagination';
import { useSearch } from '@/context/SearchContext';
import { CLIENT_STATUSES, formatDate, formatINR } from '@/data/clientsData';

const PAGE_SIZE = 10;

const STATUS_STYLES = {
  ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  INACTIVE: 'border-slate-200 bg-slate-100 text-slate-600',
};

export function ClientStatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        STATUS_STYLES[status] || STATUS_STYLES.INACTIVE
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status === 'ACTIVE' ? 'Active' : status === 'INACTIVE' ? 'Inactive' : status || '—'}
    </span>
  );
}

function ViewButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="View client"
      aria-label="View client"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 transition hover:bg-blue-100"
    >
      <Eye size={15} />
    </button>
  );
}

function ClientCard({ client, onView }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-slate-900">{client.name}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {client.clientCode} • {client.clientType}
          </p>
        </div>
        <ClientStatusBadge status={client.status} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
        <div className="min-w-0">
          <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <UserRound size={11} /> Contact
          </dt>
          <dd className="mt-0.5 truncate font-medium text-slate-700">{client.contactPerson || '—'}</dd>
          <dd className="truncate text-[11px] text-slate-400">{client.mobile || '—'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <MapPin size={11} /> Project
          </dt>
          <dd className="mt-0.5 truncate font-medium text-slate-700">{client.source?.projectName || '—'}</dd>
          <dd className="truncate text-[11px] text-slate-400">{client.source?.projectLocation || client.city || '—'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <BadgeCheck size={11} /> Approved quotation
          </dt>
          <dd className="mt-0.5 truncate font-medium text-slate-700">{client.source?.quotationCode || '—'}</dd>
          <dd className="text-[11px] font-semibold text-slate-900">{formatINR(client.source?.approvedValue)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <CalendarDays size={11} /> Converted on
          </dt>
          <dd className="mt-0.5 text-slate-700">{formatDate(client.convertedOn)}</dd>
        </div>
      </dl>

      <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => onView?.(client)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
        >
          <Eye size={14} /> View details
        </button>
      </div>
    </article>
  );
}

// Converted clients, newest conversion first. `clients` is demo data until the API exists.
export default function ClientList({ clients = [], loading = false, onView }) {
  const { debounceSearchTerm } = useSearch();
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  const filtered = useMemo(() => {
    const term = String(debounceSearchTerm || '').trim().toLowerCase();
    return [...clients]
      .filter((client) => (statusFilter === 'all' ? true : client.status === statusFilter))
      .filter((client) =>
        !term
          ? true
          : [
              client.name,
              client.clientCode,
              client.contactPerson,
              client.mobile,
              client.email,
              client.gstin,
              client.city,
              client.source?.projectName,
              client.source?.quotationCode,
            ]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(term))
      )
      .sort((a, b) => new Date(b.convertedOn || b.createdAt) - new Date(a.convertedOn || a.createdAt));
  }, [clients, statusFilter, debounceSearchTerm]);

  useEffect(() => setCurrentPage(1), [statusFilter, debounceSearchTerm]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(currentPage, totalPages);
  const startIndex = (page - 1) * PAGE_SIZE;
  const rows = filtered.slice(startIndex, startIndex + PAGE_SIZE);
  const goToPage = (next) => setCurrentPage(Math.min(Math.max(1, next), totalPages));

  const columns = useMemo(
    () => [
      {
        label: 'CLIENT / COMPANY',
        width: '22%',
        className: 'text-left',
        headerClassName: 'text-left',
        render: (client) => (
          <div className="min-w-0">
            <p className="break-words text-xs font-semibold text-slate-800">{client.name}</p>
            <p className="mt-1 text-[10px] text-slate-400">
              {client.clientCode} • {client.clientType}
            </p>
          </div>
        ),
      },
      {
        label: 'CONTACT',
        width: '18%',
        className: 'text-left',
        headerClassName: 'text-left',
        render: (client) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-700">{client.contactPerson || '—'}</p>
            <p className="mt-1 truncate text-[10px] text-slate-400">{client.mobile || '—'}</p>
            <p className="mt-0.5 truncate text-[10px] text-slate-400">{client.email || '—'}</p>
          </div>
        ),
      },
      {
        label: 'PROJECT',
        width: '17%',
        className: 'text-left',
        headerClassName: 'text-left',
        render: (client) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-700">{client.source?.projectName || '—'}</p>
            <p className="mt-1 truncate text-[10px] text-slate-400">{client.source?.projectLocation || client.city || '—'}</p>
          </div>
        ),
      },
      {
        label: 'APPROVED QUOTATION',
        width: '15%',
        className: 'text-left',
        headerClassName: 'text-left',
        render: (client) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-brand-600">{client.source?.quotationCode || '—'}</p>
            <p className="mt-1 text-[10px] text-slate-400">Approved value</p>
            <p className="text-xs font-semibold text-slate-800">{formatINR(client.source?.approvedValue)}</p>
          </div>
        ),
      },
      {
        label: 'STATUS',
        width: '10%',
        render: (client) => <ClientStatusBadge status={client.status} />,
      },
      {
        label: 'CONVERTED ON',
        width: '10%',
        render: (client) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(client.convertedOn)}</span>,
      },
      {
        label: 'ACTIONS',
        width: '8%',
        render: (client) => (
          <div className="flex items-center justify-center">
            <ViewButton onClick={() => onView?.(client)} />
          </div>
        ),
      },
    ],
    [onView]
  );

  return (
    <div className="w-full space-y-4">
      <div className="flex justify-end">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-auto sm:min-w-[150px]"
        >
          <option value="all">All Statuses</option>
          {CLIENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status === 'ACTIVE' ? 'Active' : 'Inactive'}
            </option>
          ))}
        </select>
      </div>

      {/* Desktop: table */}
      <div className="hidden overflow-hidden rounded-lg border border-slate-200 bg-white lg:block">
        <TableComponent columns={columns} data={rows} loading={loading} />
      </div>

      {/* Mobile and tablet: cards */}
      <div className="space-y-3 lg:hidden">
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="animate-pulse rounded-xl border border-slate-200 bg-white p-4">
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-1/2 rounded bg-slate-100" />
            </div>
          ))
        ) : rows.length > 0 ? (
          rows.map((client) => <ClientCard key={client.id} client={client} onView={onView} />)
        ) : null}
      </div>

      {!loading && rows.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center lg:hidden">
          <Users size={30} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">No clients found</p>
          <p className="mt-1 text-xs text-slate-400">Prospects appear here once they are converted to clients.</p>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Showing{' '}
            <span className="font-semibold text-slate-700">
              {startIndex + 1} - {startIndex + rows.length}
            </span>{' '}
            of <span className="font-semibold text-slate-700">{filtered.length}</span> clients
          </p>
          {totalPages > 1 && (
            <Pagination currentPage={page} setCurrentPage={goToPage} goToPage={goToPage} totalPages={totalPages} />
          )}
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <Building2 size={12} /> Clients are created by converting a prospect after its quotation is approved.
      </p>
    </div>
  );
}
