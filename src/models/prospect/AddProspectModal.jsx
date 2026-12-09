import { useEffect, useRef, useState } from 'react';

import {
  X,
  UserPlus,
  UploadCloud,
  FileText,
  Trash2,
  Copy,
  Plus,
  Building2,
  Search,
  Loader2,
} from 'lucide-react';

import TowerBuildingSection from './TowerBuildingSection';
import AddOptionModal from '../AddOptionModal';
import AddMoreButton from '@/components/common/AddMoreButton';
import FormManagedSelect from '@/components/common/FormManagedSelect';
import ConfirmationModal from '@/components/common/ConfirmationModal';
import deleteMasterOption from '@/utils/deleteMasterOption';
import renameMasterOption from '@/utils/renameMasterOption';
import {
  createFloorConfig,
  isUpperFloorRecord,
  lowerFloorRowsFromApi,
  savedLabelOffsetOf,
  validateTowerFloors,
} from '@/utils/towerFloors';

import { useDispatch } from 'react-redux';
import { showToast } from '@/store/slices/uiSlice';
import ProspectService from '@/services/prospectService';
import MasterDropdownService, {
  MASTER_TYPE_CODES,
} from '@/services/masterDropdownService';
// used by the legal entity GST fetch (prospect-level GSTIN / PAN stay disabled)
import GSTService from '@/services/gstService';
import useActiveCompany from '@/hooks/useActiveCompany';
import {
  FormInput,
  FormSelect,
}from '@/components/common/FormFields';

export const prospectTypes = [
  'Individual',
  'Company',
  'Builder / Developer',
  'Contractor',
  'Consultant',
  'Other',
];

export const projectTypes = [

  'Private limited Company',

  'Public limited Company',

  'LLP',

  'Partnership Firm',

  'Proprietorship',

  'joint venture',

  'Special Purpose Vehicle(SPV)',

  'Other',

  'Residential',

  'Commercial',

  'Industrial',

  'Mixed Use',

];

export const MasterprojectTypes = [

  'Township Development',

  'Mixed-use Development',

  'Residential Development',

  'Commercial Development',

  'Infrastructure Project',

  'Residential',

];

export const projectStatuses = [

  'Concept / Planning',

  'Under Construction',

  'Retrofit / Operational',

];

const employees = [
  'Priya Nair',
  'Vikram Shah',
  'Rohan Mehta',
];

const countries = ['India'];

// Prospect form selects loaded from master_dropdown_values by typeCode.
const PROSPECT_MASTER_TYPE_CODES = [
  MASTER_TYPE_CODES.PROSPECT_TYPE,
  MASTER_TYPE_CODES.BUILDER_PROJECT_TYPE,
  MASTER_TYPE_CODES.PROJECT_TYPE,
  MASTER_TYPE_CODES.PROJECT_STATUS,
  MASTER_TYPE_CODES.FIRE_AUTHORITY,
];

// Prospect form dropdowns that can be added to / deleted from the master table.
// Keys are the select names.
const PROSPECT_OPTION_CONFIG = {
  prospectTypeId: {
    typeCode: MASTER_TYPE_CODES.PROSPECT_TYPE,
    title: 'Add Prospect Type',
    label: 'Prospect Type',
  },
  builderProjectTypeId: {
    typeCode: MASTER_TYPE_CODES.BUILDER_PROJECT_TYPE,
    title: 'Add Master Project Type',
    label: 'Master Project Type',
  },
  projectTypeId: {
    typeCode: MASTER_TYPE_CODES.PROJECT_TYPE,
    title: 'Add Project / Legal Entity Type',
    label: 'Legal Entity Type',
  },
  projectStatusId: {
    typeCode: MASTER_TYPE_CODES.PROJECT_STATUS,
    title: 'Add Project Status',
    label: 'Project Status',
  },
  fireAuthorityId: {
    typeCode: MASTER_TYPE_CODES.FIRE_AUTHORITY,
    title: 'Add Governing Fire Authority',
    label: 'Governing Fire Authority',
  },
};

const toSelectOptions = (values = []) =>
  values.map((value) => ({ value: String(value.id), label: value.name }));

// Saved id, or (for older records with only text) the id whose name matches.
const getSelectedMasterId = (values = [], id, name) => {
  if (id) return String(id);
  const match = values.find(
    (value) =>
      String(value.name).toLowerCase() === String(name || '').toLowerCase()
  );
  return match ? String(match.id) : '';
};

const getMasterName = (values = [], id) =>
  values.find((value) => String(value.id) === String(id))?.name || '';

const MAX_FILES = 5;


const getApiResponseMessage = (data, fallback) => {

  const firstValidationMessage = Array.isArray(data?.errors)

    ? data.errors.find(

        (validationError) =>

          typeof validationError?.msg === 'string' &&

          validationError.msg.trim()

      )?.msg

    : '';

  return firstValidationMessage || data?.message || fallback;

};

function normalizeWebsite(value) {
  const website = value.trim();
if (!website) return '';
 const normalizedWebsite = /^[a-z][a-z\d+.-]*:\/\//i.test(website)
    ? website

    : `https://${website}`;

  try {

    const url = new URL(normalizedWebsite);

    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {

      return null;

    }

    return url.toString();

  } catch {

    return null;

  }

}

// "Add a new master project" choice in Section B.
const NEW_MASTER_PROJECT = '__new__';

// The master projects a builder already has: from its original prospect and every copy
// (getProspectById returns the copies), one entry per name, with the prospects using it.
const builderMasterProjects = (original) => {
  const byName = new Map();
  [original, ...(Array.isArray(original?.copies) ? original.copies : [])].forEach((record) => {
    const name = String(record?.builderProjectName || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (!byName.has(key)) {
      byName.set(key, {
        key,
        name,
        typeId: record.builderProjectTypeId ?? record.builderProjectTypeMaster?.id ?? '',
        type: record.builderProjectType || record.builderProjectTypeMaster?.name || '',
        codes: [],
      });
    }
    if (record.prospectCode) byName.get(key).codes.push(record.prospectCode);
  });
  return [...byName.values()];
};

// Add form only: search an existing prospect and copy its basic / builder details
// (Section A) into the form. Nothing else (project, towers, documents) is copied.
// Only original prospects are listed (one per builder); the new prospect is saved
// with copiedFromProspectId = the picked one.
function CopyFromProspect({ companyId, loading, copiedFrom, onPick, onUnlink }) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ loading: false, error: '', results: [] });
  const boxRef = useRef(null);

  // Search as the user types (debounced).
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setState((current) => ({ ...current, loading: true, error: '' }));
      ProspectService.getAllProspects({ companyId, searchTerm: term.trim(), page: 1, limit: 8, originalsOnly: true })
        .then(({ prospects }) => active && setState({ loading: false, error: '', results: prospects }))
        .catch((error) =>
          active && setState({ loading: false, error: error?.message || 'Unable to load prospects.', results: [] })
        );
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, open, companyId]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (prospect) => {
    setOpen(false);
    setTerm('');
    onPick(prospect);
  };

  return (
    <div ref={boxRef} className="relative rounded-xl border border-dashed border-brand-300 bg-brand-50/40 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-800">Copy from an existing prospect</p>
          <p className="text-xs text-slate-500">
            Same builder? Pick a prospect to fill the Basic Prospect / Builder Details below.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false);
              if (event.key === 'Enter') event.preventDefault(); // don't submit the form
            }}
            disabled={loading}
            placeholder="Search by name, contact or mobile"
            aria-label="Search existing prospects"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15 disabled:opacity-60"
          />
          {loading && (
            <Loader2 size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-brand-600" />
          )}

          {open && (
            <div className="absolute right-0 z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg sm:w-96">
              {state.loading ? (
                <p className="px-3 py-3 text-xs text-slate-500">Searching…</p>
              ) : state.error ? (
                <p className="px-3 py-3 text-xs text-red-600">{state.error}</p>
              ) : !state.results.length ? (
                <p className="px-3 py-3 text-xs text-slate-500">No prospect found.</p>
              ) : (
                state.results.map((prospect) => (
                  <button
                    key={prospect.id}
                    type="button"
                    onClick={() => pick(prospect)}
                    className="block w-full px-3 py-2 text-left hover:bg-slate-50"
                  >
                    <span className="block truncate text-sm font-semibold text-slate-800">
                      {prospect.prospectName || '—'}
                      {prospect.prospectId && (
                        <span className="ml-1.5 text-[11px] font-medium text-slate-400">{prospect.prospectId}</span>
                      )}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {[prospect.contactPersonName, prospect.mobileNumber, prospect.city].filter(Boolean).join(' · ') || '—'}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
      {copiedFrom && (
        <p className="mt-2 text-xs text-emerald-700">
          Copied from{' '}
          <span className="font-semibold">
            {copiedFrom.name}
            {copiedFrom.code ? ` (${copiedFrom.code})` : ''}
          </span>
          . This prospect will be saved as the same builder. Review the details below before saving.{' '}
          <button type="button" onClick={onUnlink} className="font-semibold text-brand-600 hover:underline">
            Not the same builder
          </button>
        </p>
      )}
    </div>
  );
}

function Section({ number, title, subtitle, children }) {
  return (

    <section className="overflow-hidden rounded-xl border border-slate-200">

      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">

        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-semibold text-white">

          {number}

        </span>

        <div>

          <h2 className="text-sm font-semibold text-slate-800">

            {title}

          </h2>

          {subtitle && (

            <p className="text-[11px] text-slate-500">{subtitle}</p>

          )}

        </div>

      </div>

      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">

        {children}

      </div>

    </section>

  );

}

function Field({ children, span = false }) {

  return <div className={span ? 'sm:col-span-2' : ''}>{children}</div>;

}

function TextAreaField({

  label,

  name,

  placeholder,

  required = false,

  rows = 3,

  defaultValue = '',

}) {

  return (

    <div className="w-full">

      <label

        htmlFor={name}

        className="mb-1.5 block text-xs font-semibold text-slate-700"

      >

        {label}

        {required && <span className="ml-1 text-red-500">*</span>}

      </label>

      <textarea

        id={name}

        name={name}

        rows={rows}

        placeholder={placeholder}

        required={required}

        defaultValue={defaultValue}

        className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"

      />

    </div>

  );

}

export default function AddProspectModal({
  open,
  onClose,
  onSubmit,
  prospect: initialProspect = null,
  isEdit = false,
  employeesList = employees,
}) {

  const dispatch = useDispatch();

  const { activeCompany } = useActiveCompany();

  const [prospect, setProspect] = useState(initialProspect);

  const [existingDocuments, setExistingDocuments] = useState([]);

  const [selectedFiles, setSelectedFiles] = useState([]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isFetchingProspect, setIsFetchingProspect] = useState(false);

  const [gstLoading, setGstLoading] = useState(false);

  const [legalEntityGstLoading, setLegalEntityGstLoading] = useState(false);

  // "Copy from an existing prospect" (add form only)
  const [copyLoading, setCopyLoading] = useState(false);
  // { id, code, name } of the original prospect the details came from; saved as copiedFromProspectId
  const [copiedFrom, setCopiedFrom] = useState(null);
  // That builder's master projects, and which one is used (key, NEW_MASTER_PROJECT or '')
  const [masterProjects, setMasterProjects] = useState([]);
  const [masterChoice, setMasterChoice] = useState('');

  const [towerBuildings, setTowerBuildings] = useState([

    { id: 'tower-1', towerName: 'Tower A', usageOccupancy: '', occupancyId: '', status: '', statusId: '', height: '', floorsAboveGround: '', basements: '', podiums: '', builtUpArea: '', floorConfig: [], floorsOpen: false },

  ]);

  const [masterOptions, setMasterOptions] = useState({});

  const formRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    let isMounted = true;

    Promise.all(
      PROSPECT_MASTER_TYPE_CODES.map(async (typeCode) => {
        try {
          return [typeCode, await MasterDropdownService.getAllByTypeCode(typeCode)];
        } catch (error) {
          console.error(`Failed to load ${typeCode} values:`, error);
          return [typeCode, []];
        }
      })
    ).then((entries) => {
      if (isMounted) setMasterOptions(Object.fromEntries(entries));
    });

    return () => {
      isMounted = false;
    };
  }, [open]);

  const prospectTypeValues = masterOptions[MASTER_TYPE_CODES.PROSPECT_TYPE] || [];
  const builderProjectTypeValues =
    masterOptions[MASTER_TYPE_CODES.BUILDER_PROJECT_TYPE] || [];
  const projectTypeValues = masterOptions[MASTER_TYPE_CODES.PROJECT_TYPE] || [];
  const projectStatusValues = masterOptions[MASTER_TYPE_CODES.PROJECT_STATUS] || [];
  const fireAuthorityValues = masterOptions[MASTER_TYPE_CODES.FIRE_AUTHORITY] || [];

  // Selects are uncontrolled; remount them once options / prospect data arrive
  // so defaultValue picks the saved id.
  // ---- Add / delete master dropdown values (same flow as Add Company) ----
  const [addOptionConfig, setAddOptionConfig] = useState(null);
  const [deleteOptionTarget, setDeleteOptionTarget] = useState(null);
  const [isDeletingOption, setIsDeletingOption] = useState(false);
  // Option being renamed: { field, id, name, typeCode, label }
  const [editOptionTarget, setEditOptionTarget] = useState(null);
  // A value just added is selected once its option is rendered.
  const [pendingSelect, setPendingSelect] = useState(null);

  const optionValuesFor = (field) =>
    masterOptions[PROSPECT_OPTION_CONFIG[field].typeCode] || [];

  const handleAddMore = (field) => {
    setAddOptionConfig({ field, ...PROSPECT_OPTION_CONFIG[field] });
  };

  const handleOptionSaved = (record) => {
    const { field, typeCode, label } = addOptionConfig;

    setMasterOptions((previous) => ({
      ...previous,
      [typeCode]: [...(previous[typeCode] || []), { id: record.id, name: record.name }].sort(
        (a, b) => String(a.name).localeCompare(String(b.name))
      ),
    }));
    setPendingSelect({ field, value: String(record.id) });
    setAddOptionConfig(null);
    notifySuccess(`${label} added successfully.`);
  };

  useEffect(() => {
    if (!pendingSelect) return;
    const select = formRef.current?.elements.namedItem(pendingSelect.field);
    if (select) select.value = pendingSelect.value;
    setPendingSelect(null);
  }, [masterOptions, pendingSelect]);

  // Pencil icon clicked in a FormManagedSelect: open the rename dialog.
  const handleEditOption = (field, option) => {
    const id = Number(option?.value);
    const record = optionValuesFor(field).find((value) => value.id === id);

    if (!record) {
      notifyError('Unable to find this option. Please reopen the form.');
      return;
    }

    setEditOptionTarget({
      field,
      id: record.id,
      name: record.name,
      typeCode: PROSPECT_OPTION_CONFIG[field].typeCode,
      label: PROSPECT_OPTION_CONFIG[field].label,
    });
  };

  // The select's value is the id, so only the option's label changes.
  const handleOptionRenamed = (record) => {
    const { typeCode, label } = editOptionTarget;

    setMasterOptions((previous) => ({
      ...previous,
      [typeCode]: renameMasterOption(previous[typeCode], record),
    }));
    setEditOptionTarget(null);
    notifySuccess(`${label} updated successfully.`);
  };

  // Trash icon clicked in a FormManagedSelect: ask for confirmation first.
  const handleDeleteOption = (field, option) => {
    const id = Number(option?.value);
    const record = optionValuesFor(field).find((value) => value.id === id);

    if (!record) {
      notifyError('Unable to find this option. Please reopen the form.');
      return;
    }

    setDeleteOptionTarget({
      field,
      id: record.id,
      name: record.name,
      typeCode: PROSPECT_OPTION_CONFIG[field].typeCode,
      label: PROSPECT_OPTION_CONFIG[field].label,
    });
  };

  const confirmDeleteOption = async () => {
    if (!deleteOptionTarget) return;
    const { id, typeCode, label } = deleteOptionTarget;

    await deleteMasterOption({
      id,
      label,
      dispatch,
      setLoading: setIsDeletingOption,
      onSuccess: () =>
        setMasterOptions((previous) => ({
          ...previous,
          [typeCode]: (previous[typeCode] || []).filter((value) => value.id !== id),
        })),
    });

    setDeleteOptionTarget(null);
  };

  const masterSelectKey = `${prospect?.id ?? 'new'}-${
    isFetchingProspect ? 'loading' : 'ready'
  }-${Object.keys(masterOptions).length}`;

  const notifyError = (message) => {

    dispatch(showToast({

      type: 'error',

      message,

    }));

  };

  const notifySuccess = (message) => {

    dispatch(showToast({

      type: 'success',

      message,

    }));

  };

  useEffect(() => {

    if (!open) return;

    setProspect(initialProspect);

    setExistingDocuments([]);

    setSelectedFiles([]);

    setIsSubmitting(false);

    setGstLoading(false);

    setLegalEntityGstLoading(false);

    setCopyLoading(false);

    setCopiedFrom(null);

    setMasterProjects([]);

    setMasterChoice('');

    setTowerBuildings([]);

    if (!isEdit || !initialProspect?.id) {

      setIsFetchingProspect(false);

      return;

    }

    let isMounted = true;

    const fetchProspect = async () => {

      try {

        setIsFetchingProspect(true);

        const response = await ProspectService.getProspectByIdForEdit(

          initialProspect.id

        );

        if (!response?.success || !response?.data) {

          throw new Error(

            getApiResponseMessage(response, 'Unable to fetch prospect details.')

          );

        }

        const data = response.data;

        const project = Array.isArray(data.project)

          ? data.project[0] || {}

          : data.project || {};

        const savedTowerBuildings =
          project.towers || project.towerBuildings || data.towerBuildings || [];

        if (!isMounted) return;

        setTowerBuildings(

          Array.isArray(savedTowerBuildings) && savedTowerBuildings.length

            ? savedTowerBuildings.map((tower, index) => ({

                id: tower.id || `tower-${Date.now()}-${index}`,

                towerName: tower.towerName || `Tower ${String.fromCharCode(65 + index)}`,

                // set when this tower is already a project: shown locked and not sent on save
                convertedProject: tower.convertedProject || null,

                usageOccupancy: tower.occupancy || tower.usageOccupancy || '',
                occupancyId: tower.occupancyId ?? tower.occupancyMaster?.id ?? '',
                status: tower.status || '',
                statusId: tower.statusId ?? tower.statusMaster?.id ?? '',
                height: tower.heightM ?? tower.height ?? '',
                floorsAboveGround: tower.floorsAboveGround ?? tower.floors ?? '',
                basements: tower.basements ?? '',
                podiums: tower.podiums ?? '',
                // Lower floors (podium, stilt ...) grouped by type, bottom to top.
                // Older API data without them keeps using the podium count.
                ...(Array.isArray(tower.lowerFloors)
                  ? { lowerFloors: lowerFloorRowsFromApi(tower.lowerFloors) }
                  : {}),
                builtUpArea: tower.builtUpArea ?? '',
                // Highest saved floorNo (structural floors too): new floors are
                // numbered after it, which gives their labels.
                maxSavedFloorNo: Math.max(
                  0,
                  ...(tower.floorRecords || [])
                    .map((floor) => Number(floor.floorNo))
                    .filter(Number.isFinite)
                ),
                // Upper floors are labelled from 1 after the lower floors; this lets the
                // form label new floors the same way the backend does.
                savedLabelOffset: savedLabelOffsetOf(tower.floorRecords || []),
                floorConfig: (Array.isArray(tower.floorRecords)
                  ? tower.floorRecords
                  : Array.isArray(tower.floorConfig)
                    ? tower.floorConfig
                    : []
                )
                  // only upper floors are edited as rows; basements, ground and
                  // lower floors come from the counts / lower floor rows
                  .filter(isUpperFloorRecord)
                  .map((floor, floorIndex) =>
                    createFloorConfig(floorIndex + 1, floor)
                  ),
                floorsOpen: Array.isArray(tower.floorRecords)
                  ? tower.floorRecords.length > 0
                  : Array.isArray(tower.floorConfig) &&
                    tower.floorConfig.length > 0,
              }))

            : []

        );

        setProspect({

          ...data,

          // Basic prospect details

          prospectType: data.prospectType || '',

          prospectTypeId: data.prospectTypeId ?? data.prospectTypeMaster?.id ?? '',

          prospectName: data.companyName || data.prospectName || '',

          builderProjectName: data.builderProjectName || '',

          builderProjectType: data.builderProjectType || '',

          builderProjectTypeId:
            data.builderProjectTypeId ?? data.builderProjectTypeMaster?.id ?? '',

          contactPersonName: data.contactPerson || data.contactPersonName || '',

          mobileNumber: data.mobile || data.mobileNumber || '',

          // Project details

          projectName: project.projectName || '',

          projectType: project.projectType || '',

          projectTypeId: project.projectTypeId ?? project.projectTypeMaster?.id ?? '',

          projectId: project.id ?? data.projectId,

          projectLocation: project.projectLocation || '',

          projectStatus: project.projectStatus || '',

          projectStatusId:
            project.projectStatusId ?? project.projectStatusMaster?.id ?? '',

          builtUpArea: project.builtUpArea ?? '',

          buildingsTowers: project.towers ?? project.buildingsTowers ?? '',

          floors: project.floors ?? '',

          basements: project.basements ?? '',

          siteAddress: project.siteAddress || project.projectDescription || '',

          expectedTimeline: project.expectedTimeline || '',

          governingFireAuthority:

            project.fireAuthority || project.governingFireAuthority || '',

          fireAuthorityId:
            project.fireAuthorityId ?? project.fireAuthorityMaster?.id ?? '',

          fireSafetyRequirements:

            project.fireRequirements || project.fireSafetyRequirements || '',



          // Legal entity details

          legalEntityGstin: data.legalEntityGstin || project.gstin || project.legalEntityGstin || '',

          legalEntityPan: data.legalEntityPan || project.pan || project.legalEntityPan || '',

          legalEntityCity: data.legalEntityCity || project.city || project.legalEntityCity || '',

          legalEntityState: data.legalEntityState || project.state || project.legalEntityState || '',

          legalEntityPinCode: data.legalEntityPinCode || project.pincode || project.pinCode || project.legalEntityPinCode || '',

          legalEntityContactPerson: data.legalEntityContactPerson || project.contactPerson || project.legalEntityContactPerson || '',

          legalEntityEmail: data.legalEntityEmail || project.email || '',

          legalEntityMobile: data.legalEntityMobile || project.mobile || '',

          legalEntityWebsite: data.legalEntityWebsite || project.website || '',

          legalEntityAuthority: data.legalEntityAuthority || project.legalEntityAuthority || '',

          projectRecordStatus: project.status || 'ACTIVE',

        });

        setExistingDocuments(data.documents || []);

      } catch (fetchError) {

        if (isMounted) {

          notifyError(

            getApiResponseMessage(

              fetchError?.response?.data,

              fetchError?.message || 'Unable to fetch prospect details.'

            )

          );

        }

      } finally {

        if (isMounted) {

          setIsFetchingProspect(false);

        }

      }

    };

    fetchProspect();

    return () => {

      isMounted = false;

    };

  }, [open, initialProspect?.id, isEdit]);

  if (!open) return null;

  // Section B: use one of the builder's master projects, or clear it for a new one.
  const applyMasterChoice = (key, list = masterProjects) => {
    const form = formRef.current;
    const nameField = form?.elements.namedItem('builderProjectName');
    const typeField = form?.elements.namedItem('builderProjectTypeId');
    const chosen = list.find((item) => item.key === key);

    if (key === NEW_MASTER_PROJECT || !chosen) {
      if (nameField) nameField.value = '';
      if (typeField) typeField.value = '';
      if (key === NEW_MASTER_PROJECT) nameField?.focus();
    } else {
      if (nameField) nameField.value = chosen.name;
      if (typeField) {
        typeField.value = getSelectedMasterId(builderProjectTypeValues, chosen.typeId, chosen.type);
      }
    }
    setMasterChoice(key);
  };

  const unlinkBuilder = () => {
    setCopiedFrom(null);
    setMasterProjects([]);
    setMasterChoice('');
  };

  // Fill Section A (Basic Prospect / Builder Details) from an existing prospect.
  // The fields are set in place, so whatever was typed in the other sections stays.
  const copyFromProspect = async (picked) => {
    try {
      setCopyLoading(true);
      const response = await ProspectService.getProspectByIdForEdit(picked.id);
      if (!response?.success || !response?.data) {
        throw new Error(getApiResponseMessage(response, 'Unable to fetch prospect details.'));
      }
      const data = response.data;

      const values = {
        prospectTypeId: getSelectedMasterId(
          prospectTypeValues,
          data.prospectTypeId ?? data.prospectTypeMaster?.id,
          data.prospectType
        ),
        prospectName: data.companyName || data.prospectName || '',
        contactPersonName: data.contactPerson || data.contactPersonName || '',
        designation: data.designation || '',
        mobileNumber: data.mobile || data.mobileNumber || '',
        alternateContact: data.alternateContact || '',
        email: data.email || '',
        website: data.website || '',
        registeredAddress: data.registeredAddress || '',
        country: data.country || 'India',
        city: data.city || '',
        state: data.state || '',
        pinCode: data.pinCode || data.pincode || '',
      };

      const form = formRef.current;
      Object.entries(values).forEach(([name, value]) => {
        const field = form?.elements.namedItem(name);
        if (field && 'value' in field) field.value = value;
      });

      const name = values.prospectName || picked.prospectName || 'the selected prospect';
      setCopiedFrom({
        id: data.id ?? picked.id,
        code: data.prospectCode || picked.prospectId || '',
        name,
      });

      // Section B: the builder's master projects. One → use it; several → the user picks
      // (or adds a new one); none → left for the user to enter.
      const projects = builderMasterProjects(data);
      setMasterProjects(projects);
      if (projects.length === 1) applyMasterChoice(projects[0].key, projects);
      else applyMasterChoice('', projects);
      notifySuccess(`Basic details copied from ${name}.`);
    } catch (copyError) {
      notifyError(
        getApiResponseMessage(
          copyError?.response?.data,
          copyError?.message || 'Unable to fetch prospect details.'
        )
      );
    } finally {
      setCopyLoading(false);
    }
  };

  const handleFileChange = (event) => {

    const newFiles = Array.from(event.target.files || []);

    const remainingSlots =

      MAX_FILES - existingDocuments.length - selectedFiles.length;

    if (remainingSlots <= 0) {

      notifyError('You can upload a maximum of 5 documents.');

      event.target.value = '';

      return;

    }

    if (newFiles.length > remainingSlots) {

      notifyError(

        `You can upload only ${remainingSlots} more document(s). Maximum limit is 5.`

      );

      event.target.value = '';

      return;

    }

    setSelectedFiles((previous) => [...previous, ...newFiles]);

    event.target.value = '';

  };

  const removeFile = (index) => {

    setSelectedFiles((previous) =>

      previous.filter((_, fileIndex) => fileIndex !== index)

    );

  };

  const removeExistingDocument = async (documentId) => {

    try {

      const response = await ProspectService.deleteProspectDocument(

        documentId

      );

      if (response?.success === false) {

        throw new Error(

          getApiResponseMessage(response, 'Unable to delete document.')

        );

      }

      setExistingDocuments((previous) =>

        previous.filter((document) => document.id !== documentId)

      );

      notifySuccess(

        getApiResponseMessage(response, 'Document deleted successfully.')

      );

    } catch (deleteError) {

      notifyError(

        getApiResponseMessage(

          deleteError?.response?.data,

          deleteError?.message || 'Unable to delete document.'

        )

      );

    }

  };

  // GST fetch: used by the legal entity GSTIN (the prospect GSTIN field is disabled)
  const handleFetchGST = async (

    gstinFieldName = 'gstin',

    isLegalEntity = false

  ) => {

    const gstinField = formRef.current?.elements.namedItem(gstinFieldName);

    const gstin = gstinField?.value?.trim().toUpperCase();



    if (!gstin) {

      notifyError('Please enter GSTIN first.');

      gstinField?.focus();

      return;

    }



    const gstinRegex =

      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;



    if (!gstinRegex.test(gstin)) {

      notifyError('Please enter a valid 15-character GSTIN.');

      gstinField?.focus();

      return;

    }



    try {

      if (isLegalEntity) {

        setLegalEntityGstLoading(true);

      } else {

        setGstLoading(true);

      }



      const response = await GSTService.fetchGSTDetails(gstin);



      if (!response?.success || !response?.data) {

        throw new Error(

          getApiResponseMessage(response, 'GST details not found.')

        );

      }

      const gst = response.data;

      const addressDetails = gst.addressDetails || {};

      const state = addressDetails.state || gst.state || '';

      const address =

        (typeof gst.address === 'string' && gst.address.trim()) ||

        [

          addressDetails.building_name,

          addressDetails.building_num,

          addressDetails.street,

          addressDetails.locality,

          gst.city,

          state,

          gst.pincode || gst.pinCode,

        ]

          .filter(Boolean)

          .join(', ');



      const formValues = isLegalEntity
        ? {

            legalEntityGstin: gst.gstin || gstin,

            projectName: gst.tradeName || gst.legalName || '',

            legalEntityPan: gst.pan || '',

            legalEntityCity: gst.city || '',

            legalEntityState: state,

            legalEntityPinCode: gst.pincode || gst.pinCode || '',

          }

        : {

            gstin: gst.gstin || gstin,

            prospectName: gst.tradeName || gst.legalName || '',

            pan: gst.pan || '',

            registeredAddress: address,

            city: gst.city || '',

            state,

            pinCode: gst.pincode || gst.pinCode || '',

          };



      Object.entries(formValues).forEach(([name, value]) => {

        const field = formRef.current?.elements.namedItem(name);



        if (field && value) {

          field.value = value;

        }

      });



      notifySuccess(

        getApiResponseMessage(response, 'GST details fetched successfully.')

      );

    } catch (requestError) {

      notifyError(

        getApiResponseMessage(

          requestError?.response?.data,

          requestError?.message || 'Unable to fetch GST details.'

        )

      );

    } finally {

      if (isLegalEntity) {

        setLegalEntityGstLoading(false);

      } else {

        setGstLoading(false);

      }

    }

  };

  const handleSubmit = async (event) => {

    event.preventDefault();

    const form = event.currentTarget;

    if (!form.reportValidity()) {

      const invalidField = form.querySelector(':invalid');

      notifyError(

        invalidField?.validationMessage ||

        'Please check the form fields.'

      );

      invalidField?.focus();

      return;

    }

    const formData = new FormData(form);

    const websiteInput = form.elements.namedItem('website');

    const website = normalizeWebsite(formData.get('website')?.trim() || '');

    if (website === null) {

      notifyError('Please enter a valid website URL.');

      websiteInput?.focus();

      return;

    }

    if (!activeCompany.id) {

      notifyError('Active compoany not found');

      return;

    }

    const prospectPayload = {

      ...(isEdit && prospect?.id ? { id: prospect.id } : {}),

      companyId: activeCompany?.id,

      // add only: the existing prospect (same builder) the details were copied from
      ...(!isEdit && copiedFrom?.id ? { copiedFromProspectId: copiedFrom.id } : {}),

      prospectTypeId: formData.get('prospectTypeId') || '',

      prospectType: getMasterName(prospectTypeValues, formData.get('prospectTypeId')),

      builderProjectName: formData.get('builderProjectName')?.trim() || '',

      builderProjectTypeId: formData.get('builderProjectTypeId') || '',

      builderProjectType: getMasterName(
        builderProjectTypeValues,
        formData.get('builderProjectTypeId')
      ),

      prospectName: formData.get('prospectName')?.trim() || '',

      contactPersonName:

        formData.get('contactPersonName')?.trim() || '',

      designation: formData.get('designation')?.trim() || '',

      mobileNumber: formData.get('mobileNumber')?.trim() || '',

      alternateContact: formData.get('alternateContact')?.trim() || '',

      email: formData.get('email')?.trim().toLowerCase() || '',

      website,

      // GSTIN / PAN disabled
      // gstin: formData.get('gstin')?.trim().toUpperCase() || '',

      // pan: formData.get('pan')?.trim().toUpperCase() || '',

      registeredAddress:

        formData.get('registeredAddress')?.trim() || '',

      city: formData.get('city')?.trim() || '',

      state: formData.get('state')?.trim() || '',

      pinCode: formData.get('pinCode')?.trim() || '',

      country: formData.get('country') || 'India',

      remarks: formData.get('remarks')?.trim() || '',

      projectName: formData.get('projectName')?.trim() || '',

      projectTypeId: formData.get('projectTypeId') || '',

      projectType: getMasterName(projectTypeValues, formData.get('projectTypeId')),

      projectLocation:

        formData.get('projectLocation')?.trim() || '',

      projectStatusId: formData.get('projectStatusId') || '',

      projectStatus: getMasterName(projectStatusValues, formData.get('projectStatusId')),

      builtUpArea: formData.get('builtUpArea')?.trim() || '',

      buildingsTowers:

        formData.get('buildingsTowers')?.trim() || '',

      floors: formData.get('floors')?.trim() || '',

      basements: formData.get('basements')?.trim() || '',

      siteAddress: formData.get('siteAddress')?.trim() || '',

      expectedTimeline:

        formData.get('expectedTimeline')?.trim() || '',

      fireAuthorityId: formData.get('fireAuthorityId') || '',

      governingFireAuthority: getMasterName(
        fireAuthorityValues,
        formData.get('fireAuthorityId')
      ),

      fireSafetyRequirements:

        formData.get('fireSafetyRequirements')?.trim() || '',

      // Separate legal entity fields; keep prospect registration fields independent.

      legalEntityGstin:

        formData.get('legalEntityGstin')?.trim().toUpperCase() || '',

      legalEntityPan:

        formData.get('legalEntityPan')?.trim().toUpperCase() || '',

      legalEntityCity: formData.get('legalEntityCity')?.trim() || '',

      legalEntityState: formData.get('legalEntityState')?.trim() || '',

      legalEntityPinCode:

        formData.get('legalEntityPinCode')?.trim() || '',

      legalEntityContactPerson:

        formData.get('legalEntityContactPerson')?.trim() || '',

      legalEntityEmail:

        formData.get('legalEntityEmail')?.trim().toLowerCase() || '',

      legalEntityMobile: formData.get('legalEntityMobile')?.trim() || '',

      legalEntityWebsite: formData.get('legalEntityWebsite')?.trim() || '',

      legalEntityAuthority:

        formData.get('legalEntityAuthority')?.trim() || '',

      // Repeating tower/building details are sent separately from the legacy count field.

      // ProspectService turns these into the backend tower / floor / mix payload.
      towerBuildings: towerBuildings.map((tower) => ({
        ...tower,
        floorConfig: (tower.floorConfig || []).map((floor, index) =>
          createFloorConfig(index + 1, floor)
        ),
      })),

      documents: selectedFiles,

    };

    if (!prospectPayload.prospectType) {

      notifyError('Please select prospect type.');

      return;

    }

    // Tower names are required and unique per project in the backend.
    const towerNames = towerBuildings.map((tower) =>
      String(tower.towerName || '').trim()
    );

    if (towerNames.some((name) => !name)) {
      notifyError('Please enter a name for every tower / building.');
      return;
    }

    if (towerNames.some((name) => name.length > 100)) {
      notifyError('Tower name must be 100 characters or fewer.');
      return;
    }

    const duplicateTowerName = towerNames.find(
      (name, index) =>
        towerNames.findIndex((other) => other.toLowerCase() === name.toLowerCase()) !==
        index
    );

    if (duplicateTowerName) {
      notifyError(`Tower name "${duplicateTowerName}" is used more than once.`);
      return;
    }

    const floorError = validateTowerFloors(prospectPayload.towerBuildings);
    if (floorError) {
      notifyError(floorError);
      return;
    }

    if (!prospectPayload.prospectName) {

      notifyError('Please enter prospect or company name.');

      return;

    }

      if (!prospectPayload.builderProjectName) {

      notifyError('Please enter Master project name.');

      return;

    }

     if (!prospectPayload.builderProjectType) {

      notifyError('Please enter Master project type.');

      return;

    }

    if (!prospectPayload.contactPersonName) {

      notifyError('Please enter contact person name.');

      return;

    }

    if (!prospectPayload.email) {

      notifyError('Please enter email address.');

      return;

    }

    if (!/^[0-9]{10}$/.test(prospectPayload.mobileNumber)) {

      notifyError('Mobile number must contain exactly 10 digits.');

      return;

    }

    // GSTIN / PAN disabled
    // if (
    //
    //   prospectPayload.gstin &&
    //
    //   !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(
    //
    //     prospectPayload.gstin
    //
    //   )
    //
    // ) {
    //
    //   notifyError('Please enter a valid 15-character GSTIN.');
    //
    //   return;
    //
    // }

    try {

      setIsSubmitting(true);

      const response = isEdit

        ? await ProspectService.updateProspect(

            prospect.id,

            prospectPayload

          )

        : await ProspectService.addProspect(prospectPayload);

      if (!response?.success) {

        throw new Error(

          getApiResponseMessage(response, 'Unable to save prospect.')

        );

      }

      const result = await onSubmit?.(response.data, isEdit);

      if (result === false) return;

      notifySuccess(

        getApiResponseMessage(

          response,

          isEdit

            ? 'Prospect updated successfully.'

            : 'Prospect added successfully.'

        )

      );

      form.reset();

      setSelectedFiles([]);

      onClose?.();

    } catch (submitError) {

      notifyError(

        getApiResponseMessage(

          submitError?.response?.data,

          submitError?.message || 'Unable to save prospect details.'

        )

      );

    } finally {

      setIsSubmitting(false);

    }

  };

  const formKey = `${isEdit ? 'edit' : 'add'}-${prospect?.id || 'new'}-${isFetchingProspect ? 'loading' : 'loaded'}`;

  return (

    <div

      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"

      onMouseDown={(event) => {

        if (

          event.target === event.currentTarget &&

          !isSubmitting

        ) {

          onClose?.();

        }

      }}

    >

      <div

        role="dialog"

        aria-modal="true"

        aria-labelledby="prospect-modal-title"

        className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"

      >

        {/* Header */}

        <header className="flex shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7">

          <div>

            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">

              PROSPECT MANAGEMENT

            </p>

            <h1

              id="prospect-modal-title"

              className="mt-1 text-xl font-semibold text-slate-900"

            >

              {isEdit ? 'Edit Prospect' : 'Add New Prospect'}

            </h1>

            <p className="mt-1 text-xs text-slate-500">

              {isEdit

                ? 'Update prospect and initial project information.'

                : 'Add prospect details and initial project information.'}

            </p>

          </div>

          <button
            type="button"
            aria-label="Close"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"

          >
            <X size={18} />

          </button>

        </header>

        {/* Form */}

        <form

          ref={formRef}

          key={formKey}

          onSubmit={handleSubmit}

          className="flex min-h-0 flex-1 flex-col"

        >

          <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">

            {isFetchingProspect ? (

              <div className="py-8 text-center text-sm text-slate-500">

                Loading prospect details...

              </div>

            ) : (

              <>

                {!isEdit && (
                  <CopyFromProspect
                    companyId={activeCompany?.id}
                    loading={copyLoading}
                    copiedFrom={copiedFrom}
                    onPick={copyFromProspect}
                    onUnlink={unlinkBuilder}
                  />
                )}

                {/* SECTION A */}

                <Section

                  number="A"

                  title="Basic Prospect / Builder Details"

                  subtitle="Enter prospect, contact and registered address information."

                >

                  {/* GSTIN / PAN disabled for prospects
                  <div className="col-span-1 grid grid-cols-1 items-end gap-4 sm:col-span-2 sm:grid-cols-2">

                    <Field>

                      <FormInput

                        label="GSTIN"

                        name="gstin"

                        placeholder="Enter GSTIN"

                        defaultValue={prospect?.gstin || ''}

                        maxLength={15}

                        pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]"

                        title="Enter a valid 15-character GSTIN"

                      />

                    </Field>

                    <Field>

                      <button

                        type="button"

                        onClick={() => handleFetchGST('gstin', false)}

                        disabled={gstLoading}

                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"

                      >

                        {gstLoading ? (

                          <>

                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />

                            Fetching GST Details...

                          </>

                        ) : (

                          'Fetch GST Details'

                        )}

                      </button>

                    </Field>

                  </div>
                  */}

                  <Field>

                    <FormManagedSelect

                      key={`prospectType-${masterSelectKey}`}

                      label="Prospect Type"

                      name="prospectTypeId"

                      required

                      options={toSelectOptions(prospectTypeValues)}

                      defaultValue={getSelectedMasterId(
                        prospectTypeValues,
                        prospect?.prospectTypeId,
                        prospect?.prospectType
                      )}

                      onEdit={(option) => handleEditOption('prospectTypeId', option)}

                      onDelete={(option) => handleDeleteOption('prospectTypeId', option)}

                    />

                    <AddMoreButton onClick={() => handleAddMore('prospectTypeId')} />

                  </Field>

                  <Field>

                    <FormInput

                      label="Prospect / Company Name"

                      name="prospectName"

                      placeholder="Enter prospect or company name"

                      defaultValue={prospect?.prospectName || ''}

                      required

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Contact Person Name"

                      name="contactPersonName"

                      placeholder="Enter contact person name"

                      defaultValue={prospect?.contactPersonName || ''}

                      required

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Designation"

                      name="designation"

                      placeholder="Enter designation"

                      defaultValue={prospect?.designation || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Mobile Number"

                      name="mobileNumber"

                      type="tel"

                      placeholder="Enter 10-digit mobile number"

                      defaultValue={prospect?.mobileNumber || ''}

                      pattern="[0-9]{10}"

                      title="Enter a valid 10-digit mobile number"

                      required

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Alternate Contact"

                      name="alternateContact"

                      type="tel"

                      placeholder="Enter alternate contact"

                      defaultValue={prospect?.alternateContact || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Email Address"

                      name="email"

                      type="email"

                      placeholder="example\@company.com"

                      defaultValue={prospect?.email || ''}

                      required

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Website"

                      name="website"

                      type="text"

                      inputMode="url"

                      placeholder="https://example.com"

                      defaultValue={prospect?.website || ''}

                    />

                  </Field>

                  {/* GSTIN / PAN disabled for prospects
                  <Field>

                    <FormInput

                      label="PAN"

                      name="pan"

                      placeholder="Enter PAN"

                      defaultValue={prospect?.pan || ''}

                    />

                  </Field>
                  */}

                  <Field span>

                    <TextAreaField

                      label="Registered Address"

                      name="registeredAddress"

                      placeholder="Enter registered address"

                      defaultValue={prospect?.registeredAddress || ''}

                    />

                  </Field>

                  <Field>

                    <FormSelect

                      label="Country"

                      name="country"

                      options={countries}

                      defaultValue={prospect?.country || 'India'}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="City"

                      name="city"

                      placeholder="Enter city"

                      defaultValue={prospect?.city || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="State"

                      name="state"

                      placeholder="Enter state"

                      defaultValue={prospect?.state || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="PIN Code"

                      name="pinCode"

                      placeholder="Enter PIN code"

                      defaultValue={prospect?.pinCode || ''}

                    />

                  </Field>

                  <Field span>

                    <TextAreaField

                      label="Remarks"

                      name="remarks"

                      placeholder="Enter additional remarks"

                      defaultValue={prospect?.remarks || ''}

                    />

                  </Field>

                </Section>

                {/* SECTION B */}

                <Section

                  number="B"

                  title="Master Project Details"

                  subtitle="Enter the master project name and development type."

                >

                  {!isEdit && copiedFrom && masterProjects.length > 0 && (
                    <Field span>
                      <fieldset className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                        <legend className="px-1 text-xs font-semibold text-slate-700">
                          Master projects of {copiedFrom.name}
                        </legend>
                        <p className="mb-2 text-[11px] text-slate-500">
                          {masterProjects.length > 1
                            ? 'This builder has more than one master project. Pick the one this prospect is for, or add a new one.'
                            : 'Use this builder’s master project, or add a new one.'}
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {[...masterProjects, { key: NEW_MASTER_PROJECT }].map((item) => {
                            const isNew = item.key === NEW_MASTER_PROJECT;
                            const selected = masterChoice === item.key;
                            return (
                              <label
                                key={item.key}
                                className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                                  selected
                                    ? 'border-brand-500 bg-white ring-2 ring-brand-500/15'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="masterProjectChoice"
                                  checked={selected}
                                  onChange={() => applyMasterChoice(item.key)}
                                  className="mt-0.5 h-3.5 w-3.5 border-slate-300 text-brand-600 focus:ring-brand-500"
                                />
                                {isNew ? (
                                  <span className="flex items-center gap-1 font-semibold text-brand-600">
                                    <Plus size={13} /> Add a new master project
                                  </span>
                                ) : (
                                  <span className="min-w-0">
                                    <span className="block truncate font-semibold text-slate-800">{item.name}</span>
                                    <span className="block truncate text-[11px] text-slate-500">
                                      {[
                                        getMasterName(builderProjectTypeValues, item.typeId) || item.type,
                                        item.codes.length ? item.codes.join(', ') : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ') || '—'}
                                    </span>
                                  </span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    </Field>
                  )}

                  <Field>

                    <FormInput

                      label="Master Project Name"

                      name="builderProjectName"

                      placeholder="Enter master project name"

                      defaultValue={prospect?.builderProjectName || ''}

                      required

                    />

                  </Field>

                  <Field>

                    <FormManagedSelect

                      key={`builderProjectType-${masterSelectKey}`}

                      label="Master Project Type"

                      name="builderProjectTypeId"

                      required

                      options={toSelectOptions(builderProjectTypeValues)}

                      defaultValue={getSelectedMasterId(
                        builderProjectTypeValues,
                        prospect?.builderProjectTypeId,
                        prospect?.builderProjectType
                      )}

                      onEdit={(option) => handleEditOption('builderProjectTypeId', option)}

                      onDelete={(option) => handleDeleteOption('builderProjectTypeId', option)}

                    />

                    <AddMoreButton onClick={() => handleAddMore('builderProjectTypeId')} />

                  </Field>

                </Section>

                {/* SECTION C */}

                <Section

                  number="C"

                  title="Legal Entity Details"

                  subtitle="Enter the legal entity and project-specific details."

                >

                  <Field>
                      <label htmlFor="legalEntityGstin" className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Legal Entity GSTIN
                      </label>
                      <div className="flex items-end gap-2">
                        <input
                          id="legalEntityGstin"
                          name="legalEntityGstin"
                          required
                          type="text"
                          placeholder="Enter legal entity GSTIN"
                          defaultValue={prospect?.legalEntityGstin || ''}
                          maxLength={15}
                          pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]"
                          title="Enter a valid 15-character GSTIN"
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        />
                        <button
                          type="button"
                          onClick={() => handleFetchGST('legalEntityGstin', true)}
                          disabled={legalEntityGstLoading}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                        >
                          {legalEntityGstLoading ? (
                            <>
                              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                              Fetching...
                            </>
                          ) : (
                            'Fetch GST Details'
                          )}
                        </button>
                      </div>

                  </Field>

                  <Field>

                    <FormInput

                      label="Legal Entity Name"

                      name="projectName"

                      placeholder="Enter project name"

                      defaultValue={prospect?.projectName || ''} 
                      required

                    />

                  </Field>

                  <Field>

                    <FormManagedSelect

                      key={`projectType-${masterSelectKey}`}

                      label="Legal Entity Type"

                      name="projectTypeId"

                      options={toSelectOptions(projectTypeValues)}

                      defaultValue={getSelectedMasterId(
                        projectTypeValues,
                        prospect?.projectTypeId,
                        prospect?.projectType
                      )}

                      onEdit={(option) => handleEditOption('projectTypeId', option)}

                      onDelete={(option) => handleDeleteOption('projectTypeId', option)}

                      required
                    />

                    <AddMoreButton onClick={() => handleAddMore('projectTypeId')} />

                  </Field>

                  <Field>

                    <FormInput

                      label="Location"

                      name="projectLocation"

                      placeholder="Enter project location"

                      defaultValue={prospect?.projectLocation || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="PAN"

                      name="legalEntityPan"

                      placeholder="Enter legal entity PAN"

                      defaultValue={prospect?.legalEntityPan || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="City"

                      name="legalEntityCity"

                      placeholder="Enter city"

                      defaultValue={prospect?.legalEntityCity || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="State"

                      name="legalEntityState"

                      placeholder="Enter state"

                      defaultValue={prospect?.legalEntityState || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="PIN Code"

                      name="legalEntityPinCode"

                      placeholder="Enter PIN code"

                      defaultValue={prospect?.legalEntityPinCode || ''}

                    />

                  </Field>

                  <Field>

                    <FormInput

                      label="Contact Person"

                      name="legalEntityContactPerson"

                      placeholder="Enter legal entity contact person"

                      defaultValue={prospect?.legalEntityContactPerson || ''}

                      required

                    />

                  </Field>

                  <Field>
                    <FormInput
                      label="Email"
                      name="legalEntityEmail"
                      type="email"
                      placeholder="Enter legal entity email"
                      defaultValue={prospect?.legalEntityEmail || ''}
                    />
                  </Field>

                  <Field>
                    <FormInput
                      label="Mobile Number"
                      name="legalEntityMobile"
                      type="tel"
                      placeholder="Enter legal entity mobile number"
                      defaultValue={prospect?.legalEntityMobile || ''}
                    />
                  </Field>

                  <Field>
                    <FormInput
                      label="Website"
                      name="legalEntityWebsite"
                      placeholder="Enter legal entity website"
                      defaultValue={prospect?.legalEntityWebsite || ''}
                    />
                  </Field>

                  {/* <Field>

                    <FormInput

                      label="Authority"

                      name="legalEntityAuthority"

                      placeholder="Enter authority"

                      defaultValue={prospect?.legalEntityAuthority || ''}

                    />

                  </Field> */}

                  <Field>

                    <FormManagedSelect

                      key={`projectStatus-${masterSelectKey}`}

                      label="Project Status"

                      name="projectStatusId"

                      options={toSelectOptions(projectStatusValues)}

                      defaultValue={getSelectedMasterId(
                        projectStatusValues,
                        prospect?.projectStatusId,
                        prospect?.projectStatus
                      )}

                      onEdit={(option) => handleEditOption('projectStatusId', option)}

                      onDelete={(option) => handleDeleteOption('projectStatusId', option)}

                    />

                    <AddMoreButton onClick={() => handleAddMore('projectStatusId')} />

                  </Field>

                  <Field>

                    <FormManagedSelect

                      key={`fireAuthority-${masterSelectKey}`}

                      label="Governing Fire Authority"

                      name="fireAuthorityId"

                      options={toSelectOptions(fireAuthorityValues)}

                      defaultValue={getSelectedMasterId(
                        fireAuthorityValues,
                        prospect?.fireAuthorityId,
                        prospect?.governingFireAuthority
                      )}

                      onEdit={(option) => handleEditOption('fireAuthorityId', option)}

                      onDelete={(option) => handleDeleteOption('fireAuthorityId', option)}

                    />

                    <AddMoreButton onClick={() => handleAddMore('fireAuthorityId')} />

                  </Field>

                  <Field>

                    <FormInput

                      label="Expected Timeline"

                      name="expectedTimeline"

                      placeholder="e.g. 6 months"

                      defaultValue={prospect?.expectedTimeline || ''}

                    />

                  </Field>


                  {/* <Field>

                    <FormInput

                      label="Approximate Built-up Area"

                      name="builtUpArea"

                      placeholder="Enter area"

                      defaultValue={prospect?.builtUpArea ?? ''}

                    />

                  </Field> */}
                 

                  <Field>

                    <TextAreaField

                      label="Site Address / Project Description"

                      name="siteAddress"

                      placeholder="Enter site address or project description"

                      defaultValue={prospect?.siteAddress || ''}

                    />

                  </Field>

                  <Field>

                    <TextAreaField

                      label="Initial Fire Safety Requirements"

                      name="fireSafetyRequirements"

                      placeholder="Describe initial fire safety requirements"

                      defaultValue={prospect?.fireSafetyRequirements || ''}

                    />

                  </Field>

                  

                  <Field span>
                  <TowerBuildingSection
                    towerBuildings={towerBuildings}
                    setTowerBuildings={setTowerBuildings}
                    prospectProjectId={isEdit ? prospect?.projectId : undefined}
                    isEdit={isEdit}
                  />
                </Field>

                </Section>

                {/* SECTION D */}

                <Section

                  number="D"

                  title="Drawing & Document Upload"

                  subtitle="PDF, DWG, DXF, JPG and PNG files. Files remain linked to the prospect until conversion."

                >

                  <Field span>

                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">

                      <div className="flex flex-col items-center justify-center text-center">

                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">

                          <UploadCloud size={24} />

                        </div>

                        <h3 className="text-sm font-semibold text-slate-800">

                          Upload prospect drawings and technical documents

                        </h3>

                        <p className="mt-1 text-xs text-slate-500">

                          Supported formats: PDF, DWG, DXF, JPG and PNG

                        </p>

                        <p className="mt-1 text-xs font-medium text-amber-600">

                          Maximum 5 documents can be uploaded at a time.

                        </p>

                        <label

                          className={`mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition ${

                            existingDocuments.length + selectedFiles.length >= MAX_FILES

                              ? 'cursor-not-allowed bg-slate-400'

                              : 'cursor-pointer bg-brand-600 hover:bg-brand-700'

                          }`}

                        >

                          <UploadCloud size={15} />

                          {existingDocuments.length + selectedFiles.length >= MAX_FILES

                            ? 'Maximum Files Reached'

                            : 'Choose Files'}

                          <input

                            type="file"

                            multiple

                            accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png"

                            onChange={handleFileChange}

                            disabled={

                              existingDocuments.length + selectedFiles.length >= MAX_FILES

                            }

                            className="hidden"

                          />

                        </label>

                      </div>

                      {/* EXISTING DOCUMENTS */}

                      {existingDocuments.length > 0 && (

                        <div className="mt-5 space-y-2 border-t border-slate-200 pt-4">

                          <p className="text-xs font-semibold text-slate-700">

                            Existing Documents ({existingDocuments.length})

                          </p>

                          {existingDocuments.map((document) => (

                            <div

                              key={document.id}

                              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"

                            >

                              <div className="flex min-w-0 items-center gap-2">

                                <FileText

                                  size={17}

                                  className="shrink-0 text-brand-600"

                                />

                                <p className="truncate text-xs font-medium text-slate-700">

                                  {document.fileName || document.name || 'Document'}

                                </p>

                              </div>

                              <button

                                type="button"

                                onClick={() => removeExistingDocument(document.id)}

                                disabled={isSubmitting}

                                className="shrink-0 rounded-md p-1.5 text-red-500 transition hover:bg-red-50 disabled:opacity-50"

                                title="Delete existing document"

                              >

                                <Trash2 size={15} />

                              </button>

                            </div>

                          ))}

                        </div>

                      )}

                      {/* NEW SELECTED DOCUMENTS */}

                      {selectedFiles.length > 0 && (

                        <div className="mt-5 space-y-2 border-t border-slate-200 pt-4">

                          <p className="text-xs font-semibold text-slate-700">

                            Selected Documents ({selectedFiles.length})

                          </p>

                          {selectedFiles.map((file, index) => (

                            <div

                              key={`${file.name}-${index}`}

                              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"

                            >

                              <div className="flex min-w-0 items-center gap-2">

                                <FileText

                                  size={17}

                                  className="shrink-0 text-brand-600"

                                />

                                <div className="min-w-0">

                                  <p className="truncate text-xs font-medium text-slate-700">

                                    {file.name}

                                  </p>

                                  <p className="text-[10px] text-slate-400">

                                    {(file.size / 1024 / 1024).toFixed(2)} MB

                                  </p>

                                </div>

                              </div>

                              <button

                                type="button"

                                onClick={() => removeFile(index)}

                                className="shrink-0 rounded-md p-1.5 text-red-500 transition hover:bg-red-50"

                                title="Remove file"

                              >

                                <Trash2 size={15} />

                              </button>

                            </div>

                          ))}

                        </div>

                      )}

                    </div>

                  </Field>

                </Section>

              </>

            )}

          </div>

          {/* Footer */}

          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">

            <p className="text-[11px] text-slate-500">

              Fields marked with an asterisk are required.

            </p>

            <div className="flex items-center gap-2">

              <button

                type="button"

                disabled={isSubmitting}

                onClick={onClose}

                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"

              >

                Cancel

              </button>

              <button

                type="submit"

                disabled={isSubmitting || isFetchingProspect}

                className="flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"

              >

                <UserPlus size={16} />

                {isSubmitting

                  ? 'Saving...'

                  : isEdit

                    ? 'Update Prospect'

                    : 'Add Prospect'}

              </button>

            </div>

          </footer>

        </form>

      </div>

      <AddOptionModal
        open={Boolean(addOptionConfig)}
        typeCode={addOptionConfig?.typeCode}
        title={addOptionConfig?.title}
        label={addOptionConfig?.label}
        placeholder={`Enter ${addOptionConfig?.label?.toLowerCase() || 'value'}`}
        existingOptions={
          addOptionConfig ? optionValuesFor(addOptionConfig.field).map((value) => value.name) : []
        }
        onSaved={handleOptionSaved}
        onClose={() => setAddOptionConfig(null)}
      />

      <AddOptionModal
        open={Boolean(editOptionTarget)}
        editOption={editOptionTarget}
        label={editOptionTarget?.label}
        placeholder={`Enter ${editOptionTarget?.label?.toLowerCase() || 'value'}`}
        existingOptions={
          editOptionTarget ? optionValuesFor(editOptionTarget.field).map((value) => value.name) : []
        }
        onSaved={handleOptionRenamed}
        onClose={() => setEditOptionTarget(null)}
      />

      <ConfirmationModal
        open={Boolean(deleteOptionTarget)}
        title={`Delete ${deleteOptionTarget?.label || 'option'}`}
        message={
          deleteOptionTarget
            ? `Are you sure you want to delete "${deleteOptionTarget.name}"? This can't be undone. Values already used by a prospect can't be deleted.`
            : ''
        }
        confirmText="Delete"
        isLoading={isDeletingOption}
        onConfirm={confirmDeleteOption}
        onClose={() => {
          if (!isDeletingOption) setDeleteOptionTarget(null);
        }}
      />

    </div>

  );

}
