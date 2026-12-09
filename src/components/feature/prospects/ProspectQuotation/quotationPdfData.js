import { getProspectProject } from '@/data/estimationData';
import { buildQuotationDocData } from '@/pdf/Prospect/Quotations/QuotationInvoice';
import { quotationFloorsLabel } from '@/services/quotationService';
import { PERIOD_UNIT_LABELS } from './CreateQuotationForm';

/* ------------------------------------------------------------------ */
/* Saved quotation (GET /quotation/getById) + its BOQ lines → the data */
/* QuotationInvoice (src/pdf/Prospect/Quotations) prints.              */
/* ------------------------------------------------------------------ */

const period = (value, unit) =>
  value === null || value === undefined || value === ''
    ? ''
    : `${value} ${(PERIOD_UNIT_LABELS[unit] || unit || '').toLowerCase()}`.trim();

const joinLine = (...parts) => parts.map((part) => String(part ?? '').trim()).filter(Boolean).join(', ');

/** quotation: from QuotationService.getById; boq: { lines, charges } as on the details page. */
export const toPdfQuotation = (quotation, boq) => {
  const delivery = quotation.delivery || {};
  const estimation = quotation.estimation || {};
  return {
    // quotationCode already ends in -R<n>, so no separate revision is passed
    quotationCode: quotation.quotationCode,
    status: quotation.status,
    title: quotation.title,
    quotationDate: quotation.quotationDate,
    validUntil: quotation.validUntil,
    createdAt: quotation.createdAt,
    // floor-wise quotation: "Tower A (Floors 1, 2, 3)"
    towerName:
      quotation.allFloors === false && quotation.floors?.length
        ? `${quotation.tower?.name || ''} (${quotationFloorsLabel(quotation)})`.trim()
        : quotation.tower?.name || '',
    boqRef: estimation.estimationCode
      ? `${estimation.estimationCode} / V${String(estimation.version ?? 1).padStart(2, '0')}`
      : '',
    boqItems: boq?.lines || [], // { qty, rate, gstPct, labourRate, ... }
    additionalCharges: boq?.charges || [], // { name, amount, gstPct }
    discount: Number(quotation.discountAmount) || 0,
    delivery: {
      warrantyMonths: delivery.warrantyMonths,
      // name of the master dropdown option, e.g. "Date of handover"
      warrantyStartsFrom: delivery.warrantyStartsFrom,
      defectLiabilityMonths: delivery.defectLiabilityMonths,
      deliveryPeriod: period(delivery.deliveryPeriodValue, delivery.deliveryPeriodUnit),
      deliveryLocation: delivery.deliveryLocation,
      mobilisationPeriod:
        delivery.mobilisationDays !== null && delivery.mobilisationDays !== undefined && delivery.mobilisationDays !== ''
          ? `${delivery.mobilisationDays} days`
          : '',
      executionPeriod: period(delivery.executionPeriodValue, delivery.executionPeriodUnit),
    },
    paymentTerms: (quotation.paymentTerms || []).map((term) => ({
      milestone: term.milestoneName,
      percent: Number(term.percent) || 0,
    })),
    scopeInclusions: (quotation.scopeInclusions || []).map((scope) => scope.name).filter(Boolean),
    scopeExclusions: (quotation.scopeExclusions || []).map((scope) => scope.name).filter(Boolean),
    termsAndConditions: (quotation.termsAndConditions || []).map((term) => term.termText).filter(Boolean),
  };
};

/** Prospect (the tab's prospect) → the "Quotation to" block. */
export const toPdfProspect = (prospect = {}) => {
  const project = getProspectProject(prospect) || {};
  const name = prospect.companyName || prospect.prospectName || 'Client';
  return {
    clientName: name,
    projectName: project.projectName || prospect.projectName || prospect.builderProjectName || '',
    location: project.projectLocation || prospect.projectLocation || '',
    legalEntity: {
      name,
      addressLines: [
        prospect.registeredAddress,
        joinLine(prospect.city, prospect.state, prospect.pinCode),
      ].filter((line) => String(line || '').trim()),
      gstin: project.gstin || '',
    },
  };
};

export const buildQuotationPdf = ({ quotation, boq, prospect, company }) =>
  buildQuotationDocData({
    quotation: toPdfQuotation(quotation, boq),
    prospect: toPdfProspect(prospect),
    ...(company ? { company } : {}),
  });
