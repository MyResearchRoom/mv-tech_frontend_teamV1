import API from './api';

// Backend: /api/prospectEstimation (routes/prospectEstimationRoute.js).
// One estimation per tower; DRAFT is edited in place, editing a SENT / REJECTED
// estimation makes the backend create the next version.
const ESTIMATION_API = '/prospectEstimation';

const getPayloadError = (payload, fallback) => {
  const validationMessage = Array.isArray(payload?.errors)
    ? payload.errors.map((item) => item?.msg || item?.message || item).find(Boolean)
    : '';
  return new Error(validationMessage || payload?.message || fallback);
};

const unwrap = (response, fallback) => {
  const payload = response.data;
  if (payload?.success === false || !payload?.data) {
    throw getPayloadError(payload, fallback);
  }
  return payload;
};

// Error message to show for a failed call (backend validation message first).
export const getEstimationErrorMessage = (error, fallback = 'Unable to save the estimation.') => {
  const data = error?.response?.data;
  const validationMessage = Array.isArray(data?.errors)
    ? data.errors.map((item) => (typeof item === 'string' ? item : item?.msg || item?.message)).find(Boolean)
    : '';
  return validationMessage || data?.message || error?.message || fallback;
};

const ProspectEstimationService = {
  /**
   * POST /prospectEstimation/add — creates a tower's estimation (version 1, DRAFT).
   * data: { prospectProjectId, towerId, remarks?,
   *         rooms?:  [{ roomId,  items: [{ masterListId, quantity }] }],
   *         floors?: [{ floorId, items: [{ masterListId, quantity }] }],
   *         charges?: [{ name, unitPrice, quantity?, gstRate?, unit?, remarks? }] }
   * At least one of rooms / floors is required. 409 when the tower already has one.
   * Returns { estimation, ... } (the full estimation the backend saved).
   */
  create: async (data) => {
    const response = await API.post(`${ESTIMATION_API}/add`, data);
    return unwrap(response, 'Unable to create the estimation.').data;
  },

  // PUT /:id/rooms — each listed room gets exactly these items.
  // Returns { data, newVersionCreated, previousEstimationId }.
  saveRoomItems: async (estimationId, rooms) => {
    const response = await API.put(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/rooms`, { rooms });
    return unwrap(response, 'Unable to save room items.');
  },

  // PUT /:id/floors — each listed floor gets exactly these floor-level items.
  saveFloorItems: async (estimationId, floors) => {
    const response = await API.put(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/floors`, { floors });
    return unwrap(response, 'Unable to save floor items.');
  },

  // GET /list?prospectId=&latest= — latest = true (default): latest version of each tower;
  // latest = false: every version (each row has isLatest).
  listByProspect: async (prospectId, { latest = true } = {}) => {
    const response = await API.get(`${ESTIMATION_API}/list`, {
      params: { prospectId, latest, limit: 'all' },
    });
    const payload = response.data;
    if (payload?.success === false || !Array.isArray(payload?.data)) {
      throw getPayloadError(payload, 'Unable to load estimations.');
    }
    return payload.data;
  },

  // GET /list without prospectId — every estimation (BOQ & Estimation screen).
  // latest = true (default): latest version of each tower; latest = false: every version.
  listAll: async ({ latest = true, limit = 'all', ...filters } = {}) => {
    const response = await API.get(`${ESTIMATION_API}/list`, {
      params: { ...filters, latest, limit },
    });
    const payload = response.data;
    if (payload?.success === false || !Array.isArray(payload?.data)) {
      throw getPayloadError(payload, 'Unable to load estimations.');
    }
    return payload.data;
  },

  // PUT /edit/:id — { rooms?, floors?, prices?, charges? } in one call.
  // rooms / floors only change the listed items: new item is added, quantity changes, quantity 0 removes it.
  // DRAFT is changed in place; SENT / REJECTED gets a new version. APPROVED / old versions → 409.
  // Returns { data: { estimation, previousEstimations }, newVersionCreated, previousEstimationId, message }.
  update: async (estimationId, data) => {
    const response = await API.put(`${ESTIMATION_API}/edit/${encodeURIComponent(estimationId)}`, data);
    return unwrap(response, 'Unable to update the estimation.');
  },

  // PUT /:id/prices — { prices: [{ masterListId, unitPrice?, labourInstallationCharge?, gstRate? }] }
  // Same response as update (a SENT / REJECTED estimation gets a new version).
  updatePrices: async (estimationId, prices) => {
    const response = await API.put(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/prices`, { prices });
    return unwrap(response, 'Unable to save prices.');
  },

  // Other charges (transport, testing …). Same response as update.
  // POST /:id/charges — { charges: [{ name, unitPrice, quantity?, gstRate?, unit?, remarks? }] }
  addCharges: async (estimationId, charges) => {
    const response = await API.post(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/charges`, { charges });
    return unwrap(response, 'Unable to add the charge.');
  },

  // PUT /:id/charges/:chargeId — { name?, unitPrice?, quantity?, gstRate?, unit?, remarks? }
  updateCharge: async (estimationId, chargeId, data) => {
    const response = await API.put(
      `${ESTIMATION_API}/${encodeURIComponent(estimationId)}/charges/${encodeURIComponent(chargeId)}`,
      data
    );
    return unwrap(response, 'Unable to update the charge.');
  },

  // DELETE /:id/charges/:chargeId
  deleteCharge: async (estimationId, chargeId) => {
    const response = await API.delete(
      `${ESTIMATION_API}/${encodeURIComponent(estimationId)}/charges/${encodeURIComponent(chargeId)}`
    );
    return unwrap(response, 'Unable to delete the charge.');
  },

  // POST /:id/send — DRAFT → SENT (shares the estimation). Every item needs a unit price.
  // Returns { data: { estimation, previousEstimations }, message }.
  send: async (estimationId) => {
    const response = await API.post(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/send`);
    return unwrap(response, 'Unable to mark the estimation as sent.');
  },

  // POST /:id/approve — SENT → APPROVED (read only from then on). Same response as send.
  approve: async (estimationId) => {
    const response = await API.post(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/approve`);
    return unwrap(response, 'Unable to approve the estimation.');
  },

  // GET /getById/:id → { estimation, previousEstimations }
  // estimation.tower.towerFloors: floor → floorItems / units → rooms → items (masterListItem details)
  // estimation.items: item-wise totals (quantity, price, GST, labour); estimation.otherCharges
  getById: async (estimationId) => {
    const response = await API.get(`${ESTIMATION_API}/getById/${encodeURIComponent(estimationId)}`);
    return unwrap(response, 'Unable to load the estimation.').data;
  },

  // GET /:id/items → item rows of ONE estimation version (no tower layout):
  // { estimation, items: [ITEM lines + masterListItem], otherCharges, summary }
  getItems: async (estimationId) => {
    const response = await API.get(`${ESTIMATION_API}/${encodeURIComponent(estimationId)}/items`);
    return unwrap(response, 'Unable to load the BOQ items.').data;
  },

  // GET /project/:prospectProjectId/items → latest estimation version of every tower of ONE project:
  // { prospectProject, towers: [{ tower, estimation|null, items: [ITEM lines + masterListItem], otherCharges }],
  //   masterListTotals }
  getProjectItems: async (prospectProjectId) => {
    const response = await API.get(`${ESTIMATION_API}/project/${encodeURIComponent(prospectProjectId)}/items`);
    return unwrap(response, 'Unable to load the BOQ.').data;
  },

  // GET /tower/:towerId/latest → { estimation, previousEstimations }
  getLatestByTower: async (towerId) => {
    const response = await API.get(`${ESTIMATION_API}/tower/${encodeURIComponent(towerId)}/latest`);
    return unwrap(response, 'Unable to load the estimation.').data;
  },
};

export default ProspectEstimationService;
