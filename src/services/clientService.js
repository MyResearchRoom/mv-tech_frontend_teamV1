import API from './api';

const unwrap = (response, fallback) => {
  const payload = response.data;
  if (payload?.success === false) throw new Error(payload.message || fallback);
  return payload;
};

const latestDate = (dates) =>
  dates.filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0] || null;

// API client → the shape the client pages and tabs read (they were built on demo data).
export const toClientView = (client) => {
  if (!client) return null;
  const projects = client.projects || [];
  const quotationCodes = projects.map((project) => project.sourceQuotation?.quotationCode).filter(Boolean);

  return {
    ...client,
    convertedOn: client.createdAt,
    registeredAddress: [client.location, client.city, client.state, client.pinCode].filter(Boolean).join(', '),
    source: {
      prospectId: client.sourceProspectId,
      prospectCode: client.sourceProspect?.prospectCode,
      projectName: client.sourceProspectProject?.projectName || client.name,
      projectLocation: client.location || client.city,
      quotationCode: quotationCodes.join(', '),
      quotationApprovedOn: latestDate(projects.map((project) => project.sourceQuotation?.acceptedAt)),
      approvedValue: projects.reduce((sum, project) => sum + Number(project.contractValue || 0), 0),
    },
    // Fallback table in the Projects tab when the source prospect can't be loaded.
    projects: projects.map((project) => ({
      ...project,
      towerName: project.sourceTower?.towerName || project.name,
      orderStatus: 'Ordered',
    })),
    documents: client.documents || [],
    salesOrders: client.salesOrders || [],
    activity: client.activity || [],
  };
};

const ClientService = {
  // GET /client/convert/preview/:prospectId (nothing is saved)
  // → { canConvert, isConverted, startDate, clients: [{ name, ..., projects: [...] }], skippedTowers: [...] }
  getConversionPreview: async (prospectId) => {
    const response = await API.get(`/client/convert/preview/${encodeURIComponent(prospectId)}`);
    return unwrap(response, 'Unable to load the conversion preview.').data;
  },

  // POST /client/convert/:prospectId: legal entities become clients, towers with an
  // accepted quotation become their projects. → { message, data: { clients, skippedTowers } }
  convertProspect: async (prospectId) => {
    const response = await API.post(`/client/convert/${encodeURIComponent(prospectId)}`);
    return unwrap(response, 'Unable to convert the prospect.');
  },

  // GET /client/getAll → { data: [...clients], pagination }
  getAllClients: async ({
    companyId,
    page = 1,
    limit = 10,
    searchTerm = '',
    status = 'all',
    sourceProspectId,
  } = {}) => {
    const response = await API.get('/client/getAll', {
      params: {
        companyId,
        page,
        limit,
        searchTerm,
        status,
        ...(sourceProspectId ? { sourceProspectId } : {}),
      },
    });
    return unwrap(response, 'Unable to load clients.');
  },

  // GET /client/getById/:id → client with its projects
  getClientById: async (clientId) => {
    const response = await API.get(`/client/getById/${encodeURIComponent(clientId)}`);
    return unwrap(response, 'Unable to load client details.').data;
  },

  // GET /client/:id/quotations → { data: [accepted quotation + tower + project], summary: { count, totalValue } }
  getClientQuotations: async (clientId) => {
    const response = await API.get(`/client/${encodeURIComponent(clientId)}/quotations`);
    const payload = unwrap(response, 'Unable to load the approved quotations.');
    return { quotations: payload.data || [], summary: payload.summary || { count: 0, totalValue: 0 } };
  },
};

export default ClientService;
