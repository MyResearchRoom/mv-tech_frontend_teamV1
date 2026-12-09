import { useEffect, useMemo, useState } from 'react';
import ProspectEstimationService, { getEstimationErrorMessage } from '@/services/prospectEstimationService';
import CompanyService from '@/services/companyService';
import { BOQ_COMPANY } from '@/utils/boqDocUtils';

/* ------------------------------------------------------------------ */
/* BOQ data from the backend.                                          */
/* Source: GET /prospectEstimation/project/:prospectProjectId/items,   */
/* which returns the LATEST estimation version of every tower of one   */
/* project. Only the prospect's current project is loaded, so towers   */
/* of the prospect's other projects never appear in the BOQ.           */
/* ------------------------------------------------------------------ */

const num = (value) => Number(value) || 0;
const clean = (parts, separator = ', ') => parts.map((p) => String(p ?? '').trim()).filter(Boolean).join(separator);

// Current project of the prospect: the same one Internal Estimation works on (estimationData.js).
export const getCurrentProject = (prospect) =>
  (Array.isArray(prospect?.project) ? prospect.project[0] : prospect?.project) || null;

/** One ITEM line → BOQ line (shape used by buildBOQ in ProspectBOQTab). */
const toLine = (item) => {
  const master = item.masterListItem || {};
  return {
    itemId: item.masterListId != null ? `ML-${item.masterListId}` : null,
    masterListId: item.masterListId ?? null,
    material: master.productName || item.name || `Item #${item.masterListId ?? item.id}`,
    brand: master.brand || '',
    sku: master.itemCode || '',
    modelNo: master.modelNumber || '',
    hsnCode: master.hsnCode || '',
    unit: master.unit || item.unit || 'Nos',
    rate: num(item.unitPrice),
    gstPct: num(item.gstRate ?? master.gstRate),
    system: master.productCategory || master.itemGroup || 'General',
    qty: num(item.quantity),
    ...labourFigures(item, master),
  };
};

// Labour & installation: rate per unit, line amount, its GST % and GST amount (as saved on the estimation).
function labourFigures(item, master) {
  const labour =
    item.labourInstallationAmount != null
      ? num(item.labourInstallationAmount)
      : num(item.quantity) * num(item.labourInstallationCharge);
  const labourGstPct = num(item.labourInstallationGstPercent ?? master.gstForLabourAndInstallationCharges);
  return {
    labourRate: num(item.labourInstallationCharge),
    labour,
    labourGstPct,
    labourGst:
      item.labourInstallationGstAmount != null ? num(item.labourInstallationGstAmount) : (labour * labourGstPct) / 100,
  };
}

/** One OTHER_CHARGE line → BOQ additional charge. */
const toCharge = (charge, tower) => {
  const qty = num(charge.quantity) || 1;
  const taxable = charge.taxableAmount != null ? num(charge.taxableAmount) : qty * num(charge.unitPrice);
  const gstPct = num(charge.gstRate);
  const gstAmount = charge.gstAmount != null ? num(charge.gstAmount) : (taxable * gstPct) / 100;
  return {
    key: `${tower.towerId}-charge-${charge.id}`,
    towerId: tower.towerId,
    towerName: tower.towerName,
    name: charge.name || 'Additional charge',
    remarks: charge.remarks || '',
    taxable,
    gstPct,
    gstAmount,
    finalAmount: charge.totalPrice != null ? num(charge.totalPrice) : taxable + gstAmount,
  };
};

/**
 * API response → { towers, pendingTowers }.
 *   towers:        towers that have an estimation (latest version), with lines + charges
 *   pendingTowers: names of towers of this project without any estimation yet
 */
export function toBOQEstimation(data) {
  const towers = [];
  const pendingTowers = [];

  (data?.towers || []).forEach(({ tower, estimation, items = [], otherCharges = [], floors = [] }) => {
    const towerName = tower?.towerName || `Tower ${tower?.id ?? ''}`.trim();
    if (!estimation) {
      pendingTowers.push(towerName);
      return;
    }
    const base = { towerId: String(tower.id), towerName };
    towers.push({
      ...base,
      estimationId: estimation.id,
      estimationCode: estimation.estimationCode || '',
      version: estimation.version,
      status: estimation.status || '',
      lines: items.map(toLine),
      charges: otherCharges.map((charge) => toCharge(charge, base)),
      // [{ floorId, floorLabel, floorNo, floorType, items: [{ masterListId, quantity }] }], bottom floor first
      floors,
    });
  });

  return { towers, pendingTowers };
}

/**
 * Floor-wise quantity of one master list item in one tower: one entry per floor that uses it,
 * bottom floor first: [{ key, floorLabel, floorType, qty }].
 */
export function floorsForItem(tower, masterListId) {
  if (masterListId == null) return [];
  return (tower?.floors || [])
    .map((floor) => {
      const item = (floor.items || []).find((i) => String(i.masterListId) === String(masterListId));
      return {
        key: floor.floorId != null ? `floor-${floor.floorId}` : `label-${floor.floorLabel}`,
        floorLabel: floor.floorLabel || '—',
        floorType: floor.floorType || '',
        qty: num(item?.quantity),
      };
    })
    .filter((floor) => floor.qty > 0);
}

const cityLine = (city, state, pin) => [clean([city, state]), pin].map((v) => String(v ?? '').trim()).filter(Boolean).join(' ');
const lines = (...values) => values.map((v) => String(v ?? '').trim()).filter(Boolean);
// [label, value] pairs without empty values
const details = (pairs) => pairs.filter(([, value]) => String(value ?? '').trim() !== '');

/**
 * Prospect + its current project → header data for the BOQ print document and Excel.
 *   masterProject: the prospect (master project / builder)       → 1st info box
 *   legalEntity:   the prospect project (current project)         → 2nd info box
 *   code / name / location / boqRefNo: document reference + footer
 * Each box: { title, subtitle?, lines: [address lines], details: [[label, value]] }.
 */
export function toBOQProspect(prospect, project, apiProject) {
  const p = prospect || {};
  const proj = project || {};
  const api = apiProject || {};
  const code = p.prospectId || p.prospectCode || (p.id != null ? `PROS-${p.id}` : '');
  const company = p.companyName || p.prospectName || '';
  const masterName = p.builderProjectName || company;
  const projectName = api.projectName || proj.projectName || p.projectName || '';
  const projectLocation = api.projectLocation || proj.projectLocation || p.projectLocation || '';
  const contact = [p.contactPersonName || p.contactPerson, p.mobileNumber || p.mobile].filter(Boolean).join(' · ');

  return {
    code,
    name: projectName || masterName,
    clientName: company,
    location: projectLocation,
    boqRefNo: code ? `BOQ/${code}` : undefined,

    masterProject: {
      title: masterName || '—',
      subtitle: p.builderProjectName && company && company !== p.builderProjectName ? company : '',
      lines: lines(p.registeredAddress, cityLine(p.city, p.state, p.pinCode)),
      details: details([
        ['Prospect', code],
        ['Type', p.prospectType],
        ['Contact', contact],
        ['Email', p.email],
        // ['GSTIN', p.gstin], // GSTIN disabled for prospects
      ]),
    },

    legalEntity: {
      title: projectName || '—',
      subtitle: projectLocation,
      lines: lines(proj.projectDescription || p.siteAddress, cityLine(proj.city, proj.state, proj.pincode)),
      details: details([
        ['Project type', proj.projectType || p.projectType],
        ['GSTIN', proj.gstin],
        ['PAN', proj.pan],
        ['Contact', proj.contactPerson],
        ['Built-up area', proj.builtUpArea || p.builtUpArea],
      ]),
    },
  };
}

/** Company record (CompanyService.getCompanyDetailsById) → company block of the BOQ document. */
export function toBOQCompany(company) {
  if (!company) return { ...EMPTY_COMPANY };
  const d = company.details || company;
  const gst = (d.gstRegistrations || [])[0] || {};
  const logo = [company.logoUrl, company.logo, d.logoUrl, d.logo].find(
    (value) => typeof value === 'string' && /^(https?:|data:|\/)/i.test(value)
  );
  return {
    name: company.name || d.companyName || EMPTY_COMPANY.name,
    tagline: d.description || EMPTY_COMPANY.tagline,
    address: clean([d.registeredAddress, d.city, d.state, d.pinCode]),
    gstin: gst.gstin || d.gstin || '',
    state: gst.registrationState || d.state || '',
    email: d.officialEmail || d.email || '',
    phone: d.mobileNumber || d.phone || '',
    logoUrl: logo || null,
  };
}

// No company record: name + tagline only; no invented address / GSTIN / contact.
const EMPTY_COMPANY = {
  name: BOQ_COMPANY.name,
  tagline: BOQ_COMPANY.tagline,
  address: '',
  gstin: '',
  state: '',
  email: '',
  phone: '',
  logoUrl: BOQ_COMPANY.logoUrl,
};

/**
 * Loads the BOQ of the prospect's current project and the company block.
 * Returns { loading, error, reload, project, estimation: { towers, pendingTowers }, boqProspect, company }.
 */
export function useProspectBOQ(prospect) {
  const project = getCurrentProject(prospect);
  const projectId = project?.id ?? null;
  const companyId = prospect?.companyId ?? prospect?.company?.id ?? null;

  const [state, setState] = useState({ loading: Boolean(projectId), error: '', data: null });
  const [company, setCompany] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!projectId) {
      setState({ loading: false, error: '', data: null });
      return undefined;
    }
    let active = true;
    setState((current) => ({ ...current, loading: true, error: '' }));
    ProspectEstimationService.getProjectItems(projectId)
      .then((data) => active && setState({ loading: false, error: '', data }))
      .catch((error) => {
        if (active) setState({ loading: false, error: getEstimationErrorMessage(error, 'Unable to load the BOQ.'), data: null });
      });
    return () => {
      active = false;
    };
  }, [projectId, reloadKey]);

  // Company details are only for the PDF / Excel header; a failure keeps the name-only block.
  useEffect(() => {
    if (!companyId) {
      setCompany(null);
      return undefined;
    }
    let active = true;
    CompanyService.getCompanyDetailsById(companyId)
      .then((record) => active && setCompany(record))
      .catch((error) => {
        console.error('BOQ company details error:', error);
        if (active) setCompany(null);
      });
    return () => {
      active = false;
    };
  }, [companyId]);

  // Memoised so the PDF preview (which re-renders on new objects) is rebuilt only when data changes.
  const estimation = useMemo(() => toBOQEstimation(state.data), [state.data]);
  const boqProspect = useMemo(
    () => toBOQProspect(prospect, project, state.data?.prospectProject),
    [prospect, project, state.data]
  );
  const companyBlock = useMemo(() => toBOQCompany(company), [company]);

  return {
    loading: state.loading,
    error: state.error,
    reload: () => setReloadKey((n) => n + 1),
    project,
    estimation,
    boqProspect,
    company: companyBlock,
  };
}
