import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ExternalLink, MapPin, UserRound, Wallet } from 'lucide-react';

import ProjectDetailsTabs from '@/components/feature/projects/ProjectDetailsTabs';
import { ROUTES } from '@/constants/routePaths';
import { formatProjectDate, formatProjectINR, projectStatusLabel, projectStatusStyle } from '@/data/projectsData';
import ProjectService, { toProjectView } from '@/services/projectService';

function InfoTile({ icon: Icon, label, value }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {Icon && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm">
          <Icon size={17} />
        </div>
      )}
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-slate-800">{value || '—'}</p>
      </div>
    </div>
  );
}

export default function ProjectDetailsPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrentRequest = true;
    setLoading(true);
    setError('');
    ProjectService.getProjectById(id)
      .then((data) => {
        if (isCurrentRequest) setProject(toProjectView(data));
      })
      .catch((requestError) => {
        if (!isCurrentRequest) return;
        setProject(null);
        setError(requestError.response?.data?.message || requestError.message || 'Unable to load project details.');
      })
      .finally(() => {
        if (isCurrentRequest) setLoading(false);
      });
    return () => {
      isCurrentRequest = false;
    };
  }, [id]);

  const handleBack = () => navigate(ROUTES.PROJECTS);

  if (loading) {
    return (
      <div className="min-h-full bg-slate-50 p-2 pb-5">
        <div className="mx-auto max-w-[1500px] animate-pulse space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="h-4 w-32 rounded bg-slate-200" />
          <div className="h-7 w-72 rounded bg-slate-200" />
          <div className="h-16 rounded bg-slate-100" />
          <div className="h-64 rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-full bg-slate-50 px-4 py-8">
        <div className="mx-auto flex max-w-3xl flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Project details not available</h2>
          <p className="mt-2 text-sm text-slate-500">{error || `No project data was found for ID: ${id || '—'}.`}</p>
          <button
            type="button"
            onClick={handleBack}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <ArrowLeft size={16} /> Back to Projects
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-slate-50 p-2 pb-5">
      <div className="mx-auto max-w-[1500px] space-y-3">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 pb-1 text-sm font-semibold text-blue-700 transition hover:text-blue-800"
        >
          <ArrowLeft size={18} /> Back to projects
        </button>

        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="space-y-4 p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-blue-700">{project.code}</span>
                  <span className="text-slate-300">•</span>
                  <span className="text-xs font-medium text-slate-500">{project.projectType}</span>
                </div>
                <h1 className="break-words text-xl font-bold leading-snug text-slate-900 sm:text-2xl">{project.name}</h1>
                {project.clientRecord?.id ? (
                  <button
                    type="button"
                    onClick={() => navigate(ROUTES.CLIENT_DETAILS.replace(':id', encodeURIComponent(project.clientRecord.id)))}
                    className="mt-1 inline-flex items-center gap-1 break-words text-sm text-brand-700 hover:underline"
                  >
                    {project.client}
                    <ExternalLink size={13} />
                  </button>
                ) : (
                  <p className="mt-1 break-words text-sm text-slate-500">{project.client}</p>
                )}
                {(project.sourceTower?.towerName || project.sourceQuotation?.quotationCode) && (
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {project.sourceTower?.towerName && `Tower: ${project.sourceTower.towerName}`}
                    {project.sourceTower?.towerName && project.sourceQuotation?.quotationCode && ' · '}
                    {project.sourceQuotation?.quotationCode && `Quotation: ${project.sourceQuotation.quotationCode}`}
                  </p>
                )}
              </div>
              <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${projectStatusStyle(project.status)}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {projectStatusLabel(project.status)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <InfoTile icon={MapPin} label="Location" value={project.location} />
              <InfoTile icon={UserRound} label="Project Manager" value={project.projectManager} />
              <InfoTile icon={CalendarDays} label="Target Handover" value={formatProjectDate(project.dueDate)} />
              <InfoTile icon={Wallet} label="Contract Value" value={formatProjectINR(project.contractValue)} />
            </div>
          </div>

          <div className="border-t border-slate-200">
            <ProjectDetailsTabs project={project} />
          </div>
        </div>
      </div>
    </div>
  );
}
