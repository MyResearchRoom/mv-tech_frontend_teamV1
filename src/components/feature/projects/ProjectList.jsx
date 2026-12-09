import { useEffect, useMemo, useState } from 'react';
import { Building2, CalendarDays, Eye, MapPin, Search } from 'lucide-react';

import Pagination from '@/components/common/Pagination';
import TableComponent from '@/components/common/tableComponent';
import { useSearch } from '@/context/SearchContext';
import {
  formatProjectDate,
  formatProjectINR,
  PROJECT_STATUSES,
  projectStatusLabel,
  projectStatusStyle,
} from '@/data/projectsData';

const PAGE_SIZE = 8;

function ProjectStatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${projectStatusStyle(status)}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {projectStatusLabel(status)}
    </span>
  );
}

function ProjectCard({ project, onView }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-slate-900">{project.name}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{project.code} · {project.projectType}</p>
        </div>
        <ProjectStatusBadge status={project.status} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Client</p>
          <p className="mt-1 truncate font-medium text-slate-700">{project.client}</p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <MapPin size={11} /> Location
          </p>
          <p className="mt-1 truncate font-medium text-slate-700">{project.location}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Contract value</p>
          <p className="mt-1 font-semibold text-slate-700">{formatProjectINR(project.contractValue)}</p>
        </div>
        <div>
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <CalendarDays size={11} /> Target handover
          </p>
          <p className="mt-1 font-medium text-slate-700">{formatProjectDate(project.dueDate)}</p>
        </div>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="mb-1.5 flex justify-between text-[11px]">
          <span className="text-slate-500">Overall progress</span>
          <span className="font-semibold text-slate-700">{project.progress}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-blue-600" style={{ width: `${project.progress}%` }} />
        </div>
      </div>

      <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => onView(project)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
        >
          <Eye size={14} /> View project
        </button>
      </div>
    </article>
  );
}

export default function ProjectList({ projects = [], loading = false, onView }) {
  const { debounceSearchTerm } = useSearch();
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  const filteredProjects = useMemo(() => {
    const term = String(debounceSearchTerm || '').trim().toLowerCase();
    return projects.filter((project) => {
      const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
      const matchesSearch = !term || [
        project.name,
        project.code,
        project.client,
        project.location,
        project.projectType,
        project.projectManager,
      ].some((value) => String(value || '').toLowerCase().includes(term));
      return matchesStatus && matchesSearch;
    });
  }, [projects, statusFilter, debounceSearchTerm]);

  useEffect(() => setCurrentPage(1), [statusFilter, debounceSearchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / PAGE_SIZE));
  const page = Math.min(currentPage, totalPages);
  const startIndex = (page - 1) * PAGE_SIZE;
  const rows = filteredProjects.slice(startIndex, startIndex + PAGE_SIZE);
  const goToPage = (next) => {
    if (typeof next === 'number') setCurrentPage(Math.min(Math.max(1, next), totalPages));
  };

  const columns = useMemo(() => [
    {
      label: 'PROJECT',
      width: '22%',
      className: 'text-left',
      headerClassName: 'text-left',
      render: (project) => (
        <div className="min-w-0">
          <p className="break-words text-xs font-semibold text-slate-800">{project.name}</p>
          <p className="mt-1 text-[10px] text-slate-400">{project.code} · {project.projectType}</p>
        </div>
      ),
    },
    {
      label: 'CLIENT',
      width: '20%',
      className: 'text-left',
      headerClassName: 'text-left',
      render: (project) => <span className="text-xs font-medium text-slate-700">{project.client}</span>,
    },
    {
      label: 'LOCATION',
      width: '13%',
      render: (project) => <span className="text-xs text-slate-600">{project.location}</span>,
    },
    {
      label: 'PROGRESS',
      width: '14%',
      render: (project) => (
        <div className="mx-auto max-w-24">
          <div className="mb-1 text-[11px] font-semibold text-slate-700">{project.progress}%</div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-blue-600" style={{ width: `${project.progress}%` }} />
          </div>
        </div>
      ),
    },
    {
      label: 'CONTRACT VALUE',
      width: '13%',
      render: (project) => <span className="whitespace-nowrap text-xs font-semibold text-slate-700">{formatProjectINR(project.contractValue)}</span>,
    },
    {
      label: 'STATUS',
      width: '11%',
      render: (project) => <ProjectStatusBadge status={project.status} />,
    },
    {
      label: 'VIEW',
      width: '7%',
      render: (project) => (
        <button
          type="button"
          onClick={() => onView(project)}
          aria-label={`View ${project.name}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
        >
          <Eye size={15} />
        </button>
      ),
    },
  ], [onView]);

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          {filteredProjects.length} {filteredProjects.length === 1 ? 'project' : 'projects'}
        </p>
        <label className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Status</span>
          <select
            aria-label="Filter projects by status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-auto sm:min-w-[155px]"
          >
            <option value="all">All statuses</option>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>{projectStatusLabel(status)}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="hidden overflow-hidden rounded-lg border border-slate-200 bg-white lg:block">
        <TableComponent columns={columns} data={rows} loading={loading} />
      </div>

      <div className="space-y-3 lg:hidden">
        {loading
          ? Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="animate-pulse rounded-xl border border-slate-200 bg-white p-4">
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="mt-3 h-3 w-1/2 rounded bg-slate-100" />
              </div>
            ))
          : rows.map((project) => <ProjectCard key={project.id} project={project} onView={onView} />)}
      </div>

      {!loading && rows.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center">
          {debounceSearchTerm ? <Search size={30} className="mx-auto text-slate-300" /> : <Building2 size={30} className="mx-auto text-slate-300" />}
          <p className="mt-3 text-sm font-semibold text-slate-700">No projects found</p>
          <p className="mt-1 text-xs text-slate-400">Try changing the search term or status filter.</p>
        </div>
      )}

      {!loading && filteredProjects.length > 0 && (
        <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>Showing <span className="font-semibold text-slate-700">{startIndex + 1} - {startIndex + rows.length}</span> of <span className="font-semibold text-slate-700">{filteredProjects.length}</span> projects</p>
          {totalPages > 1 && <Pagination currentPage={page} setCurrentPage={goToPage} goToPage={goToPage} totalPages={totalPages} />}
        </div>
      )}
    </div>
  );
}
