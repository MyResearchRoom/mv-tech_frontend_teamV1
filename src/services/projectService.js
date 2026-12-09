import API from './api';

const unwrap = (response, fallback) => {
  const payload = response.data;
  if (payload?.success === false) throw new Error(payload.message || fallback);
  return payload;
};

// API project → the shape the project pages and tabs read (they were built on demo data).
// Progress, milestones, BOQ, work orders etc. have no backend yet, so they start empty.
export const toProjectView = (project) => {
  if (!project) return null;
  return {
    ...project,
    clientRecord: project.client || null,
    client: project.client?.name || '—',
    contractValue: Number(project.contractValue || 0),
    progress: Number(project.progress || 0),
    buildings: 1,
    milestones: [],
    drawings: [],
    boq: [],
    workOrders: [],
    procurement: [],
    installations: [],
    inspections: [],
    handovers: [],
    transactions: [],
    activity: [],
  };
};

const ProjectService = {
  // GET /project/getAll → { data: [...projects], pagination }
  getAllProjects: async ({
    companyId,
    page = 1,
    limit = 10,
    searchTerm = '',
    status = 'all',
    clientId,
    sourceProspectId,
  } = {}) => {
    const response = await API.get('/project/getAll', {
      params: {
        companyId,
        page,
        limit,
        searchTerm,
        status,
        ...(clientId ? { clientId } : {}),
        ...(sourceProspectId ? { sourceProspectId } : {}),
      },
    });
    return unwrap(response, 'Unable to load projects.');
  },

  // GET /project/getById/:id → project with its client, tower and accepted quotation
  getProjectById: async (projectId) => {
    const response = await API.get(`/project/getById/${encodeURIComponent(projectId)}`);
    return unwrap(response, 'Unable to load project details.').data;
  },

  // GET /project/:id/estimations → { project, tower, quotationEstimationId,
  //   versions: [{ id, estimationCode, version, status, totals, isLatest, usedInQuotation, ... }] }
  getProjectEstimations: async (projectId) => {
    const response = await API.get(`/project/${encodeURIComponent(projectId)}/estimations`);
    return unwrap(response, 'Unable to load the project estimations.').data;
  },

  // GET /project/:id/estimations/:estimationId → { estimation, previousEstimations }
  // (same shape as GET /prospectEstimation/getById, so EstimationDetailsView can show it)
  getProjectEstimationById: async (projectId, estimationId) => {
    const response = await API.get(
      `/project/${encodeURIComponent(projectId)}/estimations/${encodeURIComponent(estimationId)}`
    );
    return unwrap(response, 'Unable to load the estimation.').data;
  },
};

export default ProjectService;
