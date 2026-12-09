import API from './api';

// Backend: /api/quotation (routes/quotationRoutes.js).
// A quotation is for one tower and one APPROVED estimation version (the reference BOQ).
// Status flow: DRAFT → SENT → ACCEPTED | REJECTED | EXPIRED; DRAFT / SENT → CANCELLED.
// Each revision keeps its own BOQ lines (quantity, rate, labour can be changed per revision).
// Editing a DRAFT changes it in place; editing a SENT / REJECTED / EXPIRED / CANCELLED
// quotation saves the changes as the next revision (DRAFT) and the old one becomes read-only
// (a SENT source becomes SUPERSEDED). Only the latest revision can be changed.
// Only one DRAFT or SENT quotation per tower.
// Only one ACCEPTED quotation per tower: it is the final version, locked (no edit / revise), and
// the tower's other quotations can't be created, edited, sent or accepted any more.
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

// Statuses that block a new quotation for the same tower.
export const OPEN_QUOTATION_STATUSES = ['DRAFT', 'SENT'];
// Statuses a new revision can be made from (latest revision only). ACCEPTED is final.
export const REVISABLE_QUOTATION_STATUSES = ['SENT', 'REJECTED', 'EXPIRED', 'CANCELLED'];
// The final, locked status: one per tower.
export const FINAL_QUOTATION_STATUS = 'ACCEPTED';

// towerId (string) -> quotationCode of the tower's ACCEPTED quotation
export const acceptedQuotationByTower = (rows = []) =>
  new Map(
    rows
      .filter((row) => row.status === FINAL_QUOTATION_STATUS)
      .map((row) => [String(row.tower?.id ?? row.towerId), row.quotationCode])
  );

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
   *         items: [{ estimationItemId, quantity, unitPrice, labourInstallationCharge }] (BOQ lines) }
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
