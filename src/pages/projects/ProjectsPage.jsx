import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderKanban, MapPin, Wallet } from 'lucide-react';

import ProjectList from '@/components/feature/projects/ProjectList';
import { ROUTES } from '@/constants/routePaths';
import { ACTIVE_PROJECT_STATUSES } from '@/data/projectsData';
import useActiveCompany from '@/hooks/useActiveCompany';
import ProjectService, { toProjectView } from '@/services/projectService';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { activeCompany } = useActiveCompany();
  const companyId = activeCompany?.id;

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ProjectList filters and pages on the client side, so load every project of the company.
  const loadProjects = useCallback(async () => {
    if (!companyId) {
      setProjects([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await ProjectService.getAllProjects({ companyId, limit: 'all' });
      setProjects((result.data || []).map(toProjectView));
    } catch (requestError) {
      setProjects([]);
      setError(requestError.response?.data?.message || requestError.message || 'Unable to load projects.');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const activeProjects = projects.filter((project) => ACTIVE_PROJECT_STATUSES.includes(project.status)).length;
  const totalContractValue = projects.reduce((total, project) => total + project.contractValue, 0);

  const handleViewProject = (project) => {
    navigate(ROUTES.PROJECT_DETAILS.replace(':id', encodeURIComponent(project.id)));
  };

  return (
    <section className="w-full space-y-5 pb-6">
      <header>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Project Management</h1>
        <p className="text-xs text-slate-500 sm:text-sm">Projects, delivery progress and project lifecycle information.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={FolderKanban} label="Total projects" value={projects.length} />
        <SummaryCard icon={MapPin} label="In progress" value={activeProjects} />
        <SummaryCard icon={Wallet} label="Total contract value" value={`₹${totalContractValue.toLocaleString('en-IN')}`} />
      </div>

      <div className="border-b border-slate-200">
        <span className="inline-block border-b-2 border-blue-600 px-1 pb-2 text-sm font-semibold text-blue-600">
          All Projects
        </span>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>{error}</span>
          <button type="button" onClick={loadProjects} className="font-semibold underline underline-offset-2">
            Retry
          </button>
        </div>
      )}

      <ProjectList projects={projects} loading={loading} onView={handleViewProject} />
    </section>
  );
}

function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
        <Icon size={19} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 truncate text-lg font-bold text-slate-800">{value}</p>
      </div>
    </div>
  );
}
