import API from './api';

// Backend: /api/quotation (routes/quotationRoutes.js).
// A quotation is for one tower and one APPROVED estimation version (the reference BOQ).
// Status flow: DRAFT → SENT → ACCEPTED | REJECTED | EXPIRED; DRAFT / SENT → CANCELLED.
// Each revision keeps its own BOQ lines (quantity, rate, labour can be changed per revision).
// Editing a DRAFT changes it in place; editing a SENT / REJECTED / EXPIRED / CANCELLED
// quotation saves the changes as the next revision (DRAFT) and the old one becomes read-only
// (a SENT source becomes SUPERSEDED). Only the latest revision can be changed.
// Floors: a quotation covers selected floors of its tower (allFloors / floors). A floor can be in
// only one DRAFT, SENT or ACCEPTED quotation, so a tower can be quoted in parts (floors 1-6 now,
// 7-10 later). An ACCEPTED quotation is final and locked (no edit / revise); another quotation
// sharing its floors can't be edited, sent or accepted. Each accepted quotation becomes a project.
const QUOTATION_API = '/quotation';

export const QUOTATION_STATUS_LABELS = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  SUPERSEDED: 'Superseded',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
};

// Open statuses: their floors can't be quoted again until they are completed or cancelled.
export const OPEN_QUOTATION_STATUSES = ['DRAFT', 'SENT'];
// Statuses a new revision can be made from (latest revision only). ACCEPTED is final.
export const REVISABLE_QUOTATION_STATUSES = ['SENT', 'REJECTED', 'EXPIRED', 'CANCELLED'];
// The final, locked status: one per floor.
export const FINAL_QUOTATION_STATUS = 'ACCEPTED';

// "All floors" or "Floors B1, G, 1, 2" (list rows and details carry allFloors / floors)
export const quotationFloorsLabel = (quotation) => {
  if (!quotation || quotation.allFloors === undefined) return '';
  if (quotation.allFloors || !quotation.floors?.length) return 'All floors';
  const labels = quotation.floors.map((floor) => floor.floorLabel);
  return `Floor${labels.length === 1 ? '' : 's'} ${labels.length > 12 ? `${labels.slice(0, 12).join(', ')} … (+${labels.length - 12})` : labels.join(', ')}`;
};

// Do two quotations of the same tower share a floor? (no floors = every floor)
export const quotationFloorsOverlap = (a, b) => {
  if (String(a.tower?.id ?? a.towerId) !== String(b.tower?.id ?? b.towerId)) return false;
  const aAll = a.allFloors !== false || !a.floors?.length;
  const bAll = b.allFloors !== false || !b.floors?.length;
  if (aAll || bAll) return true;
  const ids = new Set(a.floors.map((floor) => String(floor.floorId)));
  return b.floors.some((floor) => ids.has(String(floor.floorId)));
};

// Code of another ACCEPTED quotation that shares a floor with row ('' when none): row is then locked.
export const acceptedQuotationSharingFloors = (row, rows = []) => {
  if (row.status === FINAL_QUOTATION_STATUS) return '';
  const match = rows.find(
    (other) =>
      other.status === FINAL_QUOTATION_STATUS &&
      other.quotationNo !== row.quotationNo &&
      quotationFloorsOverlap(row, other)
  );
  return match?.quotationCode || '';
};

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
export const getQuotationErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  const data = error?.response?.data;
  const validationMessage = Array.isArray(data?.errors)
    ? data.errors.map((item) => (typeof item === 'string' ? item : item?.msg || item?.message)).find(Boolean)
    : '';
  return validationMessage || data?.message || error?.message || fallback;
};

const byId = (id) => encodeURIComponent(id);

const QuotationService = {
  // GET /approvedEstimations?prospectId=&towerId= → reference BOQ options
  // [{ id, towerId, towerName, estimationCode, version, label, amount, subTotal, gstTotal, labourTotal, approvedAt }]
  getApprovedEstimations: async ({ prospectId, towerId } = {}) => {
    const response = await API.get(`${QUOTATION_API}/approvedEstimations`, {
      params: { prospectId, ...(towerId ? { towerId } : {}) },
    });
    return unwrap(response, 'Unable to load the approved BOQs.').data;
  },

  // GET /estimationFloors/:estimationId?exceptQuotationId= → floors of the BOQ's tower
  // { estimationId, towerId, totals: { estimationItemId: qty },
  //   floors: [{ floorId, floorLabel, floorNo, floorZone,
  //              takenBy: { id, quotationCode, status } | null, quantities: { estimationItemId: qty } }] }
  // exceptQuotationId: the quotation being edited (its own floors are not "taken").
  getEstimationFloors: async (estimationId, exceptQuotationId) => {
    const response = await API.get(`${QUOTATION_API}/estimationFloors/${byId(estimationId)}`, {
      params: exceptQuotationId ? { exceptQuotationId } : {},
    });
    return unwrap(response, 'Unable to load the floors of the BOQ.').data;
  },

  // GET /list → { data: [quotation], pagination }
  // params: prospectId, prospectProjectId, towerId, estimationId, companyId,
  //         status ('DRAFT' or 'DRAFT,SENT'), latestOnly (true), searchTerm, page, limit ('all')
  list: async (params = {}) => {
    const query = Object.fromEntries(
      Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : String(value)])
    );
    const response = await API.get(`${QUOTATION_API}/list`, { params: query });
    const payload = unwrap(response, 'Unable to load the quotations.');
    return { data: Array.isArray(payload.data) ? payload.data : [], pagination: payload.pagination || null };
  },

  // GET /getById/:id → quotation with payment terms, scopes and terms
  getById: async (id) => {
    const response = await API.get(`${QUOTATION_API}/getById/${byId(id)}`);
    return unwrap(response, 'Unable to load the quotation.').data;
  },

  // GET /revisions/:quotationNo (QT-2026-0001) → every revision, oldest first
  getRevisions: async (quotationNo) => {
    const response = await API.get(`${QUOTATION_API}/revisions/${byId(quotationNo)}`);
    return unwrap(response, 'Unable to load the revisions.').data;
  },

  /**
   * POST /add → the saved quotation (DRAFT, revision 1).
   * data: { prospectId, towerId, estimationId, title, quotationDate, validUntil (YYYY-MM-DD),
   *         paymentTerms: [{ milestoneName, percent }] (total 100),
   *         delivery: { deliveryPeriodValue, deliveryPeriodUnit, deliveryLocation, mobilisationDays,
   *                     executionPeriodValue, executionPeriodUnit, warrantyMonths, warrantyStartsFromId,
   *                     defectLiabilityMonths },
   *         scopeInclusionIds, scopeExclusionIds, termsAndConditions: [text], remarks,
   *         items: [{ estimationItemId, quantity, unitPrice, labourInstallationCharge }] (BOQ lines),
   *         floorIds: [floorId] (floors to quote; every floor when left out) }
   */
  create: async (data) => {
    const response = await API.post(`${QUOTATION_API}/add`, data);
    return unwrap(response, 'Unable to create the quotation.');
  },

  // PUT /edit/:id (latest revision only; same body as create, the tower can't change).
  // DRAFT: saved in place. Other statuses: saved as the next revision; data is that new revision.
  update: async (id, data) => {
    const response = await API.put(`${QUOTATION_API}/edit/${byId(id)}`, data);
    return unwrap(response, 'Unable to save the quotation.');
  },

  // DELETE /delete/:id (DRAFT only; deleting a draft revision brings back the one it replaced)
  remove: async (id) => {
    const response = await API.delete(`${QUOTATION_API}/delete/${byId(id)}`);
    return unwrap(response, 'Unable to delete the quotation.');
  },

  // POST /:id/send   DRAFT → SENT
  send: async (id) => {
    const response = await API.post(`${QUOTATION_API}/${byId(id)}/send`);
    return unwrap(response, 'Unable to mark the quotation as sent.');
  },

  // POST /:id/accept   SENT → ACCEPTED
  accept: async (id, remarks) => {
    const response = await API.post(`${QUOTATION_API}/${byId(id)}/accept`, remarks ? { remarks } : {});
    return unwrap(response, 'Unable to accept the quotation.');
  },

  // POST /:id/reject   SENT → REJECTED (reason required, at most 500 characters)
  reject: async (id, reason) => {
    const response = await API.post(`${QUOTATION_API}/${byId(id)}/reject`, { reason });
    return unwrap(response, 'Unable to reject the quotation.');
  },

  // POST /:id/cancel   DRAFT / SENT → CANCELLED
  cancel: async (id, remarks) => {
    const response = await API.post(`${QUOTATION_API}/${byId(id)}/cancel`, remarks ? { remarks } : {});
    return unwrap(response, 'Unable to cancel the quotation.');
  },

  // POST /:id/revise → the new DRAFT revision. data: { estimationId?, quotationDate?, validUntil? }
  revise: async (id, data = {}) => {
    const response = await API.post(`${QUOTATION_API}/${byId(id)}/revise`, data);
    return unwrap(response, 'Unable to create the revision.');
  },
};

export default QuotationService;
